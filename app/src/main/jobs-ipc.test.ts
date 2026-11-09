import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { jobsChannels, type Job } from '../shared/jobs'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { EngineScheduler } from './engine-scheduler'
import { createJobs } from './jobs'
import { registerJobsHandlers } from './ipc'

test.each([false, true])('jobs bridge validates ids, lists, cancels, retries and forwards changes (dev=%s)', async dev => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-jobs-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  const notebook = createWorkspace(database).create('Research')
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const listeners = new Map<string, (event: unknown, job: Job) => void>()
  let fail = true
  const jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(),
    onStateChange: job => listeners.get(jobsChannels.stateChanged)?.({}, job),
    types: [{ type: 'demo', stages: [{ name: 'write', step: 'Writing the script', run: async () => {
      if (fail) throw new Error('Engine closed')
      return { json: {} }
    } }] }],
  })
  try {
    const startDemo = (notebookId: string) => jobs.enqueue({ notebookId, type: 'demo', title: 'Demo', input: {} })
    registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, jobs, dev ? startDemo : undefined)
    vi.stubEnv('DEV', dev)
    vi.resetModules()
    let bridge!: Citadex
    vi.doMock('electron', () => ({
      contextBridge: { exposeInMainWorld: (_name: string, value: Citadex) => { bridge = value } },
      ipcRenderer: {
        invoke: async (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args),
        on: (channel: string, handler: (event: unknown, job: Job) => void) => listeners.set(channel, handler),
        removeListener: (channel: string) => listeners.delete(channel),
      },
    }))
    await import('../preload/index')
    expect(Boolean(bridge.jobs.startDemo)).toBe(dev)
    expect(handlers.has(jobsChannels.startDemo)).toBe(dev)
    const changes: Job[] = []
    const unsubscribe = bridge.jobs.onStateChange(job => changes.push(job))
    const job = dev ? await bridge.jobs.startDemo!(notebook.id) : startDemo(notebook.id)
    await jobs.idle()
    expect(await bridge.jobs.list(notebook.id)).toMatchObject([{ id: job.id, state: 'failed', currentStage: 'write', stageIndex: 1, stageCount: 1 }])
    fail = false
    await bridge.jobs.retry(job.id)
    await jobs.idle()
    expect(changes.some(job => job.state === 'done')).toBe(true)
    const cancelled = startDemo(notebook.id)
    await bridge.jobs.cancel(cancelled.id)
    await jobs.idle()
    expect(await bridge.jobs.list(notebook.id)).toHaveLength(1)
    expect(changes.some(job => job.state === 'cancelled')).toBe(true)
    for (const channel of [jobsChannels.list, jobsChannels.cancel, jobsChannels.retry, ...(dev ? [jobsChannels.startDemo] : [])]) {
      for (const bad of [undefined, null, 2, '', '  ', {}, []]) expect(() => handlers.get(channel)!({}, bad)).toThrow(TypeError)
      expect(() => handlers.get(channel)!({}, notebook.id, 'extra')).toThrow(TypeError)
    }
    unsubscribe()
    expect(listeners.has(jobsChannels.stateChanged)).toBe(false)
  } finally {
    await jobs.stop()
    database.close()
    rmSync(directory, { recursive: true, force: true })
    vi.unstubAllEnvs()
    vi.doUnmock('electron')
  }
})
