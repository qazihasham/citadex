import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { createArtifacts } from './artifacts'
import { openDatabase } from './database'
import { createDeepDiveJobType } from './deep-dive-job'
import { EngineScheduler } from './engine-scheduler'
import { writeMonoPcmWav } from './higgs'
import { createJobs, type StageContext } from './jobs'
import { createWorkspace } from './workspace'
import type { VideoScript } from '../shared/video'
import { jobStageDirectoryName } from './job-stage-paths'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-artifacts-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'storage.root', directory)
  let date = new Date('2026-11-01T00:00:00Z')
  const now = () => date
  const workspace = createWorkspace(database, undefined, now)
  const notebook = workspace.create('Research')
  date = new Date('2026-11-02T00:00:00Z')
  const otherNotebook = workspace.create('Other')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source', 'hash', 'study.pdf', 'study.pdf', 'pdf', 'A study', 'ready', 'now')")
  const changes: string[] = []
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace, now, onChanged: id => changes.push(id) })
  const input = { minutes: 5 as const, sourceIds: ['source'], lineUp: { hosts: [
    { slot: 1 as const, voiceId: 'ada', voiceName: 'Ada', roleId: 'lead', roleName: 'Lead', roleInstructions: 'Explain clearly.' },
    { slot: 2 as const, voiceId: 'sam', voiceName: 'Sam', roleId: 'skeptic', roleName: 'Skeptic', roleInstructions: 'Ask careful questions.' },
  ] } }
  const lines = [{ slot: 1, voiceName: 'Ada', start: 0, end: 1, units: [{ id: 'u1', kind: 'connective', text: 'Welcome.', citations: [] }] }]
  const report = { units: [], cuts: ['cut-unit'], passedAfterRepair: [] }
  const audio = writeMonoPcmWav({ sampleRate: 10, samples: new Int16Array(10).fill(42) })
  const scheduler = new EngineScheduler()
  const engine = { id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    chat: async (): Promise<never> => { throw new Error('No model needed for saving') }, countChatTokens: async () => 0 }
  const type = createDeepDiveJobType({ database, scheduler, engine, artifacts, retrieve: async () => [], voicesDirectory: directory,
    audioEngine: { ...engine, run: async (): Promise<never> => { throw new Error('No audio engine needed for saving') } } })
  const types = [{ ...type, stages: type.stages.map((stage, index) => index < 4
    ? { ...stage, run: async () => ({ json: { report } }) }
    : index === 4 ? { ...stage, run: async (ctx: StageContext) => {
      writeFileSync(`${ctx.workDirectory}.transcript.json`, JSON.stringify({ lines }))
      return { data: audio, extension: 'wav' }
    } } : stage) }]
  function start() {
    const jobs = createJobs(database, { storageRoot: directory, scheduler, types })
    cleanups.push(() => jobs.stop())
    return jobs
  }
  return { directory, database, workspace, notebook, otherNotebook, artifacts, input, lines, report, audio, changes, start,
    setDate: (value: string) => { date = new Date(value) } }
}

test('Saving the podcast keeps its files and Line-up, records activity, and resumes exactly once', async () => {
  const { directory, database, workspace, notebook, artifacts, input, lines, report, audio, changes, start, setDate } = setup()
  setDate('2026-11-03T00:00:00Z')
  let jobs = start()
  const job = jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'done', currentStage: 'save', step: 'Saving the podcast' })
  const [artifact] = artifacts.listArtifacts(notebook.id)
  expect(artifact).toMatchObject({ notebookId: notebook.id, title: 'Deep Dive · A study', kind: 'podcast', durationSeconds: 1, sourceIds: ['source'] })
  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readdirSync(folder).sort()).toEqual(['audio.wav', 'report.json', 'transcript.json'])
  expect(readFileSync(join(folder, 'audio.wav'))).toEqual(Buffer.from(audio))
  expect(artifacts.getPodcast(artifact.id)).toMatchObject({ ...artifact, lineUp: input.lineUp, lines, report,
    audioUrl: `citadex-media://artifacts/${artifact.id}/audio.wav` })
  expect(workspace.recentNotebooks()[0]).toMatchObject({ id: notebook.id, lastActivity: '2026-11-03T00:00:00.000Z' })
  expect(changes).toEqual([notebook.id])
  const completed = jobs.list(notebook.id)[0]
  expect(existsSync(completed.stages[4].outputPath!)).toBe(true)
  await jobs.stop()
  // Simulate losing the save-stage output after the Artifact was published.
  rmSync(completed.stages[5].outputPath!)
  database.run("UPDATE jobs SET state = 'queued' WHERE id = ?", job.id)
  setDate('2026-11-04T00:00:00Z')
  jobs = start()
  await jobs.idle()
  expect(jobs.list(notebook.id)[0].state).toBe('done')
  expect(artifacts.listArtifacts(notebook.id)).toEqual([artifact])
  expect(workspace.recentNotebooks()[0].lastActivity).toBe('2026-11-03T00:00:00.000Z')
  expect(changes).toEqual([notebook.id])
})

