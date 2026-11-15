import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { AppDatabase } from './database'
import type { Engine, EngineScheduler, ModelWork } from './engine-scheduler'
import type { Job, JobStage, JobState, QueueState } from '../shared/jobs'
import { jobStageDirectoryName } from './job-stage-paths'

export interface StageContext {
  jobId: string
  notebookId: string
  input: unknown
  outputPaths: string[]
  /** Persistent stage folder; its path is also the stage output filename stem. */
  workDirectory: string
  signal: AbortSignal
  reportProgress(fraction: number, stepText?: string): void
  runEngine<E extends Engine, T>(work: ModelWork<E, T>): Promise<T>
  /** Atomically save a finished piece; an existing piece is reused on resume. */
  piece(name: string, make: () => Promise<Uint8Array>): Promise<string>
}

export interface JobType {
  type: string
  stages: { name: string; step: string; run(ctx: StageContext): Promise<StageOutput> }[]
}

export type StageOutput = { json: unknown } | { data: Uint8Array; extension: string }

interface JobsOptions {
  storageRoot: string
  scheduler: EngineScheduler
  types: JobType[]
  onStateChange?(job: Job): void
  onQueueChange?(state: QueueState): void
  notify?(notification: { title: string; body: string }): void
}

export function createJobs(database: AppDatabase, options: JobsOptions) {
  const types = new Map(options.types.map(type => [type.type, type]))
  let stopped = false
  let worker: Promise<void> | undefined
  let active: { id: string; controller: AbortController } | undefined
  let engineStop: Promise<void> | undefined
  let queuePaused = database.get("SELECT value FROM settings WHERE key = 'queue.paused'")?.value === 'true'
  const busyListeners = new Set<() => void>()
  const removals = new Map<string, ReturnType<typeof setTimeout>>()
  database.run("UPDATE jobs SET state = 'queued' WHERE state IN ('running', 'waiting')")
  // Undo is session-local. Finish removals left by an unclean exit before admitting work.
  for (const row of database.all('SELECT id FROM jobs WHERE removed = 1')) finalizeRemoval(String(row.id))

  function get(id: string): Job {
    const row = database.get('SELECT jobs.*, notebooks.title AS notebook_name FROM jobs JOIN notebooks ON notebooks.id = jobs.notebook_id WHERE jobs.id = ?', id)
    if (!row) throw new Error('Job not found')
    const stages: JobStage[] = database.all('SELECT * FROM job_stages WHERE job_id = ? ORDER BY sort_order', id).map(stage => ({
      name: String(stage.name), step: String(stage.step), state: stage.state as JobState,
      progress: stage.progress as number | null, outputPath: stage.output_path as string | null, error: stage.error as string | null,
      startedAt: stage.started_at as string | null, finishedAt: stage.finished_at as string | null,
    }))
    const index = stages.findIndex(stage => stage.state !== 'done')
    const current = stages[index < 0 ? stages.length - 1 : index]
    return { id, notebookId: String(row.notebook_id), notebookName: String(row.notebook_name), queueOrder: Number(row.queue_order), removed: Boolean(row.removed), type: String(row.type), title: String(row.title), input: JSON.parse(String(row.input)),
      state: row.state as JobState, error: row.error as string | null, stages, currentStage: current.name, step: current.step,
      stageIndex: index < 0 ? stages.length : index + 1, stageCount: stages.length, progress: current.progress }
  }

  function changed(id: string) {
    if (database.get("SELECT 1 FROM jobs WHERE state IN ('queued', 'running', 'waiting') AND removed = 0 LIMIT 1")) for (const listener of busyListeners) listener()
    options.onStateChange?.(get(id))
    options.onQueueChange?.({ paused: queuePaused })
  }

  function jobDirectory(id: string) {
    const root = resolve(options.storageRoot, 'Jobs')
    const directory = resolve(root, id)
    if (dirname(directory) !== root) throw new Error('Invalid job directory')
    return directory
  }

  function finalizeRemoval(id: string) {
    clearTimeout(removals.get(id))
    rmSync(jobDirectory(id), { recursive: true, force: true })
    database.run('DELETE FROM jobs WHERE id = ? AND removed = 1', id)
    removals.delete(id)
    options.onQueueChange?.({ paused: queuePaused })
  }

  function releaseEngines(): Promise<void> {
    const releasing = options.scheduler.releaseEngines()
    // Pause reports cleanup errors to its caller; the worker only needs an ordering barrier.
    const barrier = releasing.then(() => {}, () => {}).finally(() => {
      if (engineStop === barrier) engineStop = undefined
    })
    engineStop = barrier
    return releasing
  }

  async function drain() {
    while (!stopped && !queuePaused) {
      if (engineStop) await engineStop
      if (stopped || queuePaused) break
      const row = database.get("SELECT id FROM jobs WHERE state = 'queued' AND removed = 0 ORDER BY queue_order LIMIT 1")
      if (!row) break
      const job = get(String(row.id))
      const controller = new AbortController()
      active = { id: job.id, controller }
      database.run("UPDATE jobs SET state = 'running' WHERE id = ?", job.id)
      changed(job.id)
      try {
        const type = types.get(job.type)
        if (!type) throw new Error(`Job type ${job.type} is not registered`)
        const directory = jobDirectory(job.id)
        mkdirSync(directory, { recursive: true })
        const outputPaths: string[] = []
        let unfinished = false
        for (const [index, stage] of type.stages.entries()) {
          controller.signal.throwIfAborted()
          const saved = job.stages[index]
          if (!unfinished && saved.state === 'done' && saved.outputPath && existsSync(saved.outputPath)) {
            outputPaths.push(saved.outputPath)
            continue
          }
          if (!unfinished) database.run("UPDATE job_stages SET state = 'queued', progress = NULL, error = NULL, output_path = NULL, finished_at = NULL WHERE job_id = ? AND sort_order >= ?", job.id, index)
          unfinished = true
          if (stopped) return
          if (!/^[a-zA-Z0-9_-]+$/.test(stage.name)) throw new Error('Invalid stage filename')
          const workDirectory = join(directory, jobStageDirectoryName(index, stage.name))
          mkdirSync(workDirectory, { recursive: true })
          database.run("UPDATE job_stages SET state = 'running', started_at = COALESCE(started_at, ?), finished_at = NULL WHERE job_id = ? AND sort_order = ?", new Date().toISOString(), job.id, index)
          changed(job.id)
          const reportProgress = (fraction: number, stepText?: string) => {
            if (stopped || controller.signal.aborted) return
            if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) throw new TypeError('Progress must be between 0 and 1')
            database.run('UPDATE job_stages SET progress = ?, step = COALESCE(?, step) WHERE job_id = ? AND sort_order = ?', fraction, stepText ?? null, job.id, index)
            changed(job.id)
          }
          const result = await abortable(stage.run({ jobId: job.id, notebookId: job.notebookId, input: job.input, outputPaths: [...outputPaths], workDirectory, signal: controller.signal,
            reportProgress,
            piece: async (name, make) => {
              controller.signal.throwIfAborted()
              if (!/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(name)) throw new Error('Invalid piece filename')
              const path = join(workDirectory, name)
              if (!existsSync(path)) {
                const data = await make()
                controller.signal.throwIfAborted()
                writeFileSync(`${path}.tmp`, data)
                renameSync(`${path}.tmp`, path)
              }
              return path
            },
            runEngine: work => {
              controller.signal.throwIfAborted()
              return options.scheduler.run({ ...work,
                signal: controller.signal,
                execute: (engine, progress) => { controller.signal.throwIfAborted(); return abortable(work.execute(engine, progress), controller.signal) },
                onEvent: event => {
                  if (stopped || controller.signal.aborted) return
                  if (event.type === 'waiting' || event.type === 'loading' || event.type === 'running') {
                    const waiting = event.type === 'waiting'
                    database.run('UPDATE jobs SET state = ? WHERE id = ?', waiting ? 'waiting' : 'running', job.id)
                    database.run('UPDATE job_stages SET state = ?, step = ? WHERE job_id = ? AND sort_order = ?', waiting ? 'waiting' : 'running', waiting ? 'Waiting for the chat to finish' : stage.step, job.id, index)
                    changed(job.id)
                  }
                  if (event.type === 'progress') {
                    if (event.fraction !== undefined) reportProgress(event.fraction, event.message)
                    else { database.run('UPDATE job_stages SET step = ? WHERE job_id = ? AND sort_order = ?', event.message, job.id, index); changed(job.id) }
                  }
                  work.onEvent?.(event)
                },
              })
            },
          }), controller.signal)
          if (stopped || controller.signal.aborted) return
          const extension = 'json' in result ? 'json' : result.extension
          if (!/^[a-zA-Z0-9_-]+$/.test(stage.name) || !/^[a-zA-Z0-9]+$/.test(extension)) throw new Error('Invalid stage filename')
          const path = join(directory, `${String(index + 1).padStart(2, '0')}-${stage.name}.${extension}`)
          writeFileSync(`${path}.tmp`, 'json' in result ? JSON.stringify(result.json) : result.data)
          renameSync(`${path}.tmp`, path)
          database.run("UPDATE job_stages SET state = 'done', output_path = ?, finished_at = ? WHERE job_id = ? AND sort_order = ?", path, new Date().toISOString(), job.id, index)
          outputPaths.push(path)
          changed(job.id)
        }
        database.run("UPDATE jobs SET state = 'done' WHERE id = ?", job.id)
        changed(job.id)
        const notebook = database.get('SELECT title FROM notebooks WHERE id = ?', job.notebookId)
        // A notification failure must never turn a completed job into a failed job.
        try { options.notify?.({ title: `${job.title} is ready`, body: String(notebook?.title ?? '') }) } catch { /* The files and completion are already durable. */ }
      } catch (error) {
        if (stopped || controller.signal.aborted) continue
        const message = error instanceof Error ? error.message : String(error)
        database.run("UPDATE job_stages SET state = 'failed', error = ?, finished_at = ? WHERE job_id = ? AND state IN ('running', 'waiting')", message, new Date().toISOString(), job.id)
        database.run("UPDATE jobs SET state = 'failed', error = ? WHERE id = ?", message, job.id)
        changed(job.id)
      } finally {
        active = undefined
      }
    }
  }

  function schedule() {
    if (stopped || queuePaused || worker) return
    worker = Promise.resolve().then(drain).finally(() => {
      worker = undefined
      if (!stopped && !queuePaused && database.get("SELECT id FROM jobs WHERE state = 'queued' AND removed = 0 LIMIT 1")) schedule()
    })
  }

  schedule()

  function move(id: string, toIndex: number): Job {
    const job = get(id)
    if (!['queued', 'paused'].includes(job.state) || job.removed) throw new Error('Only queued or paused Jobs can be moved')
    const rows = database.all("SELECT id FROM jobs WHERE state IN ('queued', 'paused') AND removed = 0 ORDER BY queue_order")
    if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= rows.length) throw new TypeError('Queue index is invalid')
    const slots = database.all("SELECT queue_order FROM jobs WHERE state IN ('queued', 'paused') AND removed = 0 ORDER BY queue_order")
    rows.splice(rows.findIndex(row => row.id === id), 1)
    rows.splice(toIndex, 0, { id })
    database.transaction(() => rows.forEach((row, index) => database.run('UPDATE jobs SET queue_order = ? WHERE id = ?', Number(slots[index].queue_order), String(row.id))))
    rows.forEach(row => changed(String(row.id)))
    return get(id)
  }

  return {
    remove(id: string): void {
      const job = get(id)
      if (!['queued', 'paused'].includes(job.state) || job.removed) throw new Error('Only queued or paused Jobs can be removed')
      database.run('UPDATE jobs SET removed = 1 WHERE id = ?', id)
      removals.set(id, setTimeout(() => finalizeRemoval(id), 10000))
      changed(id)
    },
    undoRemove(id: string): Job {
      if (!removals.has(id)) throw new Error('Job removal can no longer be undone')
      clearTimeout(removals.get(id))
      removals.delete(id)
      database.run('UPDATE jobs SET removed = 0 WHERE id = ?', id)
      changed(id)
      schedule()
      return get(id)
    },
    queueState(): QueueState { return { paused: queuePaused } },
    async pauseQueue(): Promise<void> {
      queuePaused = true
      database.run("INSERT INTO settings (key, value) VALUES ('queue.paused', 'true') ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      if (active && ['running', 'waiting'].includes(get(active.id).state)) {
        const id = active.id
        database.run("UPDATE jobs SET state = 'queued', queue_order = (SELECT MIN(queue_order) - 1 FROM jobs) WHERE id = ?", id)
        database.run("UPDATE job_stages SET state = 'queued' WHERE job_id = ? AND state IN ('running', 'waiting')", id)
        active.controller.abort()
        changed(id)
      }
      options.onQueueChange?.({ paused: true })
      await (engineStop ?? releaseEngines())
    },
    resumeQueue(): void {
      queuePaused = false
      database.run("INSERT INTO settings (key, value) VALUES ('queue.paused', 'false') ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      options.onQueueChange?.({ paused: false })
      schedule()
    },
    async pause(id: string): Promise<Job> {
      const job = get(id)
      if (!['queued', 'running', 'waiting'].includes(job.state) || job.removed) throw new Error('Only active Jobs can be paused')
      database.run("UPDATE jobs SET state = 'paused' WHERE id = ?", id)
      database.run("UPDATE job_stages SET state = 'paused' WHERE job_id = ? AND state IN ('running', 'waiting')", id)
      if (active?.id === id) {
        active.controller.abort()
        await (engineStop ?? releaseEngines())
      }
      changed(id)
      schedule()
      return get(id)
    },
    resume(id: string): Job {
      const job = get(id)
      if (job.state !== 'paused' || job.removed) throw new Error('Only paused Jobs can be resumed')
      database.run("UPDATE jobs SET state = 'queued' WHERE id = ?", id)
      database.run("UPDATE job_stages SET state = 'queued' WHERE job_id = ? AND state = 'paused'", id)
      changed(id)
      schedule()
      return get(id)
    },
    move,
    runNext(id: string): Job { return move(id, 0) },
    listAll(): Job[] { return database.all("SELECT id FROM jobs WHERE state != 'cancelled' AND removed = 0 ORDER BY queue_order").map(row => get(String(row.id))) },
    isIdle(): boolean { return !active && !database.get("SELECT 1 FROM jobs WHERE state IN ('queued', 'running', 'waiting') AND removed = 0 LIMIT 1") },
    onBusy(listener: () => void): () => void { busyListeners.add(listener); return () => { busyListeners.delete(listener) } },
    enqueue(input: { notebookId: string; type: string; title: string; input: unknown }): Job {
      const type = types.get(input.type)
      if (!type?.stages.length) throw new Error('Unknown job type')
      const id = randomUUID()
      database.transaction(() => {
        database.run('INSERT INTO jobs (id, notebook_id, type, title, input, state, queue_order) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(queue_order), 0) + 1 FROM jobs))', id, input.notebookId, input.type, input.title, JSON.stringify(input.input), 'queued')
        for (const [index, stage] of type.stages.entries()) database.run('INSERT INTO job_stages (job_id, sort_order, name, step, state) VALUES (?, ?, ?, ?, ?)', id, index, stage.name, stage.step, 'queued')
      })
      schedule()
      changed(id)
      return get(id)
    },
    list(notebookId: string): Job[] {
      return database.all("SELECT id FROM jobs WHERE notebook_id = ? AND state != 'cancelled' AND removed = 0 ORDER BY rowid DESC", notebookId).map(row => get(String(row.id)))
    },
    retry(id: string): Job {
      if (get(id).state !== 'failed') throw new Error('Only failed jobs can be retried')
      database.run("UPDATE jobs SET state = 'queued', error = NULL WHERE id = ?", id)
      database.run("UPDATE job_stages SET state = 'queued', error = NULL, progress = NULL WHERE job_id = ? AND state != 'done'", id)
      schedule()
      changed(id)
      return get(id)
    },
    async cancel(id: string): Promise<void> {
      const job = get(id)
      if (!['queued', 'running', 'waiting'].includes(job.state) || job.removed) throw new Error('Only active jobs can be cancelled')
      database.transaction(() => {
        database.run("UPDATE jobs SET state = 'cancelled' WHERE id = ?", id)
        database.run("UPDATE job_stages SET state = 'cancelled' WHERE job_id = ? AND state != 'done'", id)
      })
      if (active?.id === id) active.controller.abort()
      rmSync(jobDirectory(id), { recursive: true, force: true })
      changed(id)
      schedule()
    },
    async idle() { while (worker) await worker },
    async stop() {
      stopped = true
      active?.controller.abort()
      await worker
      if (engineStop) await engineStop
      for (const id of removals.keys()) finalizeRemoval(id)
    },
  }
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
    if (signal.aborted) abort()
  })
}

export type Jobs = ReturnType<typeof createJobs>
