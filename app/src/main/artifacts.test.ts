import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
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
