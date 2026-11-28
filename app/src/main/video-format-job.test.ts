import { afterEach, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Deck, DeckSlide } from '../shared/deck'
import type { VideoFormatJobInput, VideoInput, VideoScript } from '../shared/video'
import { withPictureFiles, type VideoRenderManifest } from '../shared/video-render'
import { createArtifacts } from './artifacts'
import { openDatabase } from './database'
import { writeMonoPcmWav } from './higgs'
import { jobStageDirectoryName } from './job-stage-paths'
import type { StageContext } from './jobs'
import { resolveStillsFigureFiles } from './scene-stills-media'
import type { NarrationTiming } from './video-audio'
import type { VideoRenderer } from './video-render'
import { createVideoFormatJobType } from './video-render-job'
import { createWorkspace } from './workspace'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })

const jobId = '5c60b26c-40a8-4c9f-b83f-6cd17ffd7693'
const illustrationName = 'illustration-0123456789abcdef.png'
const base = { notes: '', citations: [{ marker: '1', sourceId: 'source', label: 'Study' }] }
const sentence = (id: string) => ({ id, kind: 'factual' as const, text: id, citations: [], cues: [], revealSpanIds: [] })

function script(showCitations = true, showLaser?: boolean): VideoScript {
  const slides: DeckSlide[] = [
    { ...base, layout: 'Title', title: 'Trial', bullets: [], subtitle: 'Methods' },
    { ...base, layout: 'Text and picture', title: 'Claim', bullets: [], picture: { kind: 'illustration', src: `citadex-media://illustrations/${jobId}/${illustrationName}`, alt: 'A paper boat' } },
    { ...base, layout: 'Text and picture', title: 'Figure', bullets: [], picture: { kind: 'source-figure', src: 'citadex-media://figures/figure-1', alt: 'Study figure', credit: 'Figure 1' } },
    { ...base, layout: 'Sources', title: 'Sources', bullets: [{ id: 'src1', text: 'Trial paper', citationMarkers: ['1'], subBullets: [] }] },
  ]
  const deck: Deck = { id: 'd', title: 'Deck', theme: { id: 'night', tokens: {} }, style: {}, slides }
  return { deck, narration: [{ slideIndex: 0, sentences: [sentence('welcome')] }, { slideIndex: 1, sentences: [sentence('claim')] }, { slideIndex: 2, sentences: [] }, { slideIndex: 3, sentences: [] }],
    chapters: [], wordCount: 2, estimatedMinutes: 0.01, report: { units: [], cuts: [], passedAfterRepair: [] },
    settings: { format: '16:9', showCitations, ...(showLaser === undefined ? {} : { showLaser }), sourceIds: ['source'] } as VideoInput }
}

