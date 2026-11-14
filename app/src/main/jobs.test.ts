import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createWorkspace } from './workspace'
import { EngineScheduler, type Engine } from './engine-scheduler'
import { createJobs, type JobType } from './jobs'
import { deferred } from './engine-deferred'
import type { Job } from '../shared/jobs'

let directory: string
let database: AppDatabase
let jobs: ReturnType<typeof createJobs>
let notebookId: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-jobs-'))
  database = openDatabase(join(directory, 'citadex.db'))
  notebookId = createWorkspace(database).create('Research').id
})

afterEach(async () => {
  await jobs?.stop()
  vi.useRealTimers()
  database.close()
  rmSync(directory, { recursive: true, force: true })
})

function start(types: JobType[]) {
  return createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(), types })
}

test.each(['pause', 'pauseQueue'] as const)('%s aborts a waiting Job but lets in-flight and queued Chat finish before unloading', async action => {
  const scheduler = new EngineScheduler()
  const entered = deferred<void>()
  const release = deferred<void>()
  let running = false
  let answering = false
  const stoppedDuringChat: boolean[] = []
  const engine: Engine = { id: 'chat', device: 'gpu', isRunning: () => running,
    start: async () => { running = true }, stop: async () => { stoppedDuringChat.push(answering); running = false } }
  const answer = scheduler.run({ engine, label: 'Chat answer', execute: async () => {
    answering = true
    entered.resolve()
    await release.promise
    answering = false
    return running ? 'answer' : 'Chat engine was stopped'
  } })
  await entered.promise
  let jobSignal: AbortSignal | undefined
  const execute = vi.fn(async () => ({ json: {} }))
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: ctx => {
    jobSignal = ctx.signal
    return ctx.runEngine({ engine, execute })
  } }] }] })
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await vi.waitFor(() => expect(jobs.listAll()[0].state).toBe('waiting'))
  const queuedChat = scheduler.run({ engine, label: 'Chat answer', execute: async () => 'queued answer' })
  const pausing = action === 'pause' ? jobs.pause(job.id) : jobs.pauseQueue()
  const duringPause = scheduler.run({ engine, label: 'Chat answer', execute: async () => 'answer during pause' })
  const results = Promise.allSettled([answer, queuedChat, duringPause, pausing])
  try {
    await new Promise<void>(resolve => setImmediate(resolve))
    expect(jobSignal!.aborted).toBe(true)
    expect(execute).not.toHaveBeenCalled()
    expect(stoppedDuringChat).toEqual([])
  } finally { release.resolve(); await results }
  expect(await results).toEqual([
    { status: 'fulfilled', value: 'answer' }, { status: 'fulfilled', value: 'queued answer' },
    { status: 'fulfilled', value: 'answer during pause' },
    { status: 'fulfilled', value: action === 'pause' ? expect.objectContaining({ state: 'paused' }) : undefined },
  ])
  expect(stoppedDuringChat.length).toBeGreaterThan(0)
  expect(stoppedDuringChat.every(wasAnswering => !wasAnswering)).toBe(true)
  expect(running).toBe(false)
  expect(jobs.listAll()[0].state).toBe(action === 'pause' ? 'paused' : 'queued')
  expect(await scheduler.run({ engine, label: 'Chat answer', execute: async ready => ready.isRunning() })).toBe(true)
  await scheduler.stop()
})

test('an unloading failure is reported without retaining a rejected pause barrier', async () => {
  const scheduler = new EngineScheduler()
  let running = false
  let fail = true
  const engine: Engine = { id: 'chat', device: 'gpu', isRunning: () => running,
    start: async () => { running = true }, stop: async () => {
      if (fail) { fail = false; throw new Error('stop failed') }
      running = false
    } }
  await scheduler.run({ engine, execute: async () => {} })
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [] })
  await expect(jobs.pauseQueue()).rejects.toThrow('Could not stop engines')
  expect(await scheduler.run({ engine, label: 'Chat answer', execute: async () => 'answer' })).toBe('answer')
  const stopped = jobs.stop()
  // Keep cleanup independent of the rejected instance while checking its public shutdown.
  jobs = start([])
  await expect(stopped).resolves.toBeUndefined()
  await scheduler.stop()
})

