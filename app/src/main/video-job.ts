import { readFile } from 'node:fs/promises'
import type { JobType } from './jobs'
import { createSlidesStages, type SlidesStageDeps } from './slides-job'
import type { Deck } from '../shared/deck'
import type { VideoInput, VideoNarration, VideoScript } from '../shared/video'
import { videoTargets, orderVideoReveals } from '../shared/video-targets'
import type { VerificationReport } from './grounding'
import type { LedgerClaim } from './source-ledger'
import { createNarrationGroundingStage, narrationPieceWriter } from './video-narration-stages'
import { createNarrationAudioStage, type NarrationAudioDeps } from './video-audio'
import { createSaveVideoStage, createVideoRenderStage, type VideoRenderDeps } from './video-render-job'
import { planNarration, writeNarration, trimNarration, expandNarration, writeEnding, welcomeText, wordCount } from './video-narration'

/**
 * `audio` adds the recording stage and `render` (which needs `audio`) the rendering stage, then, when it holds `artifacts`,
 * the stage that saves the video Artifact. Without them the Job ends at the saved script (dev runs and script tests).
 */
export function createVideoJobType(deps: SlidesStageDeps & { audio?: NarrationAudioDeps; render?: VideoRenderDeps }): JobType {
  if (deps.render && !deps.audio) throw new Error('Rendering the video needs the narration audio stage')
  const slides = createSlidesStages(deps).map(stage => ({ ...stage, run: (ctx: Parameters<typeof stage.run>[0]) =>
    stage.run({ ...ctx, input: { ...ctx.input as VideoInput,
      slideCount: Math.max(5, Math.min(30, Math.round(2 * (ctx.input as VideoInput).lengthMinutes) + 2)) } }) }))
  return { type: 'video', stages: [...slides, {
    name: 'narration', step: 'Writing the narration',
    run: async ctx => {
      const { deck, report } = JSON.parse(await readFile(ctx.outputPaths[4], 'utf8')) as { deck: Deck; report: VerificationReport }
      // A deck ends on its Closing slide; the video ends on its short Sources card, so the Sources pages move after Closing.
      // Done before any slide index is used, so the narration, cues and render all see the same order.
      const isSources = (slide: Deck['slides'][number]) => slide.layout === 'Sources' || slide.kind === 'Sources'
      deck.slides = [...deck.slides.filter(slide => !isSources(slide)), ...deck.slides.filter(isSources)]
      const { claims } = JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as { claims: LedgerClaim[] }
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
  }, createNarrationGroundingStage(deps, 0, 5), {
    name: 'save', step: 'Saving the narration',
    run: async ctx => {
      const result = JSON.parse(await readFile(ctx.outputPaths[6], 'utf8')) as Pick<VideoScript, 'deck' | 'report' | 'narration'>
      // Fixed opening, as in Deep Dive, adds no Source claims and is added after grounding.
      const opening = welcomeText(result.deck.title, ctx.jobId)
      result.narration[0].sentences.unshift({ id: 'narration-welcome', kind: 'connective', text: opening, citations: [], cues: [],
        revealSpanIds: videoTargets(result.deck.slides[0], 0).map(target => target.spanId) })
      orderVideoReveals(result.narration[0].sentences, videoTargets(result.deck.slides[0], 0))
      const words = result.narration.flatMap(chapter => chapter.sentences).reduce((sum, sentence) => sum + wordCount(sentence.text), 0)
      const script: VideoScript = { ...result, settings: ctx.input as VideoInput, wordCount: words, estimatedMinutes: words / 150,
        chapters: result.deck.slides.map((slide, slideIndex) => ({ slideIndex, title: slide.title, sentenceIds: result.narration[slideIndex].sentences.map(sentence => sentence.id) })) }
      const path = await ctx.piece('video-script.json', async () => Buffer.from(JSON.stringify(script)))
      return { json: JSON.parse(await readFile(path, 'utf8')) }
    },
  }, ...(deps.audio ? [createNarrationAudioStage(deps.audio, slides.length + 2)] : []),
  ...(deps.render ? [createVideoRenderStage(deps.render, slides.length + 2, slides.length + 3),
    ...(deps.render.artifacts ? [createSaveVideoStage(deps.render.artifacts, slides.length + 2, slides.length + 3, slides.length + 4)] : [])] : [])] }
}
