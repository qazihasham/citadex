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
import { planNarration, writeNarration, trimNarration, expandNarration, writeEnding, welcomeText, wordCount, repeatedSentence, isTitleTransition, recapFallbacks,
  claimReadOuts, titleTransition, topiclessTransitions, withSlideDetail, spreadCues, RECAP_OPENER, type NarrationWriter, type PlannedSlide } from './video-narration'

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
      return { json: { deck, report, narration, expansion: { minutes: input.lengthMinutes, style: input.teachingStyle } } }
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

/** Rounds of expanding the slides again after the claim checks, while the video is under its word goal. */
const TOP_UP_ROUNDS = 3
/** The share of the target length the checked script reaches: the video checker's floor is 0.75, so with some margin. */
const WORD_GOAL = 0.8
/** A cited content slide says at least this many words after the claim checks (the video checker's floor). */
const THIN_SLIDE_WORDS = 20
/** The Recap says three to four sentences. */
const RECAP_SENTENCES = 3
const FRAMING_LAYOUTS = ['Title', 'Recap', 'Closing', 'Sources']

/**
 * Checks every narration sentence against the Sources, as the Video Job and Slides to video both do. `ledgerOutput` and `narrationOutput` are stage output indexes.
 *
 * Each sentence is checked alone, and a repair can pull a loosely worded one onto its claim's own words, so what the checks keep can repeat
 * another sentence. When the narration stage handed over its settings (`expansion`), the stage can write more, so no kept sentence may
 * repeat anything (`repeatedSentence`, the video checker's own rules), and the script is then made whole again. Each slide may also use the
 * ledger's claims no slide cites that share its words (`withSlideDetail`), since what grounding cuts is mostly a slide's own evidence said twice.
 * 1. while the video is under WORD_GOAL of its length, the slides under budget are expanded again (up to TOP_UP_ROUNDS times);
 * 2. a cited content slide reads out its unspoken claims until it says THIN_SLIDE_WORDS words, then names its title if it still falls short;
 * 3. a Recap under RECAP_SENTENCES sentences is restored from its points' claims and takeaways, then its opening line;
 * 4. while the video is under WORD_GOAL, the slides furthest under budget read out their unspoken claims, up to their budget;
 * 5. while it is still under WORD_GOAL a content slide without a transition names its title, and so does any narrated slide left silent.
 * Pointing is spread over each content slide (`spreadCues`).
 * Without those settings (Slides to video), only a sentence the checks rewrote is judged, and a slide keeps its first sentence.
 * Every added sentence goes through the same claim checks, except the stage's own transitions, which name no fact. Each call is a saved
 * piece named by the sentence id, so a resumed stage repeats none of them.
 */