test('Pause queue with no active Job lets Chat finish and then unloads its engine', async () => {
  const scheduler = new EngineScheduler()
  const entered = deferred<void>()
  const release = deferred<void>()
  let running = false
  const engine: Engine = { id: 'chat', device: 'gpu', isRunning: () => running,
    start: async () => { running = true }, stop: async () => { running = false } }
  const answer = scheduler.run({ engine, label: 'Chat answer', execute: async () => {
    entered.resolve()
    await release.promise
    return running ? 'answer' : 'engine stopped during Chat'
  } })
  await entered.promise
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [] })
  const pausing = jobs.pauseQueue()
  try {
    await new Promise<void>(resolve => setImmediate(resolve))
    expect(running).toBe(true)
  } finally { release.resolve(); await pausing }
  expect(await answer).toBe('answer')
  expect(running).toBe(false)
  await scheduler.stop()
})

test('pausing a running Job preserves Chat already queued behind that Job', async () => {
  const scheduler = new EngineScheduler()
  const entered = deferred<void>()
  let running = false
  const engine: Engine = { id: 'shared-llm', device: 'gpu', isRunning: () => running,
    start: async () => { running = true }, stop: async () => { running = false } }
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: ctx =>
    ctx.runEngine({ engine, execute: async () => { entered.resolve(); return new Promise<never>(() => {}) } }),
  }] }] })
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await entered.promise
  const answer = scheduler.run({ engine, label: 'Chat answer', execute: async ready => ready.isRunning() ? 'answer' : 'engine not running' })
  const result = Promise.allSettled([answer, jobs.pause(job.id)])
  expect(await result).toEqual([
    { status: 'fulfilled', value: 'answer' }, { status: 'fulfilled', value: expect.objectContaining({ state: 'paused' }) },
  ])
  expect(running).toBe(false)
  await scheduler.stop()
})

test('moves waiting Jobs in persisted Queue order without interrupting the running Job', async () => {
  const order: string[] = []
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  const types: JobType[] = [{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: async ctx => {
    order.push(String(ctx.input))
    if (ctx.input === 'first') await held
    return { json: {} }
  } }] }]
  jobs = start(types)
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: 'first' })
  const otherNotebook = createWorkspace(database).create('Other')
  const second = jobs.enqueue({ notebookId: otherNotebook.id, type: 'demo', title: 'Second', input: 'second' })
  const third = jobs.enqueue({ notebookId, type: 'demo', title: 'Third', input: 'third' })
  await vi.waitFor(() => expect(order).toEqual(['first']))
  jobs.move(third.id, 0)
  expect(jobs.listAll().map(job => job.id)).toEqual([first.id, third.id, second.id])
  jobs.runNext(second.id)
  expect(jobs.listAll().map(job => [job.title, job.notebookName])).toEqual([
    ['First', 'Research'], ['Second', 'Other'], ['Third', 'Research'],
  ])
  jobs.move(second.id, 1)
  expect(() => jobs.move(first.id, 0)).toThrow()
  expect(() => jobs.move(second.id, -1)).toThrow()
  expect(() => jobs.move(second.id, 0.5)).toThrow()
  expect(order).toEqual(['first'])
  await jobs.stop()
  release()
  jobs = start(types)
  await jobs.idle()
  expect(order).toEqual(['first', 'first', 'third', 'second'])
  expect(jobs.listAll().map(job => job.id)).toEqual([first.id, third.id, second.id])
})

