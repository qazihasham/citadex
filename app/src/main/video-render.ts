import type { BrowserWindowConstructorOptions } from 'electron'
import { randomUUID } from 'node:crypto'
import { closeSync, openSync, renameSync, rmSync, writeSync } from 'node:fs'
import { open } from 'node:fs/promises'
import type { ThemeValues } from '../shared/deck'
import { videoRenderChannels } from '../shared/video-render-channels'
import { videoSize, withPictureFiles, type VideoRenderDetails, type VideoRenderPageData } from '../shared/video-render'
import type { VideoRenderPlan } from '../shared/video-render-plan'
import { playerPictureFiles } from './scene-stills-media'

type HandlerEvent = { sender?: unknown }
type CapturedImage = { toPNG(): Buffer; getSize(): { width: number; height: number }; resize(options: { width: number; height: number; quality?: 'good' | 'better' | 'best' }): CapturedImage }
export type RenderWindow = {
  loadFile(file: string): Promise<unknown>
  loadURL(url: string): Promise<unknown>
  setContentSize(width: number, height: number): void
  destroy(): void
  webContents: {
    /** Per-window IPC: handlers here only hear this window's own page, never another window's. */
    ipc: { handle<Args extends unknown[]>(channel: string, listener: (event: HandlerEvent, ...args: Args) => unknown): void }
    capturePage(rect: { x: number; y: number; width: number; height: number }): Promise<CapturedImage>
    setWindowOpenHandler(handler: () => { action: 'deny' }): void
    on(event: 'will-navigate', handler: (event: { preventDefault(): void }) => void): unknown
  }
}

export type VideoRenderInput = {
  plan: VideoRenderPlan
  /** The mixed 48 kHz stereo narration for the whole video. */
  audioPath: string
  outputPath: string
  theme: ThemeValues
  /** Source figure and Illustration URLs to the local file URLs from `resolveStillsFigureFiles`. */
  figureFiles: Record<string, string>
}
const WAV_HEADER_BYTES = 44
const SAMPLE_BYTES = 4

/** The mixed narration is a 48 kHz stereo 16-bit WAV with a 44-byte header (`mixNarration`); check it is the length the plan needs. */
async function openNarration(path: string, expectedSamples: number) {
  const file = await open(path, 'r')
  try {
    const header = Buffer.alloc(WAV_HEADER_BYTES)
    const { bytesRead } = await file.read(header, 0, WAV_HEADER_BYTES, 0)
    if (bytesRead < WAV_HEADER_BYTES || header.toString('latin1', 0, 4) !== 'RIFF' || header.toString('latin1', 8, 12) !== 'WAVE' || header.toString('latin1', 36, 40) !== 'data'
      || header.readUInt16LE(20) !== 1 || header.readUInt16LE(22) !== 2 || header.readUInt32LE(24) !== 48_000 || header.readUInt16LE(34) !== 16) {
      throw new Error('The narration must be a 48 kHz stereo 16-bit WAV with a 44-byte header')
    }
    const samples = header.readUInt32LE(40) / SAMPLE_BYTES
    if (samples !== expectedSamples) throw new Error(`The narration has ${samples} samples but the video needs ${expectedSamples}`)
    return file
  } catch (error) { await file.close(); throw error }
}

export type VideoRenderResult = VideoRenderDetails & { renderSeconds: number }
export type VideoRenderer = ReturnType<typeof createVideoRenderer>

/**
 * Main owns the hidden window, the local pictures and the output file. The page draws each frame, main captures it,
 * the page encodes it (WebCodecs H.264 and AAC through Mediabunny) and main writes the MP4 as the page produces it.
 */