/** A real Artifacts store holding a landscape video whose Job folder has been removed, as it is some time after the Job. */
function setup(options: { showCitations?: boolean; showLaser?: boolean } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-format-'))
  const databasePath = join(directory, 'citadex.db')
  const database = openDatabase(databasePath)
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'storage.root', directory)
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const otherNotebook = workspace.create('Other')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source', 'hash', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
  const figure = join(directory, 'Library', 'source', 'figure.png')
  mkdirSync(join(directory, 'Library', 'source'), { recursive: true })
  writeFileSync(figure, 'figure')
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('figure-1', 'source', 2, 'Figure 1.', ?)", figure)
  const changes: string[] = []
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace, onChanged: id => changes.push(id) })

  // The Job's own folder: the narration lines, the Illustration, and the finished landscape MP4.
  const job = join(directory, 'Jobs', jobId)
  const audio = join(job, '09-narration-audio')
  mkdirSync(audio, { recursive: true })
  mkdirSync(join(job, jobStageDirectoryName(4, 'illustrations')), { recursive: true })
  writeFileSync(join(job, jobStageDirectoryName(4, 'illustrations'), illustrationName), 'illustration')
  const rate = 24_000
  const timings: NarrationTiming[] = []
  let clock = 0
  for (const [id, slideIndex, seconds] of [['welcome', 0, 1], ['claim', 1, 2]] as const) {
    writeFileSync(join(audio, `${id}.wav`), writeMonoPcmWav({ sampleRate: rate, samples: new Int16Array(rate * seconds).fill(1000) }))
    timings.push({ slideIndex, sentenceId: id, file: `${id}.wav`, startSeconds: clock, endSeconds: clock + seconds })
    clock += seconds
  }
  const landscape = join(job, 'video-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  const artifact = artifacts.saveVideo({ jobId, notebookId: notebook.id, script: script(options.showCitations, options.showLaser), timings, audioDirectory: audio, formats: { landscape }, durationSeconds: 8 })
  changes.length = 0
  rmSync(join(directory, 'Jobs'), { recursive: true, force: true })

  const work = join(directory, 'Jobs', 'format-job', '01-render')
  mkdirSync(work, { recursive: true })
  const progress: string[] = []
  const controller = new AbortController()
  const context = (input: VideoFormatJobInput, notebookId = notebook.id): StageContext => ({
    jobId: 'format-job', notebookId, input, outputPaths: [], workDirectory: work, signal: controller.signal,
    reportProgress: (_fraction, step) => { if (step) progress.push(step) }, runEngine: () => { throw new Error('No model is used to make another format') },
    piece: async (name, make) => {
      const path = join(work, name)
      if (!existsSync(path)) { const data = await make(); controller.signal.throwIfAborted(); writeFileSync(path, data) }
      return path
    },
  })
  return { directory, databasePath, notebook, otherNotebook, artifacts, artifact, changes, work, progress, context }
}

function fakeRenderer(frames?: (frame: number) => void) {
  const render = vi.fn(async (input: Parameters<VideoRenderer['render']>[0], hooks: Parameters<VideoRenderer['render']>[1] = {}) => {
    for (let frame = 1; frame <= input.plan.frames; frame++) { frames?.(frame); hooks.onFrame?.(frame, input.plan.frames) }
    writeFileSync(input.outputPath, 'PORTRAIT')
    return { renderSeconds: 7, videoEncoderPath: 'hardware', audioEncoderPath: 'native' }
  })
  return { render }
}

test('is one Video Job stage, "Rendering", that needs no model, voice or Illustration engine', () => {
  const type = createVideoFormatJobType({ renderer: fakeRenderer(), figureFiles: () => ({}), artifacts: {} as never })
  expect(type.type).toBe('video-format')
  expect(type.stages.map(stage => [stage.name, stage.step])).toEqual([['render', 'Rendering']])
})

test('renders the other format from the saved Artifact and adds it to the same Artifact, with progress as "Frame N of M"', async () => {
  const { databasePath, artifacts, artifact, changes, work, progress, notebook, context } = setup()
  const renderer = fakeRenderer()
  const type = createVideoFormatJobType({ renderer, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts })

  const output = await type.stages[0].run(context({ artifactId: artifact.id, format: '9:16' })) as { json: VideoRenderManifest }

  const input = renderer.render.mock.calls[0][0]
  expect(input.plan.aspect).toBe('portrait')
  expect(input.outputPath).toBe(join(work, 'video-portrait.mp4'))
  // The script's own theme, and its own Show citations choice.
  expect(input.theme).toEqual({ id: 'night', tokens: {} })
  expect(input.plan.scenes.showCitations).toBe(true)
  // A video saved before the laser setting has none saved, and shows the laser.
  expect(input.plan.scenes.showLaser).toBe(true)
  expect(existsSync(input.audioPath)).toBe(true)
  const total = input.plan.frames
  expect(progress[0]).toBe(`Frame 1 of ${total}`)
  expect(progress.at(-1)).toBe(`Frame ${total} of ${total}`)
  expect(progress.every(text => /^Frame \d+ of \d+$/.test(text))).toBe(true)
  expect(output.json).toMatchObject({ format: 'portrait', file: 'video-portrait.mp4', width: 1080, height: 1920, frames: total, renderSeconds: 7 })

  // Same Artifact, now with both formats, and the Notebook is told.
  const folder = join(artifacts.getVideo(artifact.id).formats.landscape!, '..')
  expect(readFileSync(join(folder, 'video-portrait.mp4'), 'utf8')).toBe('PORTRAIT')
  expect(readFileSync(join(folder, 'video-landscape.mp4'), 'utf8')).toBe('LANDSCAPE')
  expect(JSON.parse(readFileSync(join(folder, 'formats.json'), 'utf8'))).toEqual({ landscape: 'video-landscape.mp4', portrait: 'video-portrait.mp4' })
  expect(changes).toEqual([notebook.id])
  expect(artifacts.listArtifacts(notebook.id)).toHaveLength(1)
})

