import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { VideoRenderPlan } from '../shared/video-render-plan'
import { videoRenderChannels } from '../shared/video-render-channels'
import type { VideoRenderPageData } from '../shared/video-render'
import { createVideoRenderer, type RenderWindow } from './video-render'

let directory: string
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'video-render-')) })

/** A 48 kHz stereo 16-bit WAV as `mixNarration` writes it; sample i is i (left) and -i (right), so any range can be recognised. */
function narrationWav(samples: number, name = 'narration.wav'): string {
  const wav = Buffer.alloc(44 + samples * 4)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + samples * 4, 4); wav.write('WAVE', 8); wav.write('fmt ', 12); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(48_000, 24); wav.writeUInt32LE(192_000, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(samples * 4, 40)
  for (let index = 0; index < samples; index++) { wav.writeInt16LE(index % 30_000, 44 + index * 4); wav.writeInt16LE(-(index % 30_000), 46 + index * 4) }
  const path = join(directory, name)
  writeFileSync(path, wav)
  return path
}
const PLAN_SAMPLES = 4800 // the test plan: 3 frames at 30 fps is 0.1 s
afterEach(() => rmSync(directory, { recursive: true, force: true }))

const plan = (aspect: 'landscape' | 'portrait' = 'landscape'): VideoRenderPlan => ({
  aspect, timings: [{ index: 0, startSeconds: 0, endSeconds: 0 }], sentences: [], slides: [{ slideIndex: 0, enterSeconds: 0 }], durationSeconds: 0.1, frames: 3,
  scenes: { showCitations: false, slides: [{ id: 'a', enterAt: 0, title: 'Figure', bullets: [], cues: [],
    figure: { src: 'citadex-media://figures/f1', alt: '', credit: 'Study' } }] },
})
const theme = { id: 'paper', tokens: {} }

type Handler = (event: object, ...args: never[]) => unknown
/** A fake window; `page` plays the part of the hidden render page, calling the bridge the way the preload does. */
function fakeWindow(page: (call: (channel: string, ...args: unknown[]) => Promise<unknown>, window: ReturnType<typeof fakeWindow>) => Promise<void>) {
  const handlers = new Map<string, Handler>()
  const window = {
    handlers, destroyed: false, contentSize: undefined as [number, number] | undefined, capturedRects: [] as object[], imageSize: undefined as { width: number; height: number } | undefined,
    loadFile: vi.fn(async () => { void page((channel, ...args) => Promise.resolve((handlers.get(channel) as (event: object, ...rest: unknown[]) => unknown)({}, ...args)), window).catch(() => {}) }),
    loadURL: vi.fn(async () => { void page((channel, ...args) => Promise.resolve((handlers.get(channel) as (event: object, ...rest: unknown[]) => unknown)({}, ...args)), window).catch(() => {}) }),
    setContentSize(width: number, height: number) { window.contentSize = [width, height] },
    destroy() { window.destroyed = true },
    webContents: {
      ipc: { handle(channel: string, listener: Handler) { handlers.set(channel, listener) } },
      capturePage: vi.fn(async (rect: { width: number; height: number }) => {
        window.capturedRects.push(rect)
        const size = window.imageSize ?? { width: rect.width, height: rect.height }
        const image = { getSize: () => size, toPNG: () => Buffer.from(`png ${size.width}x${size.height}`), resize: vi.fn((to: { width: number; height: number }) => { window.imageSize = to; return image }) }
        return image
      }),
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
    },
  }
  return window
}

function renderer(window: ReturnType<typeof fakeWindow>, player: { file: string } | { url: string } = { file: 'render.html' }) {
  const createWindow = vi.fn<(options: object) => RenderWindow>(() => window as unknown as RenderWindow)
  return { createWindow, ...createVideoRenderer({ createWindow, player, preload: 'render.cjs' }) }
}

