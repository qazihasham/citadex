import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createWorkspace } from './workspace'
import { EngineScheduler, type Engine } from './engine-scheduler'
import { createJobs, type JobType } from './jobs'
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
  database.close()
  rmSync(directory, { recursive: true, force: true })
})

function start(types: JobType[]) {
  return createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(), types })
}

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