test('the Show citations choice of the saved video reaches the render', async () => {
  const { databasePath, artifacts, artifact, context } = setup({ showCitations: false })
  const renderer = fakeRenderer()
  await createVideoFormatJobType({ renderer, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts }).stages[0].run(context({ artifactId: artifact.id, format: '9:16' }))
  expect(renderer.render.mock.calls[0][0].plan.scenes.showCitations).toBe(false)
})

test('the Show the laser pointer choice of the saved video reaches the render', async () => {
  const { databasePath, artifacts, artifact, context } = setup({ showLaser: false })
  const renderer = fakeRenderer()
  await createVideoFormatJobType({ renderer, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts }).stages[0].run(context({ artifactId: artifact.id, format: '9:16' }))
  expect(renderer.render.mock.calls[0][0].plan.scenes.showLaser).toBe(false)
})

test('every picture of the plan resolves to an existing file although the Job folder is gone', async () => {
  const { directory, databasePath, artifacts, artifact, context } = setup()
  expect(existsSync(join(directory, 'Jobs', jobId))).toBe(false)
  const found = new Set<string>()
  const render = vi.fn(async (input: Parameters<VideoRenderer['render']>[0]) => {
    // The renderer swaps each picture for the file it is given, then reads that file.
    const plan = withPictureFiles(input.plan, input.figureFiles)
    for (const slide of plan.scenes.slides) for (const picture of [slide.illustration, slide.figure, (slide.layoutData as { picture?: { src: string } } | undefined)?.picture]) {
      if (picture) found.add(picture.src)
    }
    for (const src of found) expect(existsSync(fileURLToPath(src))).toBe(true)
    writeFileSync(input.outputPath, 'PORTRAIT')
    return { renderSeconds: 1, videoEncoderPath: 'hardware', audioEncoderPath: 'native' }
  })
  await createVideoFormatJobType({ renderer: { render }, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts }).stages[0].run(context({ artifactId: artifact.id, format: '9:16' }))
  // One Illustration (copied into the Artifact) and one Source figure (in the Library); both are file URLs.
  const resolved = [...found].sort()
  expect(resolved).toHaveLength(2)
  expect(resolved.every(src => src.startsWith('file:'))).toBe(true)
  expect(resolved.map(src => fileURLToPath(src))).toEqual([join(directory, 'Artifacts', artifact.id, 'illustrations', illustrationName), join(directory, 'Library', 'source', 'figure.png')].sort((a, b) => pathToFileURL(a).href.localeCompare(pathToFileURL(b).href)))
})