test('lists newest first in one Notebook, renames, and moves a podcast to Trash', async () => {
  const { notebook, otherNotebook, artifacts, input, changes, start, setDate } = setup()
  const jobs = start()
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const [first] = artifacts.listArtifacts(notebook.id)
  setDate('2026-11-05T00:00:00Z')
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Podcast', input: { ...input, sourceIds: ['source', 'another-source'] } })
  await jobs.idle()
  const [second] = artifacts.listArtifacts(notebook.id)
  expect(artifacts.listArtifacts(notebook.id).map(item => item.title)).toEqual(['Deep Dive · 2 Sources', 'Deep Dive · A study'])
  expect(artifacts.listArtifacts(otherNotebook.id)).toEqual([])
  expect(() => artifacts.renameArtifact(second.id, '  ')).toThrow('Enter an Artifact title')
  artifacts.renameArtifact(second.id, '  Methods discussion  ')
  expect(artifacts.getPodcast(second.id).title).toBe('Methods discussion')
  artifacts.trashArtifact(second.id)
  expect(artifacts.listArtifacts(notebook.id)).toEqual([first])
  expect(() => artifacts.getPodcast(second.id)).toThrow('Artifact not found')
  expect(() => artifacts.renameArtifact(second.id, 'Gone')).toThrow('Artifact not found')
  expect(() => artifacts.trashArtifact('missing')).toThrow('Artifact not found')
  expect(changes).toEqual([notebook.id, notebook.id, notebook.id, notebook.id])
})

test('Trash lists a podcast with its Notebook, restores both, and deletes its folder forever', async () => {
  const { directory, workspace, notebook, artifacts, input, start } = setup()
  const jobs = start()
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const [artifact] = artifacts.listArtifacts(notebook.id)
  artifacts.trashArtifact(artifact.id)
  expect(workspace.trash()).toMatchObject([{ id: artifact.id, kind: 'Podcast', parentNotebookId: notebook.id,
    deletedAt: '2026-11-02T00:00:00.000Z', expiresAt: '2026-12-02T00:00:00.000Z' }])
  workspace.deleteNotebook(notebook.id)
  expect(workspace.restoreTrashItem(artifact.id)).toMatchObject({ id: notebook.id })
  expect(workspace.list().some(item => item.id === notebook.id)).toBe(true)
  expect(artifacts.getPodcast(artifact.id).title).toBe('Deep Dive · A study')
  artifacts.trashArtifact(artifact.id)
  workspace.deleteForever(artifact.id)
  expect(workspace.trash()).toEqual([])
  expect(() => artifacts.getPodcast(artifact.id)).toThrow('Artifact not found')
  expect(existsSync(join(directory, 'Artifacts', artifact.id))).toBe(false)
})

test('purges podcasts after 30 days and keeps newer Trash folders', async () => {
  const { directory, workspace, notebook, artifacts, input, start, setDate } = setup()
  const jobs = start()
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Old', input })
  await jobs.idle()
  const [old] = artifacts.listArtifacts(notebook.id)
  artifacts.trashArtifact(old.id)
  setDate('2026-12-01T00:00:00Z')
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'New', input })
  await jobs.idle()
  const [recent] = artifacts.listArtifacts(notebook.id)
  artifacts.trashArtifact(recent.id)
  setDate('2026-12-02T00:00:00Z')
  expect(workspace.purgeExpired()).toBe(1)
  expect(workspace.trash().map(item => item.id)).toEqual([recent.id])
  expect(existsSync(join(directory, 'Artifacts', old.id))).toBe(false)
  expect(existsSync(join(directory, 'Artifacts', recent.id))).toBe(true)
})

