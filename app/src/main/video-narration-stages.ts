import { readFile } from 'node:fs/promises'
import type { JobType, StageContext } from './jobs'
import type { SlidesStageDeps } from './slides-job'
import { checkArtifactUnits } from './artifact-grounding'
import { fitSlidesSourceRequest } from './slides-context'
import type { GroundingResult } from './grounding'
import type { LlamaChatRequest } from './llama-server'
import type { VideoScript, VideoSentence } from '../shared/video'
import { videoTargets, orderVideoReveals } from '../shared/video-targets'
import type { NarrationWriter } from './video-narration'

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