test('refuses an existing format, an unknown Artifact, another Notebook\'s video and a bad format, rendering nothing', async () => {
  const { databasePath, artifacts, artifact, otherNotebook, context, changes } = setup()
  const renderer = fakeRenderer()
  const stage = createVideoFormatJobType({ renderer, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts }).stages[0]
  await expect(stage.run(context({ artifactId: artifact.id, format: '16:9' }))).rejects.toThrow('already has')
  await expect(stage.run(context({ artifactId: 'unknown', format: '9:16' }))).rejects.toThrow('Artifact not found')
  await expect(stage.run(context({ artifactId: artifact.id, format: '9:16' }, otherNotebook.id))).rejects.toThrow('not in this Notebook')
  await expect(stage.run(context({ artifactId: artifact.id, format: '4:3' as never }))).rejects.toThrow('Unknown video format')
  expect(renderer.render).not.toHaveBeenCalled()
  expect(changes).toEqual([])
})

test('refuses something that is not a video', async () => {
  const { artifacts, notebook, context } = setup()
  const slides = artifacts.saveSlides({ jobId: 'slides-job', notebookId: notebook.id, settings: { sourceIds: ['source'] } as never,
    deck: { id: 'deck', title: 'Deck', theme: { tokens: {} }, style: {}, slides: [] }, report: { units: [], cuts: [], passedAfterRepair: [] } as never })
  const renderer = fakeRenderer()
  await expect(createVideoFormatJobType({ renderer, figureFiles: () => ({}), artifacts }).stages[0].run(context({ artifactId: slides.id, format: '9:16' }))).rejects.toThrow('not a video')
  expect(renderer.render).not.toHaveBeenCalled()
})

test('says so when the saved video no longer has its narration', async () => {
  const { artifacts, artifact, context } = setup()
  const folder = join(artifacts.getVideo(artifact.id).formats.landscape!, '..')
  rmSync(join(folder, 'narration'), { recursive: true })
  const renderer = fakeRenderer()
  await expect(createVideoFormatJobType({ renderer, figureFiles: () => ({}), artifacts }).stages[0].run(context({ artifactId: artifact.id, format: '9:16' }))).rejects.toThrow('narration')
  expect(renderer.render).not.toHaveBeenCalled()
})

test('a paused render adds nothing and starts the format again from its first frame', async () => {
  const { databasePath, artifacts, artifact, progress, work, context } = setup()
  let interrupted = true
  const renderer = fakeRenderer(frame => { if (interrupted && frame === 20) throw new DOMException('Paused', 'AbortError') })
  const stage = createVideoFormatJobType({ renderer, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts }).stages[0]
  const input = { artifactId: artifact.id, format: '9:16' } as const

  await expect(stage.run(context(input))).rejects.toMatchObject({ name: 'AbortError' })
  expect(artifacts.getVideo(artifact.id).formats.portrait).toBeUndefined()
  expect(existsSync(join(work, 'render.json'))).toBe(false)

  interrupted = false
  progress.length = 0
  await stage.run(context(input))
  expect(renderer.render).toHaveBeenCalledTimes(2)
  expect(progress[0]).toMatch(/^Frame 1 of /)
  expect(artifacts.getVideo(artifact.id).formats.portrait).toBeDefined()
  expect(readdirSync(work).sort()).toEqual(['narration-mix.wav', 'render.json', 'video-portrait.mp4'])
})

test('a finished render whose adding was interrupted is added without rendering again', async () => {
  const { databasePath, artifacts, artifact, context } = setup()
  const renderer = fakeRenderer()
  const add = vi.spyOn(artifacts, 'addVideoFormat').mockImplementationOnce(() => { throw new Error('disk full') })
  const stage = createVideoFormatJobType({ renderer, figureFiles: deck => resolveStillsFigureFiles(databasePath, deck), artifacts }).stages[0]
  const input = { artifactId: artifact.id, format: '9:16' } as const
  await expect(stage.run(context(input))).rejects.toThrow('disk full')
  await stage.run(context(input))
  expect(renderer.render).toHaveBeenCalledOnce()
  expect(add).toHaveBeenCalledTimes(2)
  expect(artifacts.getVideo(artifact.id).formats.portrait).toBeDefined()
})
