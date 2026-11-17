import type { JobType } from './jobs'
import { createSlidesStages, type SlidesStageDeps } from './slides-job'
import type { VideoInput } from '../shared/video'
import { createNarrationGroundingStage, createVideoNarrationStage, createVideoSaveStage } from './video-narration-stages'
import { createNarrationAudioStage, type NarrationAudioDeps } from './video-audio'
import { createSaveVideoStage, createVideoRenderStage, type VideoRenderDeps } from './video-render-job'

/**
 * `audio` adds the recording stage and `render` (which needs `audio`) the rendering stage, then, when it holds `artifacts`,
 * the stage that saves the video Artifact. Without them the Job ends at the saved script (dev runs and script tests).
 */
export function createVideoJobType(deps: SlidesStageDeps & { audio?: NarrationAudioDeps; render?: VideoRenderDeps }): JobType {
  if (deps.render && !deps.audio) throw new Error('Rendering the video needs the narration audio stage')
  const slides = createSlidesStages(deps).map(stage => ({ ...stage, run: (ctx: Parameters<typeof stage.run>[0]) =>
    stage.run({ ...ctx, input: { ...ctx.input as VideoInput,
      slideCount: Math.max(5, Math.min(30, Math.round(2 * (ctx.input as VideoInput).lengthMinutes) + 2)) } }) }))
  // The narration reads the deck from the Illustrations stage (4) and the claims from the ledger (0).
  return { type: 'video', stages: [...slides, createVideoNarrationStage(deps, 4, 0), createNarrationGroundingStage(deps, 0, 5), createVideoSaveStage(6),
    ...(deps.audio ? [createNarrationAudioStage(deps.audio, slides.length + 2)] : []),
    ...(deps.render ? [createVideoRenderStage(deps.render, slides.length + 2, slides.length + 3),
      ...(deps.render.artifacts ? [createSaveVideoStage(deps.render.artifacts, slides.length + 2, slides.length + 3, slides.length + 4)] : [])] : [])] }
}