export function createVideoRenderer(options: {
  createWindow(options: BrowserWindowConstructorOptions): RenderWindow
  player: { file: string } | { url: string }
  preload: string
}) {
  let running = false
  return {
    async render(input: VideoRenderInput, hooks: { onFrame?(frame: number, total: number): void; signal?: AbortSignal } = {}): Promise<VideoRenderResult> {
      const { signal } = hooks
      signal?.throwIfAborted()
      if (running) throw new Error('A video render is already running')
      running = true
      const started = performance.now()
      const size = videoSize(input.plan.aspect)
      const temporary = `${input.outputPath}.tmp`
      let window: RenderWindow | undefined
      let descriptor: number | undefined
      let narration: Awaited<ReturnType<typeof openNarration>> | undefined
      let onAbort: (() => void) | undefined
      let ended = false
      const cleanup = () => {
        ended = true
        if (signal && onAbort) signal.removeEventListener('abort', onAbort)
        if (descriptor !== undefined) { try { closeSync(descriptor) } catch { /* already closed */ } descriptor = undefined }
        void narration?.close().catch(() => {})
        narration = undefined
        try { window?.destroy() } catch { /* already destroyed */ }
        window = undefined
      }
      try {
        const plan = withPictureFiles(input.plan, await playerPictureFiles(input.figureFiles))
        signal?.throwIfAborted()
        const totalSamples = Math.round(plan.durationSeconds * 48_000)
        narration = await openNarration(input.audioPath, totalSamples)
        signal?.throwIfAborted()
        const page: VideoRenderPageData = { aspect: plan.aspect, scenes: plan.scenes, timings: plan.timings, frames: plan.frames, theme: input.theme }
        const shown = options.createWindow({ show: false, width: size.width, height: size.height, useContentSize: true, frame: false,
          webPreferences: { preload: options.preload, contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: true,
            backgroundThrottling: false, partition: `video-render-${randomUUID()}` } })
        window = shown
        const result = await new Promise<VideoRenderResult>((resolve, reject) => {
          const ipc = shown.webContents.ipc
          const fail = (error: unknown) => { ended = true; reject(error instanceof Error ? error : new Error(String(error))) }
          const guarded = <A extends never[], R>(work: (...args: A) => R | Promise<R>) => async (_event: HandlerEvent, ...args: A): Promise<R> => {
            try {
              // A page that is still running after an abort or failure must not reopen the partial file.
              if (ended) throw new Error('The video render has ended')
              return await work(...args)
            } catch (error) { fail(error); throw error }
          }
          onAbort = () => fail(signal!.reason ?? new DOMException('The video render was cancelled', 'AbortError'))
          if (signal) { if (signal.aborted) return onAbort(); signal.addEventListener('abort', onAbort, { once: true }) }
          ipc.handle(videoRenderChannels.load, guarded(() => page))
          // The page asks for the narration a few seconds at a time, so it never holds a whole long track.
          ipc.handle(videoRenderChannels.audio, guarded(async (start: number, count: number) => {
            if (!Number.isInteger(start) || !Number.isInteger(count) || start < 0 || count <= 0 || start + count > totalSamples) throw new Error('The narration range is outside the video')
            const bytes = Buffer.alloc(count * SAMPLE_BYTES)
            const { bytesRead } = await narration!.read(bytes, 0, bytes.length, WAV_HEADER_BYTES + start * SAMPLE_BYTES)
            if (bytesRead !== bytes.length) throw new Error('The narration file ended early')
            return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length)
          }))
          ipc.handle(videoRenderChannels.capture, guarded(async () => {
            let image = await shown.webContents.capturePage({ x: 0, y: 0, ...size })
            const captured = image.getSize()
            // A display scale other than 100% makes the capture larger; the encoder needs exactly the format's size.
            if (captured.width !== size.width || captured.height !== size.height) image = image.resize({ ...size, quality: 'best' })
            return new Uint8Array(image.toPNG())
          }))
          ipc.handle(videoRenderChannels.write, guarded((position: number, data: Uint8Array) => {
            descriptor ??= openSync(temporary, 'w')
            writeSync(descriptor, data, 0, data.byteLength, position)
          }))
          ipc.handle(videoRenderChannels.progress, guarded((frame: number) => { hooks.onFrame?.(frame, plan.frames) }))
          ipc.handle(videoRenderChannels.complete, guarded((details: VideoRenderDetails) => {
            if (descriptor === undefined) throw new Error('The render page finished without writing a video')
            closeSync(descriptor)
            descriptor = undefined
            renameSync(temporary, input.outputPath)
            resolve({ renderSeconds: (performance.now() - started) / 1000, videoEncoderPath: details.videoEncoderPath, audioEncoderPath: details.audioEncoderPath })
          }))
          ipc.handle(videoRenderChannels.fail, guarded((message: string) => { throw new Error(message) }))
          shown.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
          shown.webContents.on('will-navigate', event => event.preventDefault())
          shown.setContentSize(size.width, size.height)
          void ('file' in options.player ? shown.loadFile(options.player.file) : shown.loadURL(options.player.url)).catch(fail)
        })
        return result
      } catch (error) {
        cleanup()
        rmSync(temporary, { force: true })
        throw error
      } finally {
        cleanup()
        running = false
      }
    },
  }
}
