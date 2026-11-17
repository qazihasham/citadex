import { readFile } from 'node:fs/promises'
import type { JobType, StageContext } from './jobs'
import type { SlidesStageDeps } from './slides-job'
import { checkArtifactUnits } from './artifact-grounding'
import { fitSlidesSourceRequest } from './slides-context'
import type { GroundingResult } from './grounding'
import type { LlamaChatRequest } from './llama-server'
import type { Deck } from '../shared/deck'
import type { VideoInput, VideoNarration, VideoScript, VideoSentence } from '../shared/video'
import { videoTargets, orderVideoReveals } from '../shared/video-targets'
import type { VerificationReport } from './grounding'
import type { LedgerClaim } from './source-ledger'
import { planNarration, writeNarration, trimNarration, expandNarration, writeEnding, welcomeText, wordCount, type NarrationWriter } from './video-narration'

/**
 * Sends a narration request to the engine and keeps it as a resumable piece of the stage. A sentence that cites a claim
 * the request did not offer is dropped, and so is a reply that hit the length limit. `phase` and `slideIndex` name the piece.
 */
export function narrationPieceWriter(deps: Pick<SlidesStageDeps, 'engine'>, ctx: StageContext): (phase: string, slideIndex: number) => NarrationWriter {
  const calls = new Map<string, number>()
  return (phase, slideIndex) => async (request: LlamaChatRequest): Promise<unknown> => {
    const key = `${phase}-${slideIndex}`
    const attempt = calls.get(key) ?? 0
    calls.set(key, attempt + 1)
    const path = await ctx.piece(`round7-${key}-${attempt}.json`, async () => {
      const value = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
        const fitted = await fitSlidesSourceRequest(engine, ctx.signal, request)
        if (!fitted) throw new Error('Video narration exceeds the 8192-token context')
        const offered = new Set((JSON.parse(String(fitted.messages[0].content).split('\n\nClaims:\n')[1]) as { id: string }[]).map(claim => claim.id))
        const response = await engine.chat(fitted)
        ctx.signal.throwIfAborted()
        const draft = response.json as { sentences?: { claimIds?: string[] }[] } | undefined
        return { sentences: response.finishReason === 'length' || !Array.isArray(draft?.sentences) ? []
          : draft.sentences.filter(sentence => Array.isArray(sentence?.claimIds) && sentence.claimIds.every(id => offered.has(id))) }
      } })
      return Buffer.from(JSON.stringify(value))
    })
    return JSON.parse(await readFile(path, 'utf8'))
  }
}

/**
 * The narration stage of the Video Job and of Make video: writes the Presenter's words for each slide of a finished deck.
 * `deckOutput` and `claimsOutput` are the stage output indexes holding `{ deck, report }` and `{ claims }` (they may be the same one).
 */
export function createVideoNarrationStage(deps: Pick<SlidesStageDeps, 'engine'>, deckOutput: number, claimsOutput: number): JobType['stages'][number] {
  return {
    name: 'narration', step: 'Writing the narration',
    run: async ctx => {
      const { deck, report } = JSON.parse(await readFile(ctx.outputPaths[deckOutput], 'utf8')) as { deck: Deck; report: VerificationReport }
      // A deck ends on its Closing slide; the video ends on its short Sources card, so the Sources pages move after Closing.
      // Done before any slide index is used, so the narration, cues and render all see the same order.
      const isSources = (slide: Deck['slides'][number]) => slide.layout === 'Sources' || slide.kind === 'Sources'
      deck.slides = [...deck.slides.filter(slide => !isSources(slide)), ...deck.slides.filter(isSources)]
      const { claims } = JSON.parse(await readFile(ctx.outputPaths[claimsOutput], 'utf8')) as { claims: LedgerClaim[] }
      const input = ctx.input as VideoInput
      if (!Number.isInteger(input.lengthMinutes) || input.lengthMinutes < 1 || input.lengthMinutes > 60) throw new Error('Video length must be 1–60 minutes')
      if (!['Simple', 'Standard', 'Expert'].includes(input.teachingStyle)) throw new Error('Invalid Teaching style')
      const plan = planNarration(deck, claims, input.lengthMinutes, ctx.jobId)
      const narration: VideoNarration[] = deck.slides.map((_slide, slideIndex) => ({ slideIndex, sentences: [] }))
      const write = narrationPieceWriter(deps, ctx)
      for (const item of plan.slides) {
        if (['Title', 'Sources', 'Recap', 'Closing'].includes(item.slide.layout ?? '')) continue
        const previous = narration.slice(0, item.slideIndex).flatMap(chapter => chapter.sentences)
        narration[item.slideIndex].sentences = trimNarration(await writeNarration(item, input.teachingStyle, previous, write('write', item.slideIndex)), item)
        ctx.reportProgress((item.slideIndex + 1) / deck.slides.length, 'Writing the narration')
      }
      for (const item of plan.slides) {
        if (item.slide.layout !== 'Recap' && item.slide.layout !== 'Closing') continue
        narration[item.slideIndex].sentences = await writeEnding(item, claims, deck.title, input.teachingStyle,
          narration.slice(0, item.slideIndex).flatMap(chapter => chapter.sentences), ctx.jobId, write('ending', item.slideIndex))
      }
      await expandNarration(plan, narration, input.teachingStyle, (index, request) => write('expand', index)(request))
      for (const chapter of narration) {
        orderVideoReveals(chapter.sentences, plan.slides[chapter.slideIndex].targets)
        chapter.sentences.forEach((sentence, index) => { sentence.id = `narration-${chapter.slideIndex}-${index}` })
      }
      return { json: { deck, report, narration } }
    },
  }
}

