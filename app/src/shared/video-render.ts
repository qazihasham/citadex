import type { Aspect, SceneList, Timing } from '../renderer/src/scene/timeline'
import type { ThemeValues } from './deck'
import type { VideoInput } from './video'
import { VIDEO_FPS, type VideoRenderPlan } from './video-render-plan'

/** The video's two formats: `VideoInput.format` is the Presenter-facing name, `Aspect` is what the scene renderer draws. */
export type VideoFormat = 'landscape' | 'portrait'

export function aspectOfFormat(format: VideoInput['format']): Aspect {
  if (format === '16:9') return 'landscape'
  if (format === '9:16') return 'portrait'
  throw new Error(`Unknown video format: ${String(format)}`)
}

/** Output size in pixels; the capture and the encoder both use it. */
export function videoSize(aspect: Aspect): { width: number; height: number } {
  return aspect === 'landscape' ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 }
}

export function videoFileName(aspect: Aspect): string {
  return `video-${aspect}.mp4`
}

/** What the render page needs; pictures are already data URLs and the narration is read separately as bytes. */
export type VideoRenderPageData = {
  aspect: Aspect
  scenes: SceneList
  timings: Timing[]
  frames: number
  theme: ThemeValues
}

export type VideoRenderDetails = { videoEncoderPath: string; audioEncoderPath: string }

/**
 * A copy of the plan whose pictures point at the given files (Source figure and Illustration URLs to data URLs).
 * Pure; the saved deck and the plan passed in are never changed.
 */
export function withPictureFiles(plan: VideoRenderPlan, files: Record<string, string>): VideoRenderPlan {
  const copy = structuredClone(plan)
  const swap = (picture: { src: string } | undefined) => { if (picture && files[picture.src]) picture.src = files[picture.src] }
  for (const slide of copy.scenes.slides) {
    swap(slide.illustration)
    swap(slide.figure)
    const layout = slide.layoutData as { picture?: { src: string }; pictures?: Array<{ picture: { src: string } }> } | undefined
    swap(layout?.picture)
    for (const item of layout?.pictures ?? []) swap(item.picture)
    // A Source page's image is a plain path in its slide, not a picture object.
    if (slide.layoutData?.layout === 'SourcePage' && files[slide.layoutData.image]) slide.layoutData.image = files[slide.layoutData.image]
  }
  return copy
}

/** The `render.json` the stage writes in its folder; the acceptance checker reads exactly this. */
export type VideoRenderManifest = {
  format: VideoFormat
  file: string
  width: number
  height: number
  fps: 30
  frames: number
  durationSeconds: number
  slides: { slideIndex: number; enterSeconds: number }[]
  sentences: { sentenceId: string; slideIndex: number; startSeconds: number; endSeconds: number }[]
  renderSeconds: number
}

export function videoRenderManifest(plan: VideoRenderPlan, file: string, renderSeconds: number): VideoRenderManifest {
  const size = videoSize(plan.aspect)
  return {
    format: plan.aspect, file, ...size, fps: VIDEO_FPS, frames: plan.frames, durationSeconds: plan.durationSeconds,
    slides: plan.slides.map(({ slideIndex, enterSeconds }) => ({ slideIndex, enterSeconds })),
    sentences: plan.sentences.map(({ sentenceId, slideIndex, startSeconds, endSeconds }) => ({ sentenceId, slideIndex, startSeconds, endSeconds })),
    renderSeconds,
  }
}