test('pauses queued and running Jobs, releases engines before the next Job and resumes in place', async () => {
  let running = false
  const stops: string[] = []
  const engine: Engine = { id: 'audio', device: 'gpu', isRunning: () => running,
    start: async () => { running = true }, stop: async () => { running = false; stops.push('stop') } }
  let firstSignal: AbortSignal | undefined
  let attempts = 0
  const order: string[] = []
  const scheduler = new EngineScheduler()
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ type: 'demo', stages: [{ name: 'voice', step: 'Voicing', run: async ctx => {
    order.push(String(ctx.input))
    if (ctx.input === 'first') {
      attempts++
      return ctx.runEngine({ engine, execute: async () => {
        if (attempts === 1) {
          firstSignal = ctx.signal
          await new Promise<void>(resolve => ctx.signal.addEventListener('abort', () => resolve(), { once: true }))
        }
        return { json: {} }
      } })
    }
    if (ctx.input === 'third') {
      expect(running).toBe(false)
      expect(stops.length).toBeGreaterThan(0)
    }
    return { json: {} }
  } }] }] })
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: 'first' })
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: 'second' })
  const third = jobs.enqueue({ notebookId, type: 'demo', title: 'Third', input: 'third' })
  await jobs.pause(second.id)
  await vi.waitFor(() => expect(firstSignal).toBeDefined())
  await jobs.pause(first.id)
  expect(firstSignal!.aborted).toBe(true)
  await jobs.idle()
  expect(jobs.listAll().map(job => [job.id, job.state])).toEqual([[first.id, 'paused'], [second.id, 'paused'], [third.id, 'done']])
  expect(order).toEqual(['first', 'third'])
  jobs.resume(second.id)
  jobs.resume(first.id)
  await jobs.idle()
  expect(order).toEqual(['first', 'third', 'first', 'second'])
  expect(jobs.listAll().every(job => job.state === 'done')).toBe(true)
  await scheduler.stop()
})

test('Pause queue persists across restart and keeps the interrupted Job at the head', async () => {
  const order: string[] = []
  let signal: AbortSignal | undefined
  const types: JobType[] = [{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: async ctx => {
    order.push(String(ctx.input))
    if (order.length === 1) {
      signal = ctx.signal
      await new Promise<void>(resolve => ctx.signal.addEventListener('abort', () => resolve(), { once: true }))
    }
    return { json: {} }
  } }] }]
  jobs = start(types)
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: 'first' })
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: 'second' })
  const third = jobs.enqueue({ notebookId, type: 'demo', title: 'Third', input: 'third' })
  await jobs.pause(third.id)
  await vi.waitFor(() => expect(signal).toBeDefined())
  await jobs.pauseQueue()
  await jobs.idle()
  expect(signal!.aborted).toBe(true)
  expect(jobs.queueState()).toEqual({ paused: true })
  expect(jobs.listAll().map(job => [job.id, job.state])).toEqual([[first.id, 'queued'], [second.id, 'queued'], [third.id, 'paused']])
  await jobs.stop()
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  jobs = start(types)
  await jobs.idle()
  expect(order).toEqual(['first'])
  expect(jobs.queueState()).toEqual({ paused: true })
  jobs.resumeQueue()
  await jobs.idle()
  expect(order).toEqual(['first', 'first', 'second'])
  expect(jobs.listAll()[2].state).toBe('paused')
  jobs.resume(third.id)
  await jobs.idle()
  expect(order).toEqual(['first', 'first', 'second', 'third'])
})

test('remove hides waiting Jobs immediately, Undo restores their position, and removal finalizes after ten seconds or close', async () => {
  jobs = start([{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: async () => ({ json: {} }) }] }])
  await jobs.pauseQueue()
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: {} })
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: {} })
  const third = jobs.enqueue({ notebookId, type: 'demo', title: 'Third', input: {} })
  // A paused Job can have saved work from an earlier attempt.
  const folder = join(directory, 'Jobs', second.id)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'saved.wav'), 'saved')
  await jobs.pause(second.id)
  vi.useFakeTimers()
  jobs.remove(second.id)
  expect(jobs.listAll().map(job => job.id)).toEqual([first.id, third.id])
  expect(jobs.list(notebookId).some(job => job.id === second.id)).toBe(false)
  expect(existsSync(folder)).toBe(true)
  await vi.advanceTimersByTimeAsync(9999)
  jobs.undoRemove(second.id)
  expect(jobs.listAll().map(job => [job.id, job.state])).toEqual([[first.id, 'queued'], [second.id, 'paused'], [third.id, 'queued']])
  await vi.advanceTimersByTimeAsync(1)
  expect(existsSync(folder)).toBe(true)
  jobs.remove(second.id)
  await vi.advanceTimersByTimeAsync(10000)
  expect(existsSync(folder)).toBe(false)
  expect(() => jobs.undoRemove(second.id)).toThrow()
  const closingFolder = join(directory, 'Jobs', third.id)
  mkdirSync(closingFolder, { recursive: true })
  jobs.remove(third.id)
  await jobs.stop()
  expect(existsSync(closingFolder)).toBe(false)
  jobs = start([])
  expect(jobs.listAll().map(job => job.id)).toEqual([first.id])
  expect(() => jobs.undoRemove(third.id)).toThrow()
})

