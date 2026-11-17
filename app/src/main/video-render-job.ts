import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { Deck, ThemeValues } from '../shared/deck'
import type { VideoFormatJobInput, VideoInput, VideoScript } from '../shared/video'
import { aspectOfFormat, videoFileName, videoRenderManifest, type VideoRenderManifest } from '../shared/video-render'
import { videoRenderPlan } from '../shared/video-render-plan'
import type { Artifacts } from './artifacts'
import type { JobType, StageContext } from './jobs'
import type { NarrationTiming } from './video-audio'
import { mixNarration } from './video-render-audio'
import type { VideoRenderer } from './video-render'

export interface VideoRenderDeps {
  /** The hidden-window renderer; tests give a fake one. */
  renderer: Pick<VideoRenderer, 'render'>
  /** Source figure and Illustration URLs of the deck to local file URLs (`resolveStillsFigureFiles`). */
  figureFiles(deck: Deck): Record<string, string> | Promise<Record<string, string>>
  /** When given, the Job ends by saving the video Artifact. */
  artifacts?: Pick<Artifacts, 'saveVideo'>
}

/** Frames reported to the Job: about once a second at the render's usual speed, plus the first and last. */
const PROGRESS_EVERY_FRAMES = 15

/**
 * Plan, mix and render one format of a narrated video into `workDirectory`.
 * Shared by the Job's render stage and the `video:render` dev command. `audioDirectory` holds the narration lines (a timing's file may also be an absolute path).
 */
export async function renderVideoFormat(deps: Pick<VideoRenderDeps, 'renderer' | 'figureFiles'>, args: {
  script: VideoScript
  timings: NarrationTiming[]
  audioDirectory: string
  workDirectory: string
  format: VideoInput['format']
  /** Default is the theme saved in the deck. */
  theme?: ThemeValues
  showCitations?: boolean
  signal: AbortSignal
  onFrame?(frame: number, total: number): void
}): Promise<VideoRenderManifest> {
  const aspect = aspectOfFormat(args.format)
  const plan = videoRenderPlan(args.script, args.timings, aspect, args.showCitations)
  const audioPath = join(args.workDirectory, 'narration-mix.wav')
  await mixNarration(plan.sentences.map(sentence => ({ file: resolve(args.audioDirectory, sentence.file), startSeconds: sentence.startSeconds })), plan.durationSeconds, audioPath)
  args.signal.throwIfAborted()
  const file = videoFileName(aspect)
  const result = await deps.renderer.render({ plan, audioPath, outputPath: join(args.workDirectory, file),
    theme: args.theme ?? args.script.deck.theme, figureFiles: await deps.figureFiles(args.script.deck) },
  { onFrame: args.onFrame, signal: args.signal })
  return videoRenderManifest(plan, file, result.renderSeconds)
}

const stageFolder = (outputPath: string) => outputPath.replace(/\.json$/, '')

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T
}

/** After the narration is recorded: draw every frame, encode H.264 and AAC, and write `render.json` beside the MP4. */
export function createVideoRenderStage(deps: VideoRenderDeps, scriptOutput: number, audioOutput: number): JobType['stages'][number] {
  return {
    name: 'render', step: 'Rendering',
    run: async (ctx: StageContext) => {
      const script = await readJson<VideoScript>(ctx.outputPaths[scriptOutput])
      const audioDirectory = stageFolder(ctx.outputPaths[audioOutput])
      const timings = await readJson<NarrationTiming[]>(join(audioDirectory, 'timings.json'))
      // render.json is written only after the MP4 is finished, so it marks a completed render: a resumed Job reuses it,
      // and a render that was paused starts again from its first frame.
      const path = await ctx.piece('render.json', async () => {
        let last = 0
        const manifest = await renderVideoFormat(deps, { script, timings, audioDirectory, workDirectory: ctx.workDirectory,
          format: (ctx.input as VideoInput).format, signal: ctx.signal,
          onFrame: (frame, total) => {
            if (frame !== 1 && frame !== total && frame - last < PROGRESS_EVERY_FRAMES) return
            last = frame
            ctx.reportProgress(frame / total, `Frame ${frame} of ${total}`)
          } })
        return Buffer.from(JSON.stringify(manifest))
      })
      return { json: await readJson<VideoRenderManifest>(path) }
    },
  }
}

/** Last stage: the rendered MP4, with the script, timings, cues and Verification report, becomes a `video` Artifact. */
export function createSaveVideoStage(artifacts: Pick<Artifacts, 'saveVideo'>, scriptOutput: number, audioOutput: number, renderOutput: number): JobType['stages'][number] {
  return {
    name: 'save-video', step: 'Saving the video',
    run: async ctx => {
      ctx.signal.throwIfAborted()
      const script = await readJson<VideoScript>(ctx.outputPaths[scriptOutput])
      const timings = await readJson<NarrationTiming[]>(join(stageFolder(ctx.outputPaths[audioOutput]), 'timings.json'))
      const manifest = await readJson<VideoRenderManifest>(ctx.outputPaths[renderOutput])
      return { json: artifacts.saveVideo({ jobId: ctx.jobId, notebookId: ctx.notebookId, script, timings, audioDirectory: stageFolder(ctx.outputPaths[audioOutput]),
        formats: { [manifest.format]: join(stageFolder(ctx.outputPaths[renderOutput]), manifest.file) }, durationSeconds: manifest.durationSeconds }) }
    },
  }
}

export interface VideoFormatDeps extends Pick<VideoRenderDeps, 'renderer' | 'figureFiles'> {
  artifacts: Pick<Artifacts, 'getVideo' | 'addVideoFormat'>
}

/**
 * Makes the other format of a saved video, inside the same Artifact: one stage that renders from the Artifact's own script,
 * narration lines and pictures, then adds the MP4 to it. Nothing is written, voiced or drawn again, so it needs no engine.
 */
export function createVideoFormatJobType(deps: VideoFormatDeps): JobType {
  return { type: 'video-format', stages: [{
    name: 'render', step: 'Rendering',
    run: async (ctx: StageContext) => {
      const { artifactId, format } = ctx.input as VideoFormatJobInput
      const aspect = aspectOfFormat(format)
      const video = deps.artifacts.getVideo(artifactId)
      if (video.notebookId !== ctx.notebookId) throw new Error('This video is not in this Notebook')
      if (video.formats[aspect]) throw new Error(`This video already has a ${format} version`)
      if (video.timings.some(timing => !existsSync(timing.file))) throw new Error("This video's narration was not kept, so another format cannot be made")
      // As in the render stage: render.json marks a finished MP4, and a paused render starts again from its first frame.
      const path = await ctx.piece('render.json', async () => {
        let last = 0
        const manifest = await renderVideoFormat(deps, { script: video.script, timings: video.timings, audioDirectory: ctx.workDirectory, workDirectory: ctx.workDirectory,
          format, signal: ctx.signal,
          onFrame: (frame, total) => {
            if (frame !== 1 && frame !== total && frame - last < PROGRESS_EVERY_FRAMES) return
            last = frame
            ctx.reportProgress(frame / total, `Frame ${frame} of ${total}`)
          } })
        return Buffer.from(JSON.stringify(manifest))
      })
      const manifest = await readJson<VideoRenderManifest>(path)
      deps.artifacts.addVideoFormat(artifactId, aspect, join(ctx.workDirectory, manifest.file))
      return { json: manifest }
    },
  }] }
}
