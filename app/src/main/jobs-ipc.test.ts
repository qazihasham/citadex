import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { jobsChannels, type Job, type QueueState } from '../shared/jobs'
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
  const listeners = new Map<string, (...args: unknown[]) => void>()
  let fail = true
  const jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(),
    onStateChange: job => listeners.get(jobsChannels.stateChanged)?.({}, job),
    onQueueChange: state => listeners.get(jobsChannels.queueChanged)?.({}, state),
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
        on: (channel: string, handler: (...args: unknown[]) => void) => listeners.set(channel, handler),
        removeListener: (channel: string) => listeners.delete(channel),
      },
    }))
    await import('../preload/index')
    expect(Boolean(bridge.jobs.startDemo)).toBe(dev)
    expect(typeof bridge.jobs.startSlidesVideo).toBe('function')
    expect(typeof bridge.jobs.startDeckVideo).toBe('function')
    expect(typeof bridge.jobs.startVideoFormat).toBe('function')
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
    const queueChanges: QueueState[] = []
    const unsubscribeQueue = bridge.jobs.onQueueChange(state => queueChanges.push(state))
    await bridge.jobs.pauseQueue()
    expect(await bridge.jobs.queueState()).toEqual({ paused: true })
    const first = startDemo(notebook.id)
    const second = startDemo(notebook.id)
    await bridge.jobs.pause(first.id)
    await bridge.jobs.move(second.id, 0)
    expect((await bridge.jobs.listAll()).map(job => job.id)).toEqual([job.id, second.id, first.id])
    await bridge.jobs.runNext(first.id)
    await bridge.jobs.remove(first.id)
    expect(changes.some(job => job.id === first.id && job.removed)).toBe(true)
    await bridge.jobs.undoRemove(first.id)
    await bridge.jobs.resume(first.id)
    await bridge.jobs.resumeQueue()
    await jobs.idle()
    expect(await bridge.jobs.listAll()).toMatchObject([
      { id: job.id, notebookName: 'Research', type: 'demo', state: 'done', stages: [{ startedAt: expect.any(String), finishedAt: expect.any(String) }] },
      { id: first.id, state: 'done' }, { id: second.id, state: 'done' },
    ])
    expect(queueChanges).toContainEqual({ paused: true })
    expect(queueChanges.at(-1)).toEqual({ paused: false })
    for (const method of ['pause', 'resume', 'remove', 'undoRemove', 'runNext'] as const) {
      for (const bad of [undefined, null, 2, '', '  ', {}, []]) expect(() => handlers.get(jobsChannels[method])!({}, bad)).toThrow(TypeError)
      expect(() => handlers.get(jobsChannels[method])!({}, first.id, 'extra')).toThrow(TypeError)
    }
    for (const method of ['listAll', 'queueState', 'pauseQueue', 'resumeQueue'] as const) {
      expect(() => handlers.get(jobsChannels[method])!({}, 'extra')).toThrow(TypeError)
    }
    for (const bad of [-1, 0.5, NaN, Infinity, '1', undefined]) expect(() => handlers.get(jobsChannels.move)!({}, first.id, bad)).toThrow(TypeError)
    expect(() => handlers.get(jobsChannels.move)!({}, '', 0)).toThrow(TypeError)
    expect(() => handlers.get(jobsChannels.move)!({}, first.id, 0, 'extra')).toThrow(TypeError)
    unsubscribeQueue()
    expect(listeners.has(jobsChannels.queueChanged)).toBe(false)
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
