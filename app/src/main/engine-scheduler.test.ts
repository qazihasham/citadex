import { expect, test, vi } from 'vitest'
import { deferred } from './engine-deferred'
import { EngineScheduler, type Engine, type EngineEvent } from './engine-scheduler'

class FakeEngine implements Engine {
  running = false
  starts = 0
  stops = 0

  constructor(readonly id: string, readonly device: 'gpu' | 'cpu' = 'gpu') {}

  isRunning(): boolean { return this.running }
  async start(): Promise<void> { this.running = true; this.starts++ }
  async stop(): Promise<void> { this.running = false; this.stops++ }
}

test('timestamped lane traces distinguish waiting behind a Figure description from running a Chat answer', async () => {
  vi.useFakeTimers()
  const lines: string[] = []
  const scheduler = new EngineScheduler(line => lines.push(line))
  const engine = new FakeEngine('chat')
  const release = deferred<void>()
  const entered = deferred<void>()
  try {
    const figure = scheduler.run({ engine, label: 'Figure description', execute: async () => { entered.resolve(); await release.promise } })
    await entered.promise
    const answer = scheduler.run({ engine, label: 'Chat answer', execute: async () => 'answer' })
    await vi.advanceTimersByTimeAsync(250)
    release.resolve()
    await figure
    expect(await answer).toBe('answer')
    const traces = lines.map(line => JSON.parse(line) as Record<string, unknown>)
    expect(traces).toEqual(expect.arrayContaining([
      expect.objectContaining({ component: 'scheduler', event: 'requested', lane: 'gpu', engineId: 'chat', label: 'Figure description' }),
      expect.objectContaining({ event: 'waiting', lane: 'gpu', label: 'Chat answer' }),
      expect.objectContaining({ event: 'acquired', lane: 'gpu', label: 'Chat answer', elapsedMs: 250 }),
      expect.objectContaining({ event: 'running', label: 'Chat answer' }),
    ]))
    for (const trace of traces) expect(trace.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  } finally {
    release.resolve()
    await scheduler.stop()
    vi.useRealTimers()
  }
})

test('runs work with a ready model and reports lifecycle and stage progress', async () => {
  const scheduler = new EngineScheduler()
  const engine = new FakeEngine('llm')
  const events: EngineEvent[] = []

  const result = await scheduler.run({
    engine,
    onEvent: (event) => events.push(event),
    execute: async (ready, progress) => {
      expect(ready.isRunning()).toBe(true)
      progress('Generating', 0.5)
      return 'ready'
    },
  })

  expect(result).toBe('ready')
  expect(events).toEqual([
    { type: 'loading', engineId: 'llm' },
    { type: 'running', engineId: 'llm' },
    { type: 'progress', engineId: 'llm', message: 'Generating', fraction: 0.5 },
    { type: 'completed', engineId: 'llm' },
  ])
  await scheduler.stop()
  expect(engine.isRunning()).toBe(false)
})

test('queues GPU work FIFO, reports waiting immediately, and waits for unload before the next model', async () => {
  const scheduler = new EngineScheduler()
  const first = new FakeEngine('llm')
  const second = new FakeEngine('image')
  const stage = deferred<void>()
  const entered = deferred<void>()
  const unloaded = deferred<void>()
  const stopping = deferred<void>()
  const order: string[] = []
  const events: EngineEvent[] = []
  first.stop = async () => {
    stopping.resolve()
    await unloaded.promise
    first.running = false
  }
  const a = scheduler.run({ engine: first, execute: async () => {
    order.push('first')
    entered.resolve()
    await stage.promise
  } })
  await entered.promise
  const b = scheduler.run({ engine: second, onEvent: (event) => events.push(event), execute: async () => {
    expect(first.isRunning()).toBe(false)
    order.push('second')
  } })
  const c = scheduler.run({ engine: second, execute: async () => { order.push('third') } })
  expect(events).toEqual([{ type: 'waiting', engineId: 'image' }])
  expect(second.isRunning()).toBe(false)
  stage.resolve()
  await stopping.promise
  expect(second.isRunning()).toBe(false)
  unloaded.resolve()
  await Promise.all([a, b, c])
  expect(order).toEqual(['first', 'second', 'third'])
  expect(second.starts).toBe(1)
  await scheduler.stop()
})

test('cleans up a crashed stage and restarts its engine for the next queued request', async () => {
  const scheduler = new EngineScheduler()
  const engine = new FakeEngine('llm')
  const events: EngineEvent[] = []
  const failed = scheduler.run({ engine, onEvent: (event) => events.push(event), execute: async () => {
    throw new Error('engine connection lost')
  } })
  const rejected = expect(failed).rejects.toThrow('engine connection lost')
  const next = scheduler.run({ engine, execute: async () => 'recovered' })
  await rejected
  expect(await next).toBe('recovered')
  expect(engine.starts).toBe(2)
  expect(engine.stops).toBe(1)
  expect(events.at(-1)).toEqual({ type: 'failed', engineId: 'llm' })
  await scheduler.stop()
})

test('runs CPU embeddings beside GPU work, while serializing requests to the CPU model', async () => {
  const scheduler = new EngineScheduler()
  const gpu = new FakeEngine('llm')
  const cpu = new FakeEngine('embeddings', 'cpu')
  const entered = deferred<void>()
  const release = deferred<void>()
  const a = scheduler.run({ engine: gpu, execute: async () => {
    entered.resolve()
    await release.promise
  } })
  await entered.promise
  const events: EngineEvent[] = []
  const b = scheduler.run({ engine: cpu, onEvent: (event) => events.push(event), execute: async () => {
    expect(gpu.isRunning()).toBe(true)
    return [0.25, -0.5]
  } })
  const c = scheduler.run({ engine: cpu, onEvent: (event) => events.push(event), execute: async () => 'second embedding' })
  // CPU work must be admitted independently of the blocked GPU stage.
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(cpu.isRunning()).toBe(true)
  expect(await b).toEqual([0.25, -0.5])
  expect(await c).toBe('second embedding')
  expect(events[0]).toEqual({ type: 'waiting', engineId: 'embeddings' })
  expect(cpu.starts).toBe(1)
  release.resolve()
  await a
  await scheduler.stop()
  expect([gpu.isRunning(), cpu.isRunning()]).toEqual([false, false])
})

test('never reuses a failed engine or loads another GPU model until cleanup succeeds', async () => {
  const scheduler = new EngineScheduler()
  const engine = new FakeEngine('llm')
  const other = new FakeEngine('image')
  let canStop = false
  engine.stop = async () => {
    if (!canStop) throw new Error('cannot confirm process exit')
    engine.running = false
  }
  await expect(scheduler.run({ engine, execute: async () => { throw new Error('connection lost') } }))
    .rejects.toThrow('Engine work and cleanup failed')
  await expect(scheduler.run({ engine, execute: async () => 'unsafe reuse' }))
    .rejects.toThrow('cannot confirm process exit')
  await expect(scheduler.run({ engine: other, execute: async () => 'unsafe overlap' }))
    .rejects.toThrow('cannot confirm process exit')
  expect(other.starts).toBe(0)
  canStop = true
  expect(await scheduler.run({ engine, execute: async () => 'safe restart' })).toBe('safe restart')
  expect(engine.starts).toBe(2)
  await scheduler.stop()
})

test('shutdown drains accepted work, refuses new requests, and stops every engine', async () => {
  const scheduler = new EngineScheduler()
  const engine = new FakeEngine('llm')
  const stage = deferred<void>()
  const work = scheduler.run({ engine, execute: async () => { await stage.promise; return 'done' } })
  const stopped = scheduler.stop()
  await expect(scheduler.run({ engine, execute: async () => 'late' })).rejects.toThrow('stopping')
  stage.resolve()
  expect(await work).toBe('done')
  await stopped
  expect(engine.isRunning()).toBe(false)
})

test.each([1, 2])('an interrupt stop failure in pass %s still stops other engines and admits later work', async failedPass => {
  const scheduler = new EngineScheduler()
  const gpu = new FakeEngine('llm')
  const cpu = new FakeEngine('embeddings', 'cpu')
  await scheduler.run({ engine: gpu, execute: async () => {} })
  await scheduler.run({ engine: cpu, execute: async () => {} })
  let stopCalls = 0
  gpu.stop = async () => {
    stopCalls++
    if (stopCalls === failedPass) throw new Error('stop failed')
    gpu.running = false
  }
  await expect(scheduler.stop({ interrupt: true })).rejects.toThrow('Could not stop engines')
  expect(cpu.isRunning()).toBe(false)
  expect(cpu.stops).toBe(2)
  expect(await scheduler.run({ engine: gpu, execute: async ready => ready.isRunning() })).toBe(true)
  await scheduler.stop()
})

test('Chat arriving during engine release waits for unloading and then reloads successfully', async () => {
  const scheduler = new EngineScheduler()
  const engine = new FakeEngine('chat')
  const stopping = deferred<void>()
  const release = deferred<void>()
  await scheduler.run({ engine, execute: async () => 'first answer' })
  engine.stop = async () => { stopping.resolve(); await release.promise; engine.running = false }
  const unloading = scheduler.releaseEngines()
  await stopping.promise
  let entered = false
  const answer = scheduler.run({ engine, label: 'Chat answer', execute: async ready => {
    entered = true
    return ready.isRunning() ? 'new answer' : 'engine not running'
  } })
  try {
    await new Promise<void>(resolve => setImmediate(resolve))
    expect(entered).toBe(false)
  } finally { release.resolve(); await unloading }
  expect(await answer).toBe('new answer')
  expect(engine.starts).toBe(2)
  await scheduler.stop()
})
