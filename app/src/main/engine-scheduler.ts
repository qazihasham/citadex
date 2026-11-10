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
  execute(engine: E, progress: (message: string, fraction?: number) => void): Promise<T>
  onEvent?(event: EngineEvent): void
}

export class EngineScheduler {
  isIdle(): boolean { return this.tails.size === 0 }
  private busyListeners = new Set<() => void>()
  onBusy(listener: () => void): () => void { this.busyListeners.add(listener); return () => { this.busyListeners.delete(listener) } }
  private resident: Engine | undefined
  private tails = new Map<Engine | 'gpu', Promise<void>>()
  private cpuEngines = new Set<Engine>()
  private failedEngines = new Set<Engine>()
  private stopping = false

  run<E extends Engine, T>(work: ModelWork<E, T>): Promise<T> {
    if (this.stopping) return Promise.reject(new Error('Engine scheduler is stopping'))
    const lane = work.engine.device === 'gpu' ? 'gpu' : work.engine
    const previous = this.tails.get(lane)
    if (previous) work.onEvent?.({ type: 'waiting', engineId: work.engine.id })
    const result = (previous ?? Promise.resolve()).then(() => this.perform(work))
    const tail = result.then(() => {}, () => {}).finally(() => {
      if (this.tails.get(lane) === tail) this.tails.delete(lane)
    })
    this.tails.set(lane, tail)
    for (const listener of this.busyListeners) listener()
    return result
  }

  private async perform<E extends Engine, T>(work: ModelWork<E, T>): Promise<T> {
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

  async stop(): Promise<void> {
    this.stopping = true
    await Promise.all(this.tails.values())
    const engines = [...this.cpuEngines, ...(this.resident ? [this.resident] : [])]
    const results = await Promise.allSettled(engines.map((engine) => engine.stop()))
    const failures = results.filter((result) => result.status === 'rejected')
    if (failures.length) throw new AggregateError(failures.map((result) => result.reason), 'Could not stop engines')
  }
}