describe('createVideoRenderer', () => {
  test('runs the page, captures frames, writes the MP4 as the page produces it and reports progress', async () => {
    const picture = join(directory, 'figure.png')
    writeFileSync(picture, Buffer.from('PNGDATA'))
    const audioPath = narrationWav(PLAN_SAMPLES)
    const outputPath = join(directory, 'video-landscape.mp4')
    let loaded: VideoRenderPageData | undefined
    const audio: Uint8Array[] = []
    const frames: unknown[] = []
    const window = fakeWindow(async call => {
      loaded = await call(videoRenderChannels.load) as VideoRenderPageData
      audio.push(await call(videoRenderChannels.audio, 0, 100) as Uint8Array, await call(videoRenderChannels.audio, 4700, 100) as Uint8Array)
      await call(videoRenderChannels.write, 4, new Uint8Array([4, 5, 6]))
      await call(videoRenderChannels.write, 0, new Uint8Array([0, 1, 2, 3]))
      for (let frame = 1; frame <= 3; frame++) { frames.push(await call(videoRenderChannels.capture)); await call(videoRenderChannels.progress, frame) }
      await call(videoRenderChannels.complete, { videoEncoderPath: 'hardware', audioEncoderPath: 'native' })
    })
    const progress: Array<[number, number]> = []
    const video = renderer(window)

    const result = await video.render({ plan: plan(), audioPath, outputPath, theme, figureFiles: { 'citadex-media://figures/f1': pathToFileURL(picture).href } },
      { onFrame: (frame, total) => progress.push([frame, total]) })

    expect(result).toMatchObject({ videoEncoderPath: 'hardware', audioEncoderPath: 'native' })
    expect(result.renderSeconds).toBeGreaterThanOrEqual(0)
    expect([...readFileSync(outputPath)]).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(existsSync(`${outputPath}.tmp`)).toBe(false)
    expect(progress).toEqual([[1, 3], [2, 3], [3, 3]])
    // The page gets the narration as raw 16-bit stereo PCM, only the range it asked for.
    const pcm = audio.map(bytes => new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2))
    expect(audio.map(bytes => bytes.byteLength)).toEqual([400, 400])
    expect([pcm[0][0], pcm[0][1], pcm[0][198], pcm[0][199]]).toEqual([0, 0, 99, -99])
    expect([pcm[1][0], pcm[1][1], pcm[1][199]]).toEqual([4700, -4700, -4799])
    expect(frames).toHaveLength(3)
    expect(window.capturedRects[0]).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
    expect(window.contentSize).toEqual([1920, 1080])
    expect(window.destroyed).toBe(true)
    // The player gets the plan with its pictures as data URLs, and the Show citations choice.
    expect(loaded!.scenes.slides[0].figure?.src).toBe(`data:image/png;base64,${Buffer.from('PNGDATA').toString('base64')}`)
    expect(loaded!.scenes.showCitations).toBe(false)
    expect(loaded).toMatchObject({ aspect: 'landscape', frames: 3, theme })
  })

  test('opens a hidden, sandboxed window with only the render preload, and answers only that window', async () => {
    const window = fakeWindow(async call => {
      await call(videoRenderChannels.write, 0, new Uint8Array([1]))
      await call(videoRenderChannels.complete, { videoEncoderPath: 'software', audioEncoderPath: 'fallback' })
    })
    const video = renderer(window, { url: 'http://localhost:5173/render.html' })

    await video.render({ plan: plan('portrait'), audioPath: narrationWav(PLAN_SAMPLES), outputPath: join(directory, 'out.mp4'), theme, figureFiles: {} })

    const options = video.createWindow.mock.calls[0][0] as { show: boolean; width: number; height: number; webPreferences: Record<string, unknown> }
    expect(options).toMatchObject({ show: false, width: 1080, height: 1920 })
    expect(options.webPreferences).toMatchObject({ preload: 'render.cjs', contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: true, backgroundThrottling: false })
    expect(String(options.webPreferences.partition)).toMatch(/^video-render-/)
    expect(window.loadURL).toHaveBeenCalledWith('http://localhost:5173/render.html')
    expect([...window.handlers.keys()].sort()).toEqual(Object.values(videoRenderChannels).sort())
    expect(window.webContents.setWindowOpenHandler).toHaveBeenCalled()
    expect(window.webContents.on).toHaveBeenCalledWith('will-navigate', expect.any(Function))
  })

  test('scales a larger capture (a display scale above 100%) down to the format size', async () => {
    const window = fakeWindow(async call => {
      window.imageSize = { width: 2880, height: 1620 }
      await call(videoRenderChannels.capture)
      await call(videoRenderChannels.write, 0, new Uint8Array([1]))
      await call(videoRenderChannels.complete, { videoEncoderPath: 'software', audioEncoderPath: 'native' })
    })
    await renderer(window).render({ plan: plan(), audioPath: narrationWav(PLAN_SAMPLES), outputPath: join(directory, 'out.mp4'), theme, figureFiles: {} })
    expect(window.imageSize).toMatchObject({ width: 1920, height: 1080 })
  })

  test('aborting destroys the window and deletes the partial file', async () => {
    const controller = new AbortController()
    const outputPath = join(directory, 'video-landscape.mp4')
    let lateWrite: Promise<unknown> | undefined
    const window = fakeWindow(async (call) => {
      await call(videoRenderChannels.write, 0, new Uint8Array([1, 2, 3]))
      expect(existsSync(`${outputPath}.tmp`)).toBe(true)
      controller.abort()
      // The page is still running for a moment; it must not recreate the file.
      lateWrite = call(videoRenderChannels.write, 3, new Uint8Array([4]))
      await lateWrite.catch(() => {})
    })
    const pending = renderer(window).render({ plan: plan(), audioPath: narrationWav(PLAN_SAMPLES), outputPath, theme, figureFiles: {} }, { signal: controller.signal })

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(window.destroyed).toBe(true)
    expect(existsSync(`${outputPath}.tmp`)).toBe(false)
    expect(existsSync(outputPath)).toBe(false)
    await expect(lateWrite).rejects.toThrow('has ended')
  })

  test('does not open a window when already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const window = fakeWindow(async () => {})
    const video = renderer(window)
    await expect(video.render({ plan: plan(), audioPath: join(directory, 'never-read.wav'), outputPath: join(directory, 'x.mp4'), theme, figureFiles: {} }, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(video.createWindow).not.toHaveBeenCalled()
  })

  test('a page failure rejects with its message, destroys the window and leaves no partial file', async () => {
    const outputPath = join(directory, 'video-landscape.mp4')
    const window = fakeWindow(async call => {
      await call(videoRenderChannels.write, 0, new Uint8Array([1]))
      await call(videoRenderChannels.fail, 'No supported H.264 encoder')
    })
    await expect(renderer(window).render({ plan: plan(), audioPath: narrationWav(PLAN_SAMPLES), outputPath, theme, figureFiles: {} })).rejects.toThrow('No supported H.264 encoder')
    expect(window.destroyed).toBe(true)
    expect(existsSync(`${outputPath}.tmp`)).toBe(false)
    expect(existsSync(outputPath)).toBe(false)
  })

  test('refuses a second render while one is running, then works again', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>(resolve => { release = resolve })
    const first = fakeWindow(async call => {
      await gate
      await call(videoRenderChannels.write, 0, new Uint8Array([1]))
      await call(videoRenderChannels.complete, { videoEncoderPath: 'hardware', audioEncoderPath: 'native' })
    })
    const video = renderer(first)
    const input = (name: string) => ({ plan: plan(), audioPath: narrationWav(PLAN_SAMPLES), outputPath: join(directory, name), theme, figureFiles: {} })
    const running = video.render(input('one.mp4'))
    await vi.waitFor(() => expect(first.loadFile).toHaveBeenCalled())
    await expect(video.render(input('two.mp4'))).rejects.toThrow('already running')
    release()
    await running
    await expect(video.render(input('three.mp4'))).resolves.toBeDefined()
  })
})