test.each(['deleteNotebookForever', 'purgeNotebook', 'emptyNotebookTrash', 'emptyPodcastTrash'] as const)('%s removes all affected Artifact folders', async action => {
  const { directory, workspace, notebook, artifacts, input, start, setDate } = setup()
  const jobs = start()
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const [artifact] = artifacts.listArtifacts(notebook.id)
  if (action === 'emptyPodcastTrash') artifacts.trashArtifact(artifact.id)
  else workspace.deleteNotebook(notebook.id)
  if (action === 'deleteNotebookForever') workspace.deleteForever(notebook.id)
  else if (action === 'purgeNotebook') {
    setDate('2026-12-02T00:00:00Z')
    workspace.purgeExpired()
  } else workspace.emptyTrash()
  expect(existsSync(join(directory, 'Artifacts', artifact.id))).toBe(false)
  expect(() => artifacts.getPodcast(artifact.id)).toThrow('Artifact not found')
  expect(workspace.trash()).toEqual([])
})

function videoScript(): VideoScript {
  return { deck: { id: 'deck', title: 'Clockwork orchard', theme: { id: 'paper', tokens: {} }, style: {}, slides: [] },
    settings: { sourceIds: ['source'], showCitations: true } as unknown as VideoScript['settings'],
    narration: [{ slideIndex: 0, sentences: [{ id: 'narration-welcome', kind: 'connective', text: 'Welcome.', citations: [], cues: [{ type: 'laser', spanId: 'a' }], revealSpanIds: [] }] }],
    chapters: [{ slideIndex: 0, title: 'Clockwork orchard', sentenceIds: ['narration-welcome'] }], wordCount: 1, estimatedMinutes: 0.01,
    report: { units: [], cuts: ['cut-unit'], passedAfterRepair: [] } as unknown as VideoScript['report'] }
}

test('Saving the video keeps the script, timings, cues, report and a formats map, copying each MP4 into the Artifact', () => {
  const { directory, workspace, notebook, artifacts, changes, setDate } = setup()
  setDate('2026-11-05T00:00:00Z')
  const landscape = join(directory, 'job-landscape.mp4')
  const portrait = join(directory, 'job-portrait.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  writeFileSync(portrait, 'PORTRAIT')
  const audioDirectory = join(directory, 'Jobs', 'video-job', '06-narration-audio')
  mkdirSync(audioDirectory, { recursive: true })
  writeFileSync(join(audioDirectory, 'line.wav'), 'LINE')
  const timings = [{ slideIndex: 0, sentenceId: 'narration-welcome', file: 'line.wav', startSeconds: 0, endSeconds: 4 }]

  const artifact = artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings, audioDirectory, formats: { landscape }, durationSeconds: 304 })

  expect(artifact).toMatchObject({ notebookId: notebook.id, kind: 'video', title: 'Clockwork orchard', durationSeconds: 304, sourceIds: ['source'] })
  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readdirSync(folder).sort()).toEqual(['formats.json', 'narration', 'report.json', 'script.json', 'timings.json', 'video-landscape.mp4'])
  expect(readFileSync(join(folder, 'video-landscape.mp4'), 'utf8')).toBe('LANDSCAPE')
  const saved = artifacts.getVideo(artifact.id)
  expect(saved).toMatchObject({ ...artifact, report: videoScript().report, formats: { landscape: join(folder, 'video-landscape.mp4') } })
  // The narration lines are kept in the Artifact (saved by relative path, read back as absolute paths) so a later format can be rendered.
  expect(readdirSync(join(folder, 'narration'))).toEqual(['line.wav'])
  expect(JSON.parse(readFileSync(join(folder, 'timings.json'), 'utf8'))).toEqual([{ ...timings[0], file: 'narration/line.wav' }])
  expect(saved.timings).toEqual([{ ...timings[0], file: join(folder, 'narration', 'line.wav') }])
  expect(saved.formats.portrait).toBeUndefined()
  expect(saved.script.narration[0].sentences[0].cues).toEqual([{ type: 'laser', spanId: 'a' }])
  expect(saved.script.deck.title).toBe('Clockwork orchard')
  expect(artifacts.listArtifacts(notebook.id)).toEqual([artifact])
  expect(workspace.recentNotebooks()[0]).toMatchObject({ id: notebook.id, lastActivity: '2026-11-05T00:00:00.000Z' })
  expect(changes).toEqual([notebook.id])

  // Saved once per Job, and a Job that rendered both formats keeps both.
  expect(artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings, audioDirectory, formats: { landscape, portrait }, durationSeconds: 304 })).toEqual(artifact)
  const both = artifacts.saveVideo({ jobId: 'second-job', notebookId: notebook.id, script: videoScript(), timings, audioDirectory, formats: { landscape, portrait }, durationSeconds: 304 })
  expect(Object.keys(artifacts.getVideo(both.id).formats).sort()).toEqual(['landscape', 'portrait'])

  // The narration is read from the Artifact once the Job folder is gone.
  rmSync(join(directory, 'Jobs'), { recursive: true, force: true })
  expect(readFileSync(artifacts.getVideo(artifact.id).timings[0].file, 'utf8')).toBe('LINE')
})