export function createNarrationGroundingStage(deps: Pick<SlidesStageDeps, 'engine'>, ledgerOutput: number, narrationOutput: number): JobType['stages'][number] {
  return {
    name: 'narration-grounding', step: 'Checking claims',
    run: async ctx => {
      const result = JSON.parse(await readFile(ctx.outputPaths[narrationOutput], 'utf8')) as Pick<VideoScript, 'deck' | 'report' | 'narration'>
        & { expansion?: { minutes: number; style: VideoInput['teachingStyle'] } }
      const { groundingEnabled, claims = [] } = JSON.parse(await readFile(ctx.outputPaths[ledgerOutput], 'utf8')) as { groundingEnabled: boolean; claims?: LedgerClaim[] }
      const settings = result.expansion
      delete result.expansion
      const refill = groundingEnabled && !!settings && claims.length > 0
      const nextId = new Map(result.narration.map(chapter => [chapter.slideIndex, chapter.sentences.length]))
      const elsewhere = (chapter: VideoNarration) => result.narration.filter(other => other !== chapter).flatMap(other => other.sentences)

      /** The sentence after the claim checks: a unit per surviving piece, or none. `name` is the saved piece. */
      const check = async (sentence: VideoSentence, name: string): Promise<VideoSentence[]> => {
        const path = await ctx.piece(name, async () => Buffer.from(JSON.stringify(
          await checkArtifactUnits(deps.engine, ctx, [sentence], { artifactName: 'Video', step: 'Checking claims', enabled: groundingEnabled,
            fitRequest: (engine, request) => fitSlidesSourceRequest(engine, ctx.signal, request) }),
        )))
        const checked = JSON.parse(await readFile(path, 'utf8')) as GroundingResult
        ctx.signal.throwIfAborted()
        result.report.units.push(...checked.report.units)
        result.report.cuts.push(...checked.report.cuts)
        result.report.passedAfterRepair.push(...checked.report.passedAfterRepair)
        return checked.units.map(unit => ({ ...sentence, ...unit }))
      }
      /** Checks one sentence of a chapter and adds each surviving unit that repeats nothing to `kept`. `own` marks the stage's own transition. */
      const admit = async (chapter: VideoNarration, kept: VideoSentence[], sentence: VideoSentence, name: string, own = false) => {
        let units: VideoSentence[]
        if (sentence.kind === 'connective' && (own || isTitleTransition(sentence.text, result.deck.slides[chapter.slideIndex]))) {
          result.report.units.push({ original: sentence, attempts: [], repairs: [], outcome: 'shipped' })
          units = [sentence]
        } else units = await check(sentence, name)
        for (const unit of units) {
          const judged = refill || (unit.text !== sentence.text && unit.kind === 'factual')
          if (judged && repeatedSentence(unit, refill || kept.length ? elsewhere(chapter) : [], kept)) continue
          kept.push(unit)
        }
      }
      const settle = (chapter: VideoNarration) => {
        const slide = result.deck.slides[chapter.slideIndex]
        orderVideoReveals(chapter.sentences, videoTargets(slide, chapter.slideIndex))
        if (refill && !FRAMING_LAYOUTS.includes(slide.layout ?? '')) spreadCues(chapter.sentences)
      }
      /** Gives a sentence new to a chapter the next id, checks it and keeps it if it survives; a transition opens the chapter. */
      const add = async (chapter: VideoNarration, sentence: VideoSentence, own = false) => {
        const id = nextId.get(chapter.slideIndex) ?? 0
        nextId.set(chapter.slideIndex, id + 1)
        const kept = [...chapter.sentences]
        await admit(chapter, kept, { ...sentence, id: `narration-${chapter.slideIndex}-${id}` }, `slide-${chapter.slideIndex}-sentence-${id}.json`, own)
        const added = kept.slice(chapter.sentences.length)
        chapter.sentences = [...added.filter(unit => unit.kind === 'connective'), ...chapter.sentences, ...added.filter(unit => unit.kind !== 'connective')]
        settle(chapter)
      }

      for (const chapter of result.narration) {
        const kept: VideoSentence[] = []
        for (const [index, sentence] of chapter.sentences.entries()) await admit(chapter, kept, sentence, `slide-${chapter.slideIndex}-sentence-${index}.json`)
        chapter.sentences = kept
        settle(chapter)
        ctx.reportProgress((chapter.slideIndex + 1) / result.deck.slides.length, 'Checking claims')
      }
      if (!refill) return { json: result }

      // The plan is the narration stage's own (the deck it saved is already in its final slide order), with each slide's detail.
      const plan = withSlideDetail(planNarration(result.deck, claims, settings.minutes, ctx.jobId), claims)
      const write = narrationPieceWriter(deps, ctx)
      const wordsOf = (chapter: VideoNarration) => chapter.sentences.reduce((sum, sentence) => sum + wordCount(sentence.text), 0)
      const short = () => plan.welcomeWords + result.narration.reduce((sum, chapter) => sum + wordsOf(chapter), 0) < plan.targetWords * WORD_GOAL
      /** The transition a chapter may still open with: its title, or else a topicless one not yet said. */
      const transition = (chapter: VideoNarration): VideoSentence | undefined => {
        if (chapter.sentences.some(sentence => sentence.kind === 'connective')) return undefined
        const said = result.narration.flatMap(other => other.sentences)
        const text = [titleTransition(result.deck.slides[chapter.slideIndex]), ...topiclessTransitions]
          .find(text => text && !said.some(sentence => sentence.kind === 'connective' && sentence.text === text))
        return text ? { id: '', kind: 'connective', text, citations: [], cues: [], revealSpanIds: [] } : undefined
      }
      const readOut = async (item: PlannedSlide, enough: () => boolean) => {
        const chapter = result.narration[item.slideIndex]
        for (const candidate of claimReadOuts(item, elsewhere(chapter), chapter.sentences)) {
          if (enough()) return
          await add(chapter, candidate)
        }
      }

      for (let round = 0; round < TOP_UP_ROUNDS && short(); round++) {
        const before = new Map(result.narration.map(chapter => [chapter.slideIndex, new Set(chapter.sentences)]))
        await expandNarration(plan, result.narration, settings.style, (index, request) => write(`topup${round}`, index)(request))
        const grown = result.narration.map(chapter => ({ chapter, added: chapter.sentences.filter(sentence => !before.get(chapter.slideIndex)!.has(sentence)) }))
          .filter(({ added }) => added.length)
        if (!grown.length) break
        for (const { chapter, added } of grown) {
          chapter.sentences = chapter.sentences.filter(sentence => !added.includes(sentence))
          for (const sentence of added) await add(chapter, sentence)
        }
      }
      const content = plan.slides.filter(item => !FRAMING_LAYOUTS.includes(item.slide.layout ?? '') && item.claims.length)
      for (const item of content) {
        const chapter = result.narration[item.slideIndex]
        const thin = () => !chapter.sentences.some(sentence => sentence.kind === 'factual') || wordsOf(chapter) < THIN_SLIDE_WORDS
        await readOut(item, () => !thin())
        const named = thin() ? transition(chapter) : undefined
        if (named) await add(chapter, named, true)
      }
      for (const item of plan.slides.filter(item => item.slide.layout === 'Recap')) {
        const chapter = result.narration[item.slideIndex]
        for (const candidate of recapFallbacks(item, claims, chapter.sentences, elsewhere(chapter))) {
          if (chapter.sentences.length >= RECAP_SENTENCES) break
          await add(chapter, candidate)
        }
        if (chapter.sentences.length < RECAP_SENTENCES && !chapter.sentences.some(sentence => sentence.kind === 'connective'))
          await add(chapter, { id: '', kind: 'connective', text: RECAP_OPENER, citations: [], cues: [], revealSpanIds: [] }, true)
      }
      const shortfall = (item: PlannedSlide) => item.budget - wordsOf(result.narration[item.slideIndex])
      for (const item of [...content].sort((a, b) => shortfall(b) - shortfall(a))) await readOut(item, () => !short() || shortfall(item) <= 0)
      for (const chapter of result.narration) {
        const layout = result.deck.slides[chapter.slideIndex].layout ?? ''
        // Every narrated slide says something, and while the video is short a content slide opens by naming its title.
        if (['Title', 'Sources'].includes(layout) || (chapter.sentences.length && (!short() || FRAMING_LAYOUTS.includes(layout)))) continue
        const named = transition(chapter)
        if (named) await add(chapter, named, true)
      }
      return { json: result }
    },
  }
}