describe('narration for the render', () => {
  const run = (audioPath: string, page: Parameters<typeof fakeWindow>[0]) => renderer(fakeWindow(page)).render({ plan: plan(), audioPath, outputPath: join(directory, 'out.mp4'), theme, figureFiles: {} })

  test('serves the very last sample', async () => {
    let last: Int16Array | undefined
    await run(narrationWav(PLAN_SAMPLES), async call => {
      const bytes = await call(videoRenderChannels.audio, 4799, 1) as Uint8Array
      last = new Int16Array(bytes.buffer, bytes.byteOffset, 2)
      await call(videoRenderChannels.write, 0, new Uint8Array([1]))
      await call(videoRenderChannels.complete, { videoEncoderPath: 'hardware', audioEncoderPath: 'native' })
    })
    expect([...last!]).toEqual([4799, -4799])
  })

  test.each([[-1, 10], [0, 0], [4795, 10], [1.5, 10]])('a request for samples %s to +%s fails the render rather than reading outside the video', async (start, count) => {
    await expect(run(narrationWav(PLAN_SAMPLES), async call => { await call(videoRenderChannels.audio, start, count) })).rejects.toThrow('The narration range is outside the video')
  })

  test('fails before opening a window when the mix is not the length of the video, or not the expected WAV', async () => {
    const window = fakeWindow(async () => {})
    const video = renderer(window)
    const input = (audioPath: string) => ({ plan: plan(), audioPath, outputPath: join(directory, 'out.mp4'), theme, figureFiles: {} })
    await expect(video.render(input(narrationWav(PLAN_SAMPLES - 1600, 'short.wav')))).rejects.toThrow('has 3200 samples but the video needs 4800')
    writeFileSync(join(directory, 'not.wav'), Buffer.from('not a wav file at all, but long enough to hold a header of forty-four bytes'))
    await expect(video.render(input(join(directory, 'not.wav')))).rejects.toThrow('48 kHz stereo 16-bit WAV')
    expect(video.createWindow).not.toHaveBeenCalled()
  })
})
