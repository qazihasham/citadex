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
  const timings = [{ slideIndex: 0, sentenceId: 'narration-welcome', file: 'line.wav', startSeconds: 0, endSeconds: 4 }]

  const artifact = artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings, formats: { landscape }, durationSeconds: 304 })

  expect(artifact).toMatchObject({ notebookId: notebook.id, kind: 'video', title: 'Clockwork orchard', durationSeconds: 304, sourceIds: ['source'] })
  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readdirSync(folder).sort()).toEqual(['formats.json', 'report.json', 'script.json', 'timings.json', 'video-landscape.mp4'])
  expect(readFileSync(join(folder, 'video-landscape.mp4'), 'utf8')).toBe('LANDSCAPE')
  const saved = artifacts.getVideo(artifact.id)
  expect(saved).toMatchObject({ ...artifact, timings, report: videoScript().report, formats: { landscape: join(folder, 'video-landscape.mp4') } })
  expect(saved.formats.portrait).toBeUndefined()
  expect(saved.script.narration[0].sentences[0].cues).toEqual([{ type: 'laser', spanId: 'a' }])
  expect(saved.script.deck.title).toBe('Clockwork orchard')
  expect(artifacts.listArtifacts(notebook.id)).toEqual([artifact])
  expect(workspace.recentNotebooks()[0]).toMatchObject({ id: notebook.id, lastActivity: '2026-11-05T00:00:00.000Z' })
  expect(changes).toEqual([notebook.id])

  // Saved once per Job, and a Job that rendered both formats keeps both.
  expect(artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings, formats: { landscape, portrait }, durationSeconds: 304 })).toEqual(artifact)
  const both = artifacts.saveVideo({ jobId: 'second-job', notebookId: notebook.id, script: videoScript(), timings, formats: { landscape, portrait }, durationSeconds: 304 })
  expect(Object.keys(artifacts.getVideo(both.id).formats).sort()).toEqual(['landscape', 'portrait'])
})

test('Saving a video with no MP4, or reading something that is not a video, fails and leaves nothing behind', () => {
  const { directory, notebook, artifacts } = setup()
  expect(() => artifacts.saveVideo({ jobId: 'empty', notebookId: notebook.id, script: videoScript(), timings: [], formats: {}, durationSeconds: 1 })).toThrow('at least one format')
  expect(() => artifacts.saveVideo({ jobId: 'missing', notebookId: notebook.id, script: videoScript(), timings: [], formats: { landscape: join(directory, 'nope.mp4') }, durationSeconds: 1 })).toThrow()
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

  const artifact = artifacts.saveVideo({ jobId: 'slides-video-job', notebookId: notebook.id, script: slidesVideoScript(images), timings: [], formats: { landscape }, durationSeconds: 60 })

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
  expect(() => artifacts.saveVideo({ jobId: 'gone', notebookId: notebook.id, script: slidesVideoScript([join(directory, 'gone.png')]), timings: [], formats: { landscape }, durationSeconds: 1 })).toThrow()
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
  expect(existsSync(join(directory, 'Artifacts')) ? readdirSync(join(directory, 'Artifacts')) : []).toEqual([])
})

test('A saved video gives the media path of each saved format, and nothing for an unsaved format', () => {
  const { directory, notebook, artifacts } = setup()
  const landscape = join(directory, 'job-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  const artifact = artifacts.saveVideo({ jobId: 'video-job', notebookId: notebook.id, script: videoScript(), timings: [], formats: { landscape }, durationSeconds: 4 })
  expect(artifacts.videoMediaPath(artifact.id, 'landscape')).toBe(join(directory, 'Artifacts', artifact.id, 'video-landscape.mp4'))
  expect(artifacts.videoMediaPath(artifact.id, 'portrait')).toBeNull()
  expect(() => artifacts.videoMediaPath('unknown', 'landscape')).toThrow('Artifact not found')
})
