import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Deck, DeckSlide } from '../shared/deck'
import type { VideoInput, VideoScript } from '../shared/video'
import { videoRenderChannels } from '../shared/video-render-channels'
import type { VideoRenderManifest } from '../shared/video-render'
import type { Artifacts } from './artifacts'
import { writeMonoPcmWav } from './higgs'
import type { StageContext } from './jobs'
import type { NarrationTiming } from './video-audio'
import { createVideoJobType } from './video-job'
import { createSaveVideoStage, createVideoRenderStage, type VideoRenderDeps } from './video-render-job'
import { createVideoRenderer, type RenderWindow, type VideoRenderer } from './video-render'

let directory: string
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'citadex-video-render-')) })
afterEach(() => rmSync(directory, { recursive: true, force: true }))

const base = { notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }] }
const slides: DeckSlide[] = [
  { ...base, layout: 'Title', title: 'Trial', bullets: [], subtitle: 'Methods' },
  { ...base, layout: 'Statement', title: 'Claim', bullets: [], statement: 'It worked' },
  { ...base, layout: 'Sources', title: 'Sources', bullets: [{ id: 'src1', text: 'Trial paper', citationMarkers: ['1'], subBullets: [] }] },
]
const sentence = (id: string) => ({ id, kind: 'factual' as const, text: id, citations: [], cues: [], revealSpanIds: [] })
function script(overrides: Partial<VideoInput> = {}): VideoScript {
  const deck: Deck = { id: 'd', title: 'Deck', theme: { id: 'paper', tokens: {} }, style: {}, slides }
  return { deck, narration: [{ slideIndex: 0, sentences: [sentence('welcome')] }, { slideIndex: 1, sentences: [sentence('claim')] }, { slideIndex: 2, sentences: [] }],
    chapters: [], wordCount: 2, estimatedMinutes: 0.01, report: { units: [], cuts: [], passedAfterRepair: [] },
    settings: { format: '16:9', showCitations: true, sourceIds: ['source'], ...overrides } as VideoInput }
}

/** A Job folder holding the saved script and the recorded narration, as the earlier stages leave it. */
function setupJob(options: { script?: VideoScript; format?: VideoInput['format'] } = {}) {
  const saved = options.script ?? script({ format: options.format ?? '16:9' })
  const scriptOutput = join(directory, '08-save.json')
  const audioFolder = join(directory, '09-narration-audio')
  const renderFolder = join(directory, '10-render')
  mkdirSync(audioFolder); mkdirSync(renderFolder)
  writeFileSync(scriptOutput, JSON.stringify(saved))
  const rate = 24_000
  const lines = [['welcome', 0, 1], ['claim', 1, 2]] as const
  const timings: NarrationTiming[] = []
  let clock = 0
  for (const [id, slideIndex, seconds] of lines) {
    writeFileSync(join(audioFolder, `${id}.wav`), writeMonoPcmWav({ sampleRate: rate, samples: new Int16Array(rate * seconds).fill(1000) }))
    timings.push({ slideIndex, sentenceId: id, file: `${id}.wav`, startSeconds: clock, endSeconds: clock + seconds })
    clock += seconds
  }
  writeFileSync(join(audioFolder, 'timings.json'), JSON.stringify(timings))
  writeFileSync(`${audioFolder}.json`, JSON.stringify({ timingsPath: join(audioFolder, 'timings.json'), totalSeconds: clock, lines: lines.length }))
  const progress: string[] = []
  const controller = new AbortController()
  const ctx: StageContext = {
    jobId: 'job', notebookId: 'notebook', input: saved.settings, outputPaths: Array.from({ length: 12 }, () => ''), workDirectory: renderFolder,
    signal: controller.signal, reportProgress: (_fraction, step) => { if (step) progress.push(step) }, runEngine: work => work.execute(work.engine, () => {}),
    piece: async (name, make) => {
      const path = join(renderFolder, name)
      if (!existsSync(path)) { const data = await make(); controller.signal.throwIfAborted(); writeFileSync(`${path}.tmp`, data); writeFileSync(path, data); rmSync(`${path}.tmp`) }
      return path
    },
  }
  ctx.outputPaths[7] = scriptOutput
  ctx.outputPaths[8] = `${audioFolder}.json`
  return { ctx, progress, controller, renderFolder, saved }
}

function fakeRenderer(frames?: (input: Parameters<VideoRenderer['render']>[0], frame: number) => Promise<void> | void) {
  const render = vi.fn(async (input: Parameters<VideoRenderer['render']>[0], hooks: Parameters<VideoRenderer['render']>[1] = {}) => {
    for (let frame = 1; frame <= input.plan.frames; frame++) { await frames?.(input, frame); hooks.onFrame?.(frame, input.plan.frames) }
    writeFileSync(input.outputPath, 'MP4')
    return { renderSeconds: 12.5, videoEncoderPath: 'hardware', audioEncoderPath: 'native' }
  })
  const deps: VideoRenderDeps = { renderer: { render }, figureFiles: () => ({}) }
  return { render, deps }
}

