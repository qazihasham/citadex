import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { AppDatabase } from './database'
import type { Engine, EngineScheduler, ModelWork } from './engine-scheduler'
import type { Job, JobStage, JobState } from '../shared/jobs'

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
  notify?(notification: { title: string; body: string }): void
}

export function createJobs(database: AppDatabase, options: JobsOptions) {
  const types = new Map(options.types.map(type => [type.type, type]))
  let stopped = false
  let worker: Promise<void> | undefined
  let active: { id: string; controller: AbortController } | undefined
  const busyListeners = new Set<() => void>()
  database.run("UPDATE jobs SET state = 'queued' WHERE state IN ('running', 'waiting')")

  function get(id: string): Job {
    const row = database.get('SELECT * FROM jobs WHERE id = ?', id)
    if (!row) throw new Error('Job not found')
    const stages: JobStage[] = database.all('SELECT * FROM job_stages WHERE job_id = ? ORDER BY sort_order', id).map(stage => ({
      name: String(stage.name), step: String(stage.step), state: stage.state as JobState,
      progress: stage.progress as number | null, outputPath: stage.output_path as string | null, error: stage.error as string | null,
    }))
    const index = stages.findIndex(stage => stage.state !== 'done')
    const current = stages[index < 0 ? stages.length - 1 : index]
    return { id, notebookId: String(row.notebook_id), type: String(row.type), title: String(row.title), input: JSON.parse(String(row.input)),
      state: row.state as JobState, error: row.error as string | null, stages, currentStage: current.name, step: current.step,
      stageIndex: index < 0 ? stages.length : index + 1, stageCount: stages.length, progress: current.progress }
  }

  function changed(id: string) {
    if (database.get("SELECT 1 FROM jobs WHERE state IN ('queued', 'running', 'waiting') LIMIT 1")) for (const listener of busyListeners) listener()
    options.onStateChange?.(get(id))
  }

  function jobDirectory(id: string) {
    const root = resolve(options.storageRoot, 'Jobs')
    const directory = resolve(root, id)
    if (dirname(directory) !== root) throw new Error('Invalid job directory')
    return directory
  }

  async function drain() {
    while (!stopped) {
      const row = database.get("SELECT id FROM jobs WHERE state = 'queued' ORDER BY rowid LIMIT 1")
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
          const saved = job.stages[index]
          if (!unfinished && saved.state === 'done' && saved.outputPath && existsSync(saved.outputPath)) {
            outputPaths.push(saved.outputPath)
            continue
          }
          if (!unfinished) database.run("UPDATE job_stages SET state = 'queued', progress = NULL, error = NULL, output_path = NULL WHERE job_id = ? AND sort_order >= ?", job.id, index)
          unfinished = true
          if (stopped) return
          if (!/^[a-zA-Z0-9_-]+$/.test(stage.name)) throw new Error('Invalid stage filename')
          const workDirectory = join(directory, `${String(index + 1).padStart(2, '0')}-${stage.name}`)
          mkdirSync(workDirectory, { recursive: true })
          database.run("UPDATE job_stages SET state = 'running' WHERE job_id = ? AND sort_order = ?", job.id, index)
          changed(job.id)
          const reportProgress = (fraction: number, stepText?: string) => {
            if (stopped || controller.signal.aborted) return
            if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) throw new TypeError('Progress must be between 0 and 1')
            database.run('UPDATE job_stages SET progress = ?, step = COALESCE(?, step) WHERE job_id = ? AND sort_order = ?', fraction, stepText ?? null, job.id, index)
            changed(job.id)
          }
          const result = await abortable(stage.run({ jobId: job.id, notebookId: job.notebookId, input: job.input, outputPaths: [...outputPaths], workDirectory, signal: controller.signal,
            reportProgress,
            runEngine: work => {
              controller.signal.throwIfAborted()
              return options.scheduler.run({ ...work,
                execute: (engine, progress) => { controller.signal.throwIfAborted(); return work.execute(engine, progress) },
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
          database.run("UPDATE job_stages SET state = 'done', output_path = ? WHERE job_id = ? AND sort_order = ?", path, job.id, index)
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
        database.run("UPDATE job_stages SET state = 'failed', error = ? WHERE job_id = ? AND state = 'running'", message, job.id)
        database.run("UPDATE jobs SET state = 'failed', error = ? WHERE id = ?", message, job.id)
        changed(job.id)
      } finally {
        active = undefined
      }
    }
  }

  function schedule() {
    if (stopped || worker) return
    worker = Promise.resolve().then(drain).finally(() => {
      worker = undefined
      if (!stopped && database.get("SELECT id FROM jobs WHERE state = 'queued' LIMIT 1")) schedule()
    })
  }

  schedule()

  return {
    isIdle(): boolean { return !active && !database.get("SELECT 1 FROM jobs WHERE state IN ('queued', 'running', 'waiting') LIMIT 1") },
    onBusy(listener: () => void): () => void { busyListeners.add(listener); return () => { busyListeners.delete(listener) } },
    enqueue(input: { notebookId: string; type: string; title: string; input: unknown }): Job {
      const type = types.get(input.type)
      if (!type?.stages.length) throw new Error('Unknown job type')
      const id = randomUUID()
      database.transaction(() => {
        database.run('INSERT INTO jobs (id, notebook_id, type, title, input, state) VALUES (?, ?, ?, ?, ?, ?)', id, input.notebookId, input.type, input.title, JSON.stringify(input.input), 'queued')
        for (const [index, stage] of type.stages.entries()) database.run('INSERT INTO job_stages (job_id, sort_order, name, step, state) VALUES (?, ?, ?, ?, ?)', id, index, stage.name, stage.step, 'queued')
      })
      schedule()
      changed(id)
      return get(id)
    },
    list(notebookId: string): Job[] {
      return database.all("SELECT id FROM jobs WHERE notebook_id = ? AND state != 'cancelled' ORDER BY rowid DESC", notebookId).map(row => get(String(row.id)))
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
      if (!['queued', 'running', 'waiting'].includes(job.state)) throw new Error('Only active jobs can be cancelled')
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
    async stop() { stopped = true; active?.controller.abort(); await worker },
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