test('a resumed stage skips saved pieces and exposes persistent stage start and finish times', async () => {
  const make = vi.fn(async () => new Uint8Array([1, 2, 3]))
  let signal: AbortSignal | undefined
  let attempts = 0
  const paths: string[] = []
  jobs = start([{ type: 'demo', stages: [{ name: 'voice', step: 'Voicing', run: async ctx => {
    attempts++
    paths.push(await ctx.piece('turn-1.wav', make))
    if (attempts === 1) {
      // A temporary file from an interrupted piece must never count as finished.
      writeFileSync(join(ctx.workDirectory, 'turn-2.wav.tmp'), 'partial')
      signal = ctx.signal
      await new Promise<void>(resolve => ctx.signal.addEventListener('abort', () => resolve(), { once: true }))
    }
    ctx.signal.throwIfAborted()
    await expect(ctx.piece('../escape.wav', make)).rejects.toThrow()
    const second = await ctx.piece('turn-2.wav', async () => new Uint8Array([4, 5]))
    expect([...readFileSync(second)]).toEqual([4, 5])
    return { json: { paths } }
  } }] }])
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  expect(job.stages[0]).toMatchObject({ startedAt: null, finishedAt: null })
  await vi.waitFor(() => expect(signal).toBeDefined())
  await jobs.pause(job.id)
  const startedAt = jobs.listAll()[0].stages[0].startedAt
  expect(startedAt).toEqual(expect.any(String))
  expect(jobs.listAll()[0].stages[0].finishedAt).toBeNull()
  jobs.resume(job.id)
  await jobs.idle()
  expect(jobs.listAll()[0]).toMatchObject({ state: 'done', stages: [{ startedAt, finishedAt: expect.any(String) }] })
  expect(paths[1]).toBe(paths[0])
  expect(make).toHaveBeenCalledOnce()
  expect([...readFileSync(paths[0])]).toEqual([1, 2, 3])
})

test('upgrades an old Queue preserving creation order, input and completed stage output', async () => {
  database.run('DROP TABLE job_stages')
  database.run('DROP TABLE jobs')
  database.run(`CREATE TABLE jobs (id TEXT PRIMARY KEY, notebook_id TEXT REFERENCES notebooks(id) ON DELETE CASCADE,
    type TEXT, title TEXT, input TEXT, state TEXT CHECK (state IN ('queued', 'running', 'waiting', 'done', 'failed', 'cancelled')), error TEXT)`)
  database.run(`CREATE TABLE job_stages (job_id TEXT REFERENCES jobs(id) ON DELETE CASCADE, sort_order INTEGER,
    name TEXT, step TEXT, state TEXT CHECK (state IN ('queued', 'running', 'waiting', 'done', 'failed', 'cancelled')),
    progress REAL, output_path TEXT, error TEXT, PRIMARY KEY(job_id, sort_order))`)
  for (const id of ['older', 'newer']) {
    database.run("INSERT INTO jobs VALUES (?, ?, 'demo', ?, '{\"saved\":true}', 'queued', NULL)", id, notebookId, id)
    database.run("INSERT INTO job_stages VALUES (?, 0, 'write', 'Writing', 'done', 1, 'saved.json', NULL)", id)
  }
  database.run('PRAGMA user_version = 29')
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  jobs = start([{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: async () => ({ json: {} }) }] }])
  await jobs.pauseQueue()
  expect(jobs.listAll().map(job => job.id)).toEqual(['older', 'newer'])
  expect(jobs.listAll()[0]).toMatchObject({ notebookName: 'Research', input: { saved: true }, stages: [{
    state: 'done', outputPath: 'saved.json', progress: 1, startedAt: null, finishedAt: null,
  }] })
  await jobs.pause('older')
  await jobs.stop()
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  jobs = start([])
  expect(jobs.listAll().map(job => [job.id, job.state])).toEqual([['older', 'paused'], ['newer', 'queued']])
})