type PictureSlide = { picture?: { src: string }; pictures?: Array<{ picture: { src: string } }> }
function pictureScript(urls: string[]): VideoScript {
  const base = videoScript()
  const picture = (src: string) => ({ kind: 'illustration' as const, src, alt: 'A paper boat' })
  return { ...base, deck: { ...base.deck, slides: [
    { layout: 'Full picture' as const, title: 'One', bullets: [], citations: [], notes: '', picture: picture(urls[0]) },
    { layout: 'Picture grid' as const, title: 'Grid', bullets: [], citations: [], notes: '', pictures: urls.slice(1).map(src => ({ picture: picture(src), label: 'Boat' })) },
    { layout: 'Text and picture' as const, title: 'Figure', bullets: [], citations: [], notes: '', picture: { kind: 'source-figure' as const, src: 'citadex-media://figures/figure-1', alt: 'Study figure', credit: 'Figure 1' } },
  ] } }
}

test('Saving a video copies its Illustrations into the Artifact, keeps Source figures by URL, and reading it back resolves them without the Job folder', () => {
  const { directory, notebook, artifacts } = setup()
  const jobId = '5c60b26c-40a8-4c9f-b83f-6cd17ffd7693'
  const stage = join(directory, 'Jobs', jobId, jobStageDirectoryName(4, 'illustrations'))
  mkdirSync(stage, { recursive: true })
  const names = ['illustration-0123456789abcdef.png', 'illustration-fedcba9876543210.png']
  names.forEach((name, index) => writeFileSync(join(stage, name), `PNG ${index}`))
  const urls = [names[0], names[1], names[0]].map(name => `citadex-media://illustrations/${jobId}/${name}`)
  const mp4 = join(directory, 'job-landscape.mp4')
  writeFileSync(mp4, 'LANDSCAPE')

  const artifact = artifacts.saveVideo({ jobId, notebookId: notebook.id, script: pictureScript(urls), timings: [], audioDirectory: directory, formats: { landscape: mp4 }, durationSeconds: 4 })

  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readdirSync(join(folder, 'illustrations')).sort()).toEqual(names)
  const stored = JSON.parse(readFileSync(join(folder, 'script.json'), 'utf8')) as VideoScript
  const [full, grid, figure] = stored.deck.slides as unknown as PictureSlide[]
  expect(full.picture!.src).toBe(`illustrations/${names[0]}`)
  expect(grid.pictures!.map(item => item.picture.src)).toEqual([`illustrations/${names[1]}`, `illustrations/${names[0]}`])
  expect(figure.picture!.src).toBe('citadex-media://figures/figure-1')
  rmSync(join(directory, 'Jobs'), { recursive: true, force: true })
  const saved = artifacts.getVideo(artifact.id).script.deck.slides as unknown as PictureSlide[]
  expect(saved[0].picture!.src).toBe(join(folder, 'illustrations', names[0]))
  expect(saved[1].pictures!.map(item => item.picture.src)).toEqual([join(folder, 'illustrations', names[1]), join(folder, 'illustrations', names[0])])
  expect(saved[2].picture!.src).toBe('citadex-media://figures/figure-1')
  for (const src of [saved[0].picture!.src, ...saved[1].pictures!.map(item => item.picture.src)]) expect(existsSync(src)).toBe(true)
})