/**
 * Saves the checked narration as the video script: the fixed welcome, the chapters, the word count. `groundingOutput` is the stage output
 * index of the claim checks; `settings` gives the script's settings (default: the Job's input).
 */
export function createVideoSaveStage(groundingOutput: number, settings: (ctx: StageContext) => VideoInput | Promise<VideoInput> = ctx => ctx.input as VideoInput): JobType['stages'][number] {
  return {
    name: 'save', step: 'Saving the narration',
    run: async ctx => {
      const result = JSON.parse(await readFile(ctx.outputPaths[groundingOutput], 'utf8')) as Pick<VideoScript, 'deck' | 'report' | 'narration'>
      // Fixed opening, as in Deep Dive, adds no Source claims and is added after grounding.
      const opening = welcomeText(result.deck.title, ctx.jobId)
      result.narration[0].sentences.unshift({ id: 'narration-welcome', kind: 'connective', text: opening, citations: [], cues: [],
        revealSpanIds: videoTargets(result.deck.slides[0], 0).map(target => target.spanId) })
      orderVideoReveals(result.narration[0].sentences, videoTargets(result.deck.slides[0], 0))
      const words = result.narration.flatMap(chapter => chapter.sentences).reduce((sum, sentence) => sum + wordCount(sentence.text), 0)
      const script: VideoScript = { ...result, settings: await settings(ctx), wordCount: words, estimatedMinutes: words / 150,
        chapters: result.deck.slides.map((slide, slideIndex) => ({ slideIndex, title: slide.title, sentenceIds: result.narration[slideIndex].sentences.map(sentence => sentence.id) })) }
      const path = await ctx.piece('video-script.json', async () => Buffer.from(JSON.stringify(script)))
      return { json: JSON.parse(await readFile(path, 'utf8')) }
    },
  }
}

/** Checks every narration sentence against the Sources, as the Video Job and Slides to video both do. `ledgerOutput` and `narrationOutput` are stage output indexes. */
export function createNarrationGroundingStage(deps: Pick<SlidesStageDeps, 'engine'>, ledgerOutput: number, narrationOutput: number): JobType['stages'][number] {
  return {
    name: 'narration-grounding', step: 'Checking claims',
    run: async ctx => {
      const result = JSON.parse(await readFile(ctx.outputPaths[narrationOutput], 'utf8')) as Pick<VideoScript, 'deck' | 'report' | 'narration'>
      const { groundingEnabled } = JSON.parse(await readFile(ctx.outputPaths[ledgerOutput], 'utf8')) as { groundingEnabled: boolean }
      for (const chapter of result.narration) {
        const kept: VideoSentence[] = []
        for (const [index, sentence] of chapter.sentences.entries()) {
          const path = await ctx.piece(`slide-${chapter.slideIndex}-sentence-${index}.json`, async () => Buffer.from(JSON.stringify(
            await checkArtifactUnits(deps.engine, ctx, [sentence], { artifactName: 'Video', step: 'Checking claims', enabled: groundingEnabled,
              fitRequest: (engine, request) => fitSlidesSourceRequest(engine, ctx.signal, request) }),
          )))
          const checked = JSON.parse(await readFile(path, 'utf8')) as GroundingResult
          ctx.signal.throwIfAborted()
          kept.push(...checked.units.map(unit => ({ ...sentence, ...unit })))
          result.report.units.push(...checked.report.units)
          result.report.cuts.push(...checked.report.cuts)
          result.report.passedAfterRepair.push(...checked.report.passedAfterRepair)
        }
        chapter.sentences = kept
        orderVideoReveals(chapter.sentences, videoTargets(result.deck.slides[chapter.slideIndex], chapter.slideIndex))
        ctx.reportProgress((chapter.slideIndex + 1) / result.deck.slides.length, 'Checking claims')
      }
      return { json: result }
    },
  }
}