test('pause waits for every engine to release resources before starting the next Job', async () => {
  const scheduler = new EngineScheduler()
  let gpuRunning = false
  let cpuRunning = false
  let entered = false
  let nextEntered = false
  let release!: () => void
  const released = new Promise<void>(resolve => { release = resolve })
  const gpu: Engine = { id: 'audio', device: 'gpu', isRunning: () => gpuRunning,
    start: async () => { gpuRunning = true }, stop: async () => { await released; gpuRunning = false } }
  const cpu: Engine = { id: 'cpu', device: 'cpu', isRunning: () => cpuRunning,
    start: async () => { cpuRunning = true }, stop: async () => { await released; cpuRunning = false } }
  // The scheduler can also hold an idle CPU engine used outside this Job.
  await scheduler.run({ engine: cpu, execute: async () => {} })
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: ctx => {
    if (ctx.input === 'next') { nextEntered = true; return Promise.resolve({ json: {} }) }
    return ctx.runEngine({ engine: gpu, execute: async () => {
      entered = true
      return new Promise<never>(() => {}) // Engine work need not cooperate with abort.
    } })
  } }] }] })
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: {} })
  jobs.enqueue({ notebookId, type: 'demo', title: 'Next', input: 'next' })
  await vi.waitFor(() => expect(entered).toBe(true))
  expect(() => jobs.remove(first.id)).toThrow()
  const pausing = jobs.pause(first.id)
  await new Promise<void>(resolve => setImmediate(resolve))
  expect(nextEntered).toBe(false)
  release()
  await pausing
  await jobs.idle()
  expect([gpuRunning, cpuRunning, nextEntered]).toEqual([false, false, true])
})

test('pausing a running Job stops its engines before the next Job makes its first engine call', async () => {
  const scheduler = new EngineScheduler()
  const entered = deferred<void>()
  const stopping = deferred<void>()
  const release = deferred<void>()
  const order: string[] = []
  let running = false
  const engine: Engine = { id: 'audio', device: 'gpu', isRunning: () => running,
    start: async () => { order.push('engine started'); running = true },
    stop: async () => { stopping.resolve(); await release.promise; running = false; order.push('engine stopped') } }
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ type: 'demo', stages: [{ name: 'voice', step: 'Voicing', run: ctx => {
    if (ctx.input === 'next') {
      order.push('next engine call')
      expect(running).toBe(false)
    }
    return ctx.runEngine({ engine, execute: async () => {
      if (ctx.input !== 'next') { entered.resolve(); await new Promise<never>(() => {}) }
      return { json: {} }
    } })
  } }] }] })
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: {} })
  const next = jobs.enqueue({ notebookId, type: 'demo', title: 'Next', input: 'next' })
  await entered.promise
  const pausing = jobs.pause(first.id)
  await stopping.promise
  try {
    expect(order).toEqual(['engine started'])
  } finally { release.resolve(); await pausing }
  await jobs.idle()
  expect(order.indexOf('engine stopped')).toBeLessThan(order.indexOf('next engine call'))
  expect(jobs.listAll().find(job => job.id === next.id)?.state).toBe('done')
  await scheduler.stop()
})

test('Pause queue during an individual pause preserves that Job’s paused state', async () => {
  let entered = false
  const types: JobType[] = [{ type: 'demo', stages: [{ name: 'write', step: 'Writing', run: async ctx => {
    entered = true
    await new Promise<void>(resolve => ctx.signal.addEventListener('abort', () => resolve(), { once: true }))
    return { json: {} }
  } }] }]
  jobs = start(types)
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await vi.waitFor(() => expect(entered).toBe(true))
  await Promise.all([jobs.pause(job.id), jobs.pauseQueue()])
  expect(jobs.listAll()[0].state).toBe('paused')
  expect(jobs.queueState()).toEqual({ paused: true })
})