test('Saving a video with an Illustration that cannot be found fails and leaves nothing behind', () => {
  const { directory, notebook, artifacts } = setup()
  const mp4 = join(directory, 'job-landscape.mp4')
  writeFileSync(mp4, 'LANDSCAPE')
  const url = 'citadex-media://illustrations/5c60b26c-40a8-4c9f-b83f-6cd17ffd7693/illustration-0123456789abcdef.png'
  expect(() => artifacts.saveVideo({ jobId: 'lost', notebookId: notebook.id, script: pictureScript([url, url, url]), timings: [], audioDirectory: directory, formats: { landscape: mp4 }, durationSeconds: 1 })).toThrow('Cannot resolve Illustration')
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
  expect(existsSync(join(directory, 'Artifacts')) ? readdirSync(join(directory, 'Artifacts')) : []).toEqual([])
})

test('A saved video can gain its other format: the MP4 is copied in, the formats map is updated and the Notebook is told', () => {
  const { directory, notebook, otherNotebook, artifacts, changes } = setup()
  const landscape = join(directory, 'job-landscape.mp4')
  const portrait = join(directory, 'job-portrait.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  writeFileSync(portrait, 'PORTRAIT')
  const artifact = artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings: [], audioDirectory: directory, formats: { landscape }, durationSeconds: 4 })
  changes.length = 0
  expect(artifacts.videoFormats(notebook.id, artifact.id)).toEqual({ landscape: true, portrait: false })
  expect(artifacts.videoFormats(otherNotebook.id, artifact.id)).toBeNull()
  expect(artifacts.videoFormats(notebook.id, 'unknown')).toBeNull()

  artifacts.addVideoFormat(artifact.id, 'portrait', portrait)

  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readFileSync(join(folder, 'video-portrait.mp4'), 'utf8')).toBe('PORTRAIT')
  expect(JSON.parse(readFileSync(join(folder, 'formats.json'), 'utf8'))).toEqual({ landscape: 'video-landscape.mp4', portrait: 'video-portrait.mp4' })
  expect(artifacts.getVideo(artifact.id).formats).toEqual({ landscape: join(folder, 'video-landscape.mp4'), portrait: join(folder, 'video-portrait.mp4') })
  expect(artifacts.videoMediaPath(artifact.id, 'portrait')).toBe(join(folder, 'video-portrait.mp4'))
  expect(artifacts.videoFormats(notebook.id, artifact.id)).toEqual({ landscape: true, portrait: true })
  expect(changes).toEqual([notebook.id])
  // The other files are untouched.
  expect(readFileSync(join(folder, 'video-landscape.mp4'), 'utf8')).toBe('LANDSCAPE')
})

test('Adding a video format refuses an existing format, a missing MP4 and an unknown Artifact, and changes nothing', () => {
  const { directory, notebook, artifacts, changes } = setup()
  const landscape = join(directory, 'job-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  const artifact = artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings: [], audioDirectory: directory, formats: { landscape }, durationSeconds: 4 })
  changes.length = 0
  expect(() => artifacts.addVideoFormat(artifact.id, 'landscape', landscape)).toThrow('already has')
  expect(() => artifacts.addVideoFormat(artifact.id, 'portrait', join(directory, 'nope.mp4'))).toThrow()
  expect(() => artifacts.addVideoFormat('unknown', 'portrait', landscape)).toThrow('Artifact not found')
  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readdirSync(folder).sort()).toEqual(['formats.json', 'report.json', 'script.json', 'timings.json', 'video-landscape.mp4'])
  expect(artifacts.getVideo(artifact.id).formats.portrait).toBeUndefined()
  expect(changes).toEqual([])
})

test('Adding a video format to a podcast is refused', async () => {
  const { directory, notebook, artifacts, input, start } = setup()
  const jobs = start()
  jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const [podcast] = artifacts.listArtifacts(notebook.id)
  const mp4 = join(directory, 'x.mp4')
  writeFileSync(mp4, 'X')
  expect(() => artifacts.addVideoFormat(podcast.id, 'portrait', mp4)).toThrow('not a video')
  expect(artifacts.videoFormats(notebook.id, podcast.id)).toBeNull()
})

