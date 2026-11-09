import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { deepDiveJobType } from './deep-dive-job'
import { createJobs } from './jobs'
import { registerJobsHandlers } from './ipc'
import { createWorkspace } from './workspace'
import { jobsChannels } from '../shared/jobs'

test('starts a Deep Dive job with valid Notebook Sources and fails at the placeholder stage', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-deep-dive-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const sourceId = 'source-in-notebook'
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', ?)", sourceId, 'hash', 'source.pdf', 'source.pdf', 'Source', new Date().toISOString())
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, sourceId)
  const jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(), types: [deepDiveJobType] })
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, jobs, undefined,
    (notebookId, id) => Boolean(database.get('SELECT 1 FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, id)))
  const start = handlers.get(jobsChannels.startDeepDive)!

  try {
    const input = { minutes: 10, sourceIds: [sourceId] }
    const queued = start({}, notebook.id, input) as Awaited<ReturnType<typeof jobs.enqueue>>
    expect(queued).toMatchObject({ type: 'deep-dive', title: 'Deep Dive · 10 min', input, state: 'queued' })
    await jobs.idle()
    expect(handlers.get(jobsChannels.list)!({}, notebook.id)).toMatchObject([{
      id: queued.id, state: 'failed', error: 'Deep Dive script writing is not built yet.',
      stages: [{ name: 'script', step: 'Writing the script', state: 'failed', error: 'Deep Dive script writing is not built yet.' }],
    }])

    for (const [badNotebookId, badInput] of [
      [null, input], [2, input], ['', input],
      [notebook.id, null], [notebook.id, { minutes: 3, sourceIds: [sourceId] }],
      [notebook.id, { minutes: 10, sourceIds: [] }], [notebook.id, { minutes: 10, sourceIds: [''] }],
      [notebook.id, { minutes: 10, sourceIds: [3] }], [notebook.id, { minutes: 10, sourceIds: ['foreign-source'] }],
    ] as const) expect(() => start({}, badNotebookId, badInput)).toThrow(TypeError)
    expect(() => start({}, notebook.id, input, 'extra')).toThrow(TypeError)
  } finally {
    await jobs.stop()
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