test('stage work directories are isolated, survive restart and are removed with the job', async () => {
  const paths: string[] = []
  let resumed = false
  let entered = false
  const types: JobType[] = [{ type: 'demo', stages: [
    { name: 'prepare', step: 'Preparing', run: async ctx => {
      paths.push(ctx.workDirectory)
      expect(statSync(ctx.workDirectory).isDirectory()).toBe(true)
      return { json: {} }
    } },
    { name: 'voice', step: 'Recording the voices', run: async ctx => {
      paths.push(ctx.workDirectory)
      const clip = join(ctx.workDirectory, 'clip.wav')
      if (resumed) expect(readFileSync(clip, 'utf8')).toBe('saved Host')
      else writeFileSync(clip, 'saved Host')
      entered = true
      await new Promise<void>(resolve => ctx.signal.addEventListener('abort', () => resolve(), { once: true }))
      return { json: {} }
    } },
  ] }]
  jobs = start(types)
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await vi.waitFor(() => expect(entered).toBe(true))
  await jobs.stop()
  expect(paths).toEqual([join(directory, 'Jobs', job.id, '01-prepare'), join(directory, 'Jobs', job.id, '02-voice')])
  resumed = true
  entered = false
  jobs = start(types)
  await vi.waitFor(() => expect(entered).toBe(true))
  expect(paths[2]).toBe(paths[1])
  await jobs.cancel(job.id)
  expect(existsSync(join(directory, 'Jobs', job.id))).toBe(false)
})

test('resumes an interrupted stage and queued jobs after restart, keeping earlier output untouched', async () => {
  let attempts = 0
  let preparations = 0
  let release!: () => void
  const paused = new Promise<void>(resolve => { release = resolve })
  const types: JobType[] = [{ type: 'demo', stages: [
    { name: 'prepare', step: 'Preparing', run: async () => { preparations++; return { json: { prepared: true } } } },
    { name: 'write', step: 'Writing the script', run: async ctx => {
      attempts++
      if (attempts === 1) await paused
      expect(JSON.parse(readFileSync(ctx.outputPaths[0], 'utf8'))).toEqual({ prepared: true })
      return { json: { written: true } }
    } },
  ] }]
  jobs = start(types)
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: {} })
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: {} })
  await vi.waitFor(() => expect(attempts).toBe(1))
  const firstPath = jobs.list(notebookId).find(job => job.id === first.id)!.stages[0].outputPath!
  const original = readFileSync(firstPath, 'utf8')
  const modified = statSync(firstPath).mtimeMs
  const stopping = jobs.stop()
  release()
  await stopping
  expect(jobs.list(notebookId).find(job => job.id === first.id)).toMatchObject({ state: 'running', currentStage: 'write' })
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  jobs = start(types)
  await jobs.idle()
  expect(jobs.list(notebookId).map(job => job.state)).toEqual(['done', 'done'])
  expect(attempts).toBe(3)
  expect(preparations).toBe(2)
  expect(statSync(firstPath).mtimeMs).toBe(modified)
  expect(readFileSync(firstPath, 'utf8')).toBe(original)
  expect(jobs.list(notebookId)[0].id).toBe(second.id)
})

test('runs jobs in creation order and persists their input and complete stage files', async () => {
  const order: unknown[] = []
  let release!: () => void
  const paused = new Promise<void>(resolve => { release = resolve })
  jobs = start([{ type: 'demo', stages: [{ name: 'prepare', step: 'Preparing', run: async ctx => {
    order.push(ctx.input)
    if (order.length === 1) await paused
    return { json: ctx.input }
  } }] }])
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: { value: 1 } })
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: { value: 2 } })
  expect(jobs.list(notebookId).map(job => job.state)).toEqual(['queued', 'queued'])
  try {
    await vi.waitFor(() => expect(jobs.list(notebookId).map(job => job.state)).toEqual(['queued', 'running']))
    expect(order).toEqual([{ value: 1 }])
  } finally { release() }
  await jobs.idle()
  expect(order).toEqual([{ value: 1 }, { value: 2 }])
  expect(jobs.list(notebookId).map(job => [job.id, job.state])).toEqual([[second.id, 'done'], [first.id, 'done']])
  const path = jobs.list(notebookId).find(job => job.id === first.id)!.stages[0].outputPath!
  expect(path).toBe(join(directory, 'Jobs', first.id, '01-prepare.json'))
  expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ value: 1 })
  expect(readdirSync(join(directory, 'Jobs', first.id))).toEqual(['01-prepare', '01-prepare.json'])
  await jobs.stop()
  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  jobs = start([])
  expect(jobs.list(notebookId).find(job => job.id === first.id)).toMatchObject({ title: 'First', input: { value: 1 }, state: 'done', stageIndex: 1, stageCount: 1 })
})