test('Saving a video with no MP4, or reading something that is not a video, fails and leaves nothing behind', () => {
  const { directory, notebook, artifacts } = setup()
  expect(() => artifacts.saveVideo({ jobId: 'empty', notebookId: notebook.id, script: videoScript(), timings: [], audioDirectory: directory, formats: {}, durationSeconds: 1 })).toThrow('at least one format')
  expect(() => artifacts.saveVideo({ jobId: 'missing', notebookId: notebook.id, script: videoScript(), timings: [], audioDirectory: directory, formats: { landscape: join(directory, 'nope.mp4') }, durationSeconds: 1 })).toThrow()
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
  expect(existsSync(join(directory, 'Artifacts')) ? readdirSync(join(directory, 'Artifacts')) : []).toEqual([])
  expect(() => artifacts.getVideo('unknown')).toThrow('Artifact not found')
})

function slidesVideoScript(images: string[]): VideoScript {
  const base = videoScript()
  return { ...base, settings: { deckSourceId: 'deck', sourceIds: ['paper'], showCitations: true } as unknown as VideoScript['settings'],
    deck: { ...base.deck, slides: [...images.map((image, index) => ({ layout: 'SourcePage' as const, title: `Page ${index + 1}`, bullets: [], citations: [], notes: '',
      pageNumber: index + 1, image, width: 1920, height: 1080, spans: [], imageOnly: true })),
    { layout: 'Sources' as const, title: 'Sources', bullets: [], citations: [], notes: '' }] } }
}

test('Saving a Slides to video video copies the page images into the Artifact and points the saved script at the copies', () => {
  const { directory, notebook, artifacts } = setup()
  const jobFolder = join(directory, 'Jobs', 'job', '01-deck')
  mkdirSync(jobFolder, { recursive: true })
  const images = ['page-001.png', 'page-002.png'].map(name => join(jobFolder, name))
  images.forEach((image, index) => writeFileSync(image, `PAGE ${index + 1}`))
  const landscape = join(directory, 'job-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')

  const artifact = artifacts.saveVideo({ jobId: 'slides-video-job', notebookId: notebook.id, script: slidesVideoScript(images), timings: [], audioDirectory: directory, formats: { landscape }, durationSeconds: 60 })

  // The deck Source counts as a Source of the video, ahead of the others.
  expect(artifact.sourceIds).toEqual(['deck', 'paper'])
  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readdirSync(join(folder, 'pages')).sort()).toEqual(['page-001.png', 'page-002.png'])
  expect(readFileSync(join(folder, 'pages', 'page-002.png'), 'utf8')).toBe('PAGE 2')
  const stored = JSON.parse(readFileSync(join(folder, 'script.json'), 'utf8')) as VideoScript
  expect(stored.deck.slides.flatMap(slide => slide.layout === 'SourcePage' ? [slide.image] : [])).toEqual(['pages/page-001.png', 'pages/page-002.png'])
  // Reading it back gives file paths in the Artifact folder, so the Job folder can be cleaned later.
  rmSync(jobFolder, { recursive: true, force: true })
  const saved = artifacts.getVideo(artifact.id)
  const paths = saved.script.deck.slides.flatMap(slide => slide.layout === 'SourcePage' ? [slide.image] : [])
  expect(paths).toEqual([join(folder, 'pages', 'page-001.png'), join(folder, 'pages', 'page-002.png')])
  for (const path of paths) expect(existsSync(path)).toBe(true)
})

test('Saving a Slides to video video with a missing page image fails and leaves nothing behind', () => {
  const { directory, notebook, artifacts } = setup()
  const landscape = join(directory, 'job-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  expect(() => artifacts.saveVideo({ jobId: 'gone', notebookId: notebook.id, script: slidesVideoScript([join(directory, 'gone.png')]), timings: [], audioDirectory: directory, formats: { landscape }, durationSeconds: 1 })).toThrow()
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
  expect(existsSync(join(directory, 'Artifacts')) ? readdirSync(join(directory, 'Artifacts')) : []).toEqual([])
})

test('A saved video gives the media path of each saved format, and nothing for an unsaved format', () => {
  const { directory, notebook, artifacts } = setup()
  const landscape = join(directory, 'job-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  const artifact = artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings: [], audioDirectory: directory, formats: { landscape }, durationSeconds: 4 })
  expect(artifacts.videoMediaPath(artifact.id, 'landscape')).toBe(join(directory, 'Artifacts', artifact.id, 'video-landscape.mp4'))
  expect(artifacts.videoMediaPath(artifact.id, 'portrait')).toBeNull()
  expect(() => artifacts.videoMediaPath('unknown', 'landscape')).toThrow('Artifact not found')
})