test('renders the chosen format, reports "Frame N of M" and writes the render.json contract beside the MP4', async () => {
  const { ctx, progress, renderFolder } = setupJob()
  const { render, deps } = fakeRenderer()

  const output = await createVideoRenderStage(deps, 7, 8).run(ctx)

  const input = render.mock.calls[0][0]
  expect(input.plan.aspect).toBe('landscape')
  expect(input.outputPath).toBe(join(renderFolder, 'video-landscape.mp4'))
  expect(input.theme).toEqual({ id: 'paper', tokens: {} })
  expect(existsSync(input.audioPath)).toBe(true)
  // The mixed narration is exactly as long as the video: 48 kHz, 16-bit, stereo, plus a 44-byte header.
  expect(statSync(input.audioPath).size).toBe(44 + Math.round(input.plan.durationSeconds * 48_000) * 4)
  const total = input.plan.frames
  expect(progress[0]).toBe(`Frame 1 of ${total}`)
  expect(progress.at(-1)).toBe(`Frame ${total} of ${total}`)
  expect(progress.length).toBeLessThan(total)
  expect(progress.every(text => /^Frame \d+ of \d+$/.test(text))).toBe(true)

  const manifest = JSON.parse(readFileSync(join(renderFolder, 'render.json'), 'utf8')) as VideoRenderManifest
  expect(output).toEqual({ json: manifest })
  expect(Object.keys(manifest)).toEqual(['format', 'file', 'width', 'height', 'fps', 'frames', 'durationSeconds', 'slides', 'sentences', 'renderSeconds'])
  expect(manifest).toMatchObject({ format: 'landscape', file: 'video-landscape.mp4', width: 1920, height: 1080, fps: 30, frames: total, renderSeconds: 12.5 })
  expect(manifest.durationSeconds).toBe(total / 30)
  expect(manifest.slides.map(slide => slide.slideIndex)).toEqual([0, 1, 2])
  expect(manifest.sentences.map(line => line.sentenceId)).toEqual(['welcome', 'claim'])
  expect(manifest.sentences[0].startSeconds).toBeCloseTo(0.5)
  expect(readdirSync(renderFolder).sort()).toEqual(['narration-mix.wav', 'render.json', 'video-landscape.mp4'])
})

test('a 9:16 Video renders the portrait format', async () => {
  const { ctx, renderFolder } = setupJob({ format: '9:16' })
  const { render, deps } = fakeRenderer()
  await createVideoRenderStage(deps, 7, 8).run(ctx)
  expect(render.mock.calls[0][0].plan.aspect).toBe('portrait')
  expect(JSON.parse(readFileSync(join(renderFolder, 'render.json'), 'utf8'))).toMatchObject({ format: 'portrait', file: 'video-portrait.mp4', width: 1080, height: 1920 })
})

test('the Show citations choice reaches the player in the plan it is given', async () => {
  for (const showCitations of [true, false]) {
    const { ctx } = setupJob({ script: script({ showCitations }) })
    const { render, deps } = fakeRenderer()
    await createVideoRenderStage(deps, 7, 8).run(ctx)
    expect(render.mock.calls[0][0].plan.scenes.showCitations).toBe(showCitations)
    rmSync(directory, { recursive: true, force: true })
    directory = mkdtempSync(join(tmpdir(), 'citadex-video-render-'))
  }
})

test('the Show the laser pointer choice reaches the plan, and a script without it shows the laser', async () => {
  for (const showLaser of [undefined, true, false]) {
    const { ctx } = setupJob({ script: script(showLaser === undefined ? {} : { showLaser }) })
    const { render, deps } = fakeRenderer()
    await createVideoRenderStage(deps, 7, 8).run(ctx)
    expect(render.mock.calls[0][0].plan.scenes.showLaser).toBe(showLaser ?? true)
    rmSync(directory, { recursive: true, force: true })
    directory = mkdtempSync(join(tmpdir(), 'citadex-video-render-'))
  }
})