test('lists newest jobs first while running them in creation order', async () => {
  const runOrder: string[] = []
  let release!: () => void
  const paused = new Promise<void>(resolve => { release = resolve })
  jobs = start([{ type: 'demo', stages: [{ name: 'prepare', step: 'Preparing', run: async ctx => {
    runOrder.push(String(ctx.input))
    if (runOrder.length === 1) await paused
    return { json: {} }
  } }] }])
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: 'first' })
  await vi.waitFor(() => expect(runOrder).toEqual(['first']))
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: 'second' })
  expect(jobs.list(notebookId).map(job => job.id)).toEqual([second.id, first.id])
  release()
  await jobs.idle()
  expect(runOrder).toEqual(['first', 'second'])
})

test('an engine crash fails the job; Retry resumes after the last completed stage', async () => {
  let prepared = 0
  let attempts = 0
  const engine: Engine = { id: 'audio', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {} }
  jobs = start([{ type: 'demo', stages: [
    { name: 'prepare', step: 'Preparing', run: async () => { prepared++; return { json: {} } } },
    { name: 'voice', step: 'Voicing', run: ctx => ctx.runEngine({ engine, execute: async () => {
      if (++attempts === 1) throw new Error('The audio engine closed. Your script is kept.')
      return { json: { voiced: true } }
    } }) },
  ] }])
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await jobs.idle().catch(() => {})
  expect(jobs.list(notebookId)[0]).toMatchObject({ state: 'failed', stageIndex: 2, error: 'The audio engine closed. Your script is kept.' })
  jobs.retry(job.id)
  await jobs.idle()
  expect(jobs.list(notebookId)[0]).toMatchObject({ state: 'done', error: null })
  expect(prepared).toBe(1)
  expect(attempts).toBe(2)
})

test('re-runs a completed stage with a missing file and its dependent stages on resume', async () => {
  const calls: string[] = []
  let release!: () => void
  const paused = new Promise<void>(resolve => { release = resolve })
  const types: JobType[] = [{ type: 'demo', stages: ['prepare', 'write', 'voice'].map(name => ({
    name, step: name, run: async () => {
      calls.push(name)
      if (name === 'voice' && calls.length === 3) await paused
      return { json: { name } }
    },
  })) }]
  jobs = start(types)
  jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await vi.waitFor(() => expect(calls).toEqual(['prepare', 'write', 'voice']))
  const stopping = jobs.stop()
  release()
  await stopping
  rmSync(jobs.list(notebookId)[0].stages[0].outputPath!)
  jobs = start(types)
  await jobs.idle()
  expect(calls).toEqual(['prepare', 'write', 'voice', 'prepare', 'write', 'voice'])
  expect(jobs.list(notebookId)[0].state).toBe('done')
})

test('cancel aborts the stage, deletes its folder, hides the job and starts the next queued job', async () => {
  let signal: AbortSignal | undefined
  let finish!: () => void
  const lateStage = new Promise<void>(resolve => { finish = resolve })
  const events: Job[] = []
  jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(),
    onStateChange: job => events.push(job), types: [{ type: 'demo', stages: [
      { name: 'prepare', step: 'Preparing', run: async () => ({ json: {} }) },
      { name: 'write', step: 'Writing the script', run: async ctx => {
        if (ctx.input === 'first') {
          signal = ctx.signal
          ctx.reportProgress(0.5, 'Writing the introduction')
          await lateStage
          ctx.reportProgress(1)
        }
        return { json: {} }
      } },
    ] }] })
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: 'first' })
  const second = jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: 'second' })
  try {
    await vi.waitFor(() => expect(events.some(job => job.id === first.id && job.progress === 0.5 && job.step === 'Writing the introduction')).toBe(true))
    await jobs.cancel(first.id)
    expect(signal?.aborted).toBe(true)
    await jobs.idle()
    expect(jobs.list(notebookId).map(job => [job.id, job.state])).toEqual([[second.id, 'done']])
    expect(readdirSync(join(directory, 'Jobs'))).toEqual([second.id])
    expect(events.some(job => job.id === first.id && job.state === 'cancelled')).toBe(true)
  } finally { finish() }
  await Promise.resolve()
  expect(readdirSync(join(directory, 'Jobs'))).toEqual([second.id])
})

