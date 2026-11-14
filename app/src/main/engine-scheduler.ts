/** Main-process boundary for out-of-process model adapters. */
export interface Engine {
  readonly id: string
  readonly device: 'gpu' | 'cpu'
  isRunning(): boolean
  start(): Promise<void>
  /** Must resolve only after the process has exited and released its resources. */
  stop(): Promise<void>
}

export type EngineEvent =
  | { type: 'waiting' | 'loading' | 'running' | 'completed' | 'failed'; engineId: string }
  | { type: 'progress'; engineId: string; message: string; fraction?: number }

export interface ModelWork<E extends Engine, T> {
  engine: E
  label?: string
  signal?: AbortSignal
  execute(engine: E, progress: (message: string, fraction?: number) => void): Promise<T>
  onEvent?(event: EngineEvent): void
}

export class EngineScheduler {
  constructor(private readonly log?: (line: string) => void) {}
  isIdle(): boolean { return this.tails.size === 0 }
  private busyListeners = new Set<() => void>()
  onBusy(listener: () => void): () => void { this.busyListeners.add(listener); return () => { this.busyListeners.delete(listener) } }
  private resident: Engine | undefined
  private tails = new Map<Engine | 'gpu', Promise<void>>()
  private cpuEngines = new Set<Engine>()
  private failedEngines = new Set<Engine>()
  private stopping = false
  private interrupting = false
  private sequence = 0

  run<E extends Engine, T>(work: ModelWork<E, T>): Promise<T> {
    if (this.stopping) return Promise.reject(new Error('Engine scheduler is stopping'))
    const lane = work.engine.device === 'gpu' ? 'gpu' : work.engine
    const requestId = ++this.sequence
    const requestedAt = Date.now()
    const trace = (event: string) => this.log?.(JSON.stringify({
      timestamp: new Date().toISOString(), component: 'scheduler', event, requestId,
      lane: work.engine.device === 'gpu' ? 'gpu' : `cpu:${work.engine.id}`,
      engineId: work.engine.id, label: work.label, elapsedMs: Date.now() - requestedAt,
    }))
    trace('requested')
    const previous = this.tails.get(lane)
    if (previous) { trace('waiting'); work.onEvent?.({ type: 'waiting', engineId: work.engine.id }) }
    const result = (previous ?? Promise.resolve()).then(async () => {
      trace('acquired')
      try {
        return await this.perform({ ...work, onEvent: event => {
          if (event.type !== 'progress') trace(event.type)
          work.onEvent?.(event)
        } })
      } finally { trace('released') }
    })
    const tail = result.then(() => {}, () => {}).finally(() => {
      if (this.tails.get(lane) === tail) this.tails.delete(lane)
    })
    this.tails.set(lane, tail)
    for (const listener of this.busyListeners) listener()
    return result
  }

  private async perform<E extends Engine, T>(work: ModelWork<E, T>): Promise<T> {
    work.signal?.throwIfAborted()
    if (this.interrupting) throw new Error('Engine scheduler is stopping')
    const { engine, onEvent } = work
    if (engine.device === 'gpu') {
      if (this.resident !== engine) {
        await this.resident?.stop()
        this.resident = engine
      }
    } else {
      this.cpuEngines.add(engine)
    }
    if (this.failedEngines.has(engine)) {
      await engine.stop()
      this.failedEngines.delete(engine)
    }
    try {
      if (!engine.isRunning()) {
        onEvent?.({ type: 'loading', engineId: engine.id })
        await engine.start()
      }
      onEvent?.({ type: 'running', engineId: engine.id })
      const result = await work.execute(engine, (message, fraction) => {
        onEvent?.({ type: 'progress', engineId: engine.id, message, fraction })
      })
      onEvent?.({ type: 'completed', engineId: engine.id })
      return result
    } catch (error) {
      this.failedEngines.add(engine)
      onEvent?.({ type: 'failed', engineId: engine.id })
      try {
        await engine.stop()
        this.failedEngines.delete(engine)
      } catch (stopError) {
        throw new AggregateError([error, stopError], 'Engine work and cleanup failed', { cause: stopError })
      }
      throw error
    }
  }

  /** Unload at an idle boundary. New requests wait for unloading instead of being rejected. */
  async releaseEngines(): Promise<void> {
    while (this.tails.size) await Promise.all(this.tails.values())
    const engines = [...this.cpuEngines, ...(this.resident ? [this.resident] : [])]
    const lanes: (Engine | 'gpu')[] = ['gpu', ...this.cpuEngines]
    const result = Promise.resolve().then(async () => {
      const results = await Promise.allSettled(engines.map(engine => engine.stop()))
      const failures: unknown[] = []
      results.forEach((stopped, index) => {
        const engine = engines[index]
        if (stopped.status === 'rejected') {
          failures.push(stopped.reason)
          this.failedEngines.add(engine)
        } else {
          this.failedEngines.delete(engine)
          this.cpuEngines.delete(engine)
          if (this.resident === engine) this.resident = undefined
        }
      })
      if (failures.length) throw new AggregateError(failures, 'Could not stop engines')
    })
    const tail = result.then(() => {}, () => {}).finally(() => {
      for (const lane of lanes) if (this.tails.get(lane) === tail) this.tails.delete(lane)
    })
    for (const lane of lanes) this.tails.set(lane, tail)
    await result
  }

  async stop(options?: { interrupt: boolean }): Promise<void> {
    this.stopping = true
    const interrupt = options?.interrupt ?? false
    this.interrupting = interrupt
    const failures: unknown[] = []
    const stopEngines = async () => {
      const engines = [...this.cpuEngines, ...(this.resident ? [this.resident] : [])]
      const results = await Promise.allSettled(engines.map(engine => engine.stop()))
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          failures.push(result.reason)
          this.failedEngines.add(engines[index])
        } else this.failedEngines.delete(engines[index])
      })
    }
    try {
      if (interrupt) await stopEngines()
      await Promise.all(this.tails.values())
      await stopEngines()
      if (failures.length) throw new AggregateError(failures, 'Could not stop engines')
      if (interrupt) {
        this.resident = undefined
        this.cpuEngines.clear()
      }
    } finally {
      if (interrupt) {
        this.interrupting = false
        this.stopping = false
      }
    }
  }
}