test('a finished render is reused on resume, while a paused one starts again from its first frame', async () => {
  const { ctx, progress, renderFolder } = setupJob()
  let interrupted = true
  const first: number[] = []
  const { render, deps } = fakeRenderer((_input, frame) => {
    if (interrupted) first.push(frame)
    if (interrupted && frame === 20) throw new DOMException('Paused', 'AbortError')
  })
  const stage = createVideoRenderStage(deps, 7, 8)

  await expect(stage.run(ctx)).rejects.toMatchObject({ name: 'AbortError' })
  expect(existsSync(join(renderFolder, 'render.json'))).toBe(false)
  expect(first.at(-1)).toBe(20)

  interrupted = false
  progress.length = 0
  await stage.run(ctx)
  expect(render).toHaveBeenCalledTimes(2)
  expect(progress[0]).toMatch(/^Frame 1 of /)
  expect(existsSync(join(renderFolder, 'render.json'))).toBe(true)

  // Resuming after the stage finished does not render again, and gives the same manifest.
  const manifest = readFileSync(join(renderFolder, 'render.json'), 'utf8')
  const again = await stage.run(ctx)
  expect(render).toHaveBeenCalledTimes(2)
  expect(again).toEqual({ json: JSON.parse(manifest) })
})

test('aborting the render destroys the window and leaves no partial MP4 or render.json', async () => {
  const { ctx, controller, renderFolder } = setupJob()
  const handlers = new Map<string, (event: object, ...args: unknown[]) => unknown>()
  const window = {
    destroyed: false,
    loadFile: async () => {
      void (async () => {
        await handlers.get(videoRenderChannels.write)!({}, 0, new Uint8Array([1, 2, 3]))
        expect(existsSync(join(renderFolder, 'video-landscape.mp4.tmp'))).toBe(true)
        controller.abort()
      })()
    },
    loadURL: async () => {}, setContentSize: () => {}, destroy() { window.destroyed = true },
    webContents: { ipc: { handle: (channel: string, listener: (event: object, ...args: unknown[]) => unknown) => { handlers.set(channel, listener) } },
      capturePage: async () => { throw new Error('not reached') }, setWindowOpenHandler: () => {}, on: () => {} },
  }
  const renderer = createVideoRenderer({ createWindow: () => window as unknown as RenderWindow, player: { file: 'render.html' }, preload: 'render.cjs' })

  await expect(createVideoRenderStage({ renderer, figureFiles: () => ({}) }, 7, 8).run(ctx)).rejects.toMatchObject({ name: 'AbortError' })

  expect(window.destroyed).toBe(true)
  expect(readdirSync(renderFolder)).toEqual(['narration-mix.wav'])
})

test('saves the video Artifact with the script, narration timings and a formats map of the rendered MP4', async () => {
  const { ctx, renderFolder, saved } = setupJob()
  const { deps } = fakeRenderer()
  const rendered = await createVideoRenderStage(deps, 7, 8).run(ctx)
  const renderOutput = join(directory, '10-render.json')
  writeFileSync(renderOutput, JSON.stringify((rendered as { json: unknown }).json))
  ctx.outputPaths[9] = renderOutput
  const saveVideo = vi.fn<Artifacts['saveVideo']>(() => ({ id: 'artifact' }) as ReturnType<Artifacts['saveVideo']>)

  const output = await createSaveVideoStage({ saveVideo } as never, 7, 8, 9).run(ctx)

  expect(output).toEqual({ json: { id: 'artifact' } })
  const call = saveVideo.mock.calls[0]![0]
  expect(call).toMatchObject({ jobId: 'job', notebookId: 'notebook', script: saved, audioDirectory: join(directory, '09-narration-audio'), formats: { landscape: join(renderFolder, 'video-landscape.mp4') } })
  expect(call.timings.map(timing => timing.sentenceId)).toEqual(['welcome', 'claim'])
  expect(call.durationSeconds).toBe((rendered as { json: VideoRenderManifest }).json.durationSeconds)
  expect(existsSync(call.formats.landscape!)).toBe(true)
})

test('the Video Job renders as its next stage only when render deps are configured, and saves the Artifact when it can', () => {
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
  const base = { database: {} as never, engine: {} as never }
  const audio = { audioEngine, voicesDirectory: 'voices' }
  const { deps } = fakeRenderer()
  const names = (type: ReturnType<typeof createVideoJobType>) => type.stages.map(stage => stage.name).slice(7)

  expect(names(createVideoJobType({ ...base, audio }))).toEqual(['save', 'narration-audio'])
  const rendering = createVideoJobType({ ...base, audio, render: deps })
  expect(names(rendering)).toEqual(['save', 'narration-audio', 'render'])
  expect(rendering.stages.at(-1)!.step).toBe('Rendering')
  const saving = createVideoJobType({ ...base, audio, render: { ...deps, artifacts: { saveVideo: vi.fn() } as never } })
  expect(names(saving)).toEqual(['save', 'narration-audio', 'render', 'save-video'])
  expect(saving.stages.at(-1)!.step).toBe('Saving the video')
  expect(() => createVideoJobType({ ...base, render: deps })).toThrow('needs the narration audio stage')
})