test('engine work waits behind Chat, then reports stage progress and finishes', async () => {
  const scheduler = new EngineScheduler()
  const engine: Engine = { id: 'chat', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {} }
  let release!: () => void
  const chat = scheduler.run({ engine, execute: () => new Promise<void>(resolve => { release = resolve }) })
  const events: Job[] = []
  jobs = createJobs(database, { storageRoot: directory, scheduler, onStateChange: job => events.push(job), types: [{ type: 'demo', stages: [
    { name: 'write', step: 'Writing the script', run: ctx => ctx.runEngine({ engine, execute: async (_engine, progress) => {
      progress('Writing the introduction', 0.25)
      return { json: { written: true } }
    } }) },
  ] }] })
  jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  try {
    await vi.waitFor(() => expect(jobs.list(notebookId)[0]).toMatchObject({ state: 'waiting', step: 'Waiting for the chat to finish' }))
  } finally { release() }
  await chat
  await jobs.idle()
  expect(events.some(job => job.state === 'running' && job.step === 'Writing the introduction' && job.progress === 0.25)).toBe(true)
  expect(jobs.list(notebookId)[0].state).toBe('done')
  await scheduler.stop()
})

test('publishes binary stage files atomically and notifies once with the job and Notebook titles', async () => {
  const notify = vi.fn()
  const types: JobType[] = [{ type: 'demo', stages: [{ name: 'voice', step: 'Voicing', run: async () => ({ data: new Uint8Array([1, 2, 3]), extension: 'wav' }) }] }]
  jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(), types, notify })
  const job = jobs.enqueue({ notebookId, type: 'demo', title: 'Podcast', input: {} })
  await jobs.idle()
  const path = jobs.list(notebookId)[0].stages[0].outputPath!
  expect(path).toBe(join(directory, 'Jobs', job.id, '01-voice.wav'))
  expect([...readFileSync(path)]).toEqual([1, 2, 3])
  expect(notify).toHaveBeenCalledExactlyOnceWith({ title: 'Podcast is ready', body: 'Research' })
  await jobs.stop()
  jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(), types, notify })
  await jobs.idle()
  expect(notify).toHaveBeenCalledTimes(1)
})

test('cancels a waiting stage without executing its engine work or blocking the next job', async () => {
  const scheduler = new EngineScheduler()
  const engine: Engine = { id: 'chat', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {} }
  let release!: () => void
  const chat = scheduler.run({ engine, execute: () => new Promise<void>(resolve => { release = resolve }) })
  const execute = vi.fn(async () => ({ json: {} }))
  jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ type: 'demo', stages: [
    { name: 'write', step: 'Writing the script', run: async ctx => ctx.input === 'engine' ? ctx.runEngine({ engine, execute }) : { json: {} } },
  ] }] })
  const first = jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: 'engine' })
  const cancelledQueued = jobs.enqueue({ notebookId, type: 'demo', title: 'Cancelled', input: 'engine' })
  const next = jobs.enqueue({ notebookId, type: 'demo', title: 'Next', input: 'plain' })
  try {
    await vi.waitFor(() => expect(jobs.list(notebookId).find(job => job.id === first.id)!.state).toBe('waiting'))
    await jobs.cancel(cancelledQueued.id)
    await jobs.cancel(first.id)
    await jobs.idle()
    expect(jobs.list(notebookId).map(job => [job.id, job.state])).toEqual([[next.id, 'done']])
    expect(readdirSync(join(directory, 'Jobs'))).toEqual([next.id])
  } finally { release() }
  await chat
  await scheduler.stop()
  expect(execute).not.toHaveBeenCalled()
})

test('runs a job enqueued as the worker is finishing its previous job', async () => {
  jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(),
    types: [{ type: 'demo', stages: [{ name: 'prepare', step: 'Preparing', run: async () => ({ json: {} }) }] }],
    onStateChange: job => {
      if (job.title === 'First' && job.state === 'done') queueMicrotask(() => {
        jobs.enqueue({ notebookId, type: 'demo', title: 'Second', input: {} })
      })
    },
  })
  jobs.enqueue({ notebookId, type: 'demo', title: 'First', input: {} })
  await jobs.idle()
  expect(jobs.list(notebookId).map(job => [job.title, job.state])).toEqual([['Second', 'done'], ['First', 'done']])
})
