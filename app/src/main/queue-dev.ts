import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { parseArgs } from 'node:util'
import { openDatabase, type AppDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { jobStageDirectoryName } from './job-stage-paths'
import { createJobs, type JobType } from './jobs'
import type { Job } from '../shared/jobs'
import type { VideoRenderManifest } from '../shared/video-render'
import { createDevVideoJob, parseVideoDevArgs, type DevVideoArgs } from './video-dev'

const usage = 'Usage: npm run queue:dev -- --notebook <id> --sources <id,id> [--minutes 2] [--pause-at narration-audio] [--pause-after 20] [--resume-after 5] [--grounding on|off]'

/** GPU memory counts as back to idle at this many MiB above the idle reading, so the desktop's own use does not count against the engines. */
export const IDLE_MARGIN_MIB = 300
const IDLE_SAMPLES = 5
const RECOVERY_TIMEOUT_SECONDS = 30

export type QueueDevArgs = { video: DevVideoArgs; pauseAt: string; pauseAfterSeconds: number; resumeAfterSeconds: number }

/** One Video Job (render on, save off) through the real Queue; the Video options are video:dev's, so its checks apply here too. */
export function parseQueueDevArgs(arguments_: string[]): QueueDevArgs {
  try {
    const { values } = parseArgs({ args: arguments_, options: {
      notebook: { type: 'string' }, sources: { type: 'string' }, minutes: { type: 'string' }, grounding: { type: 'string' },
      'pause-at': { type: 'string' }, 'pause-after': { type: 'string' }, 'resume-after': { type: 'string' },
    } })
    const seconds = (name: 'pause-after' | 'resume-after', fallback: number) => {
      const text = values[name]
      const value = text === undefined ? fallback : Number(text)
      if ((text !== undefined && !text.trim()) || !Number.isFinite(value) || value < 0) throw new Error(usage)
      return value
    }
    const pauseAt = values['pause-at'] ?? 'narration-audio'
    if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(pauseAt) || !values.notebook || !values.sources) throw new Error(usage)
    const video = parseVideoDevArgs(['--notebook', values.notebook, '--sources', values.sources, '--minutes', values.minutes ?? '2', '--render', 'on',
      ...(values.grounding === undefined ? [] : ['--grounding', values.grounding])])
    if (video.list) throw new Error(usage)
    return { video, pauseAt, pauseAfterSeconds: seconds('pause-after', 20), resumeAfterSeconds: seconds('resume-after', 5) }
  } catch { throw new Error(usage) }
}

export function medianMib(samples: number[]): number {
  if (!samples.length) throw new Error('No GPU samples')
  const sorted = [...samples].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export type GpuSample = { seconds: number; mib: number }

/** The time of the first sample at or below idle plus the margin, or undefined when there is none. */
export function backToIdleSeconds(samples: GpuSample[], idleMib: number): number | undefined {
  return samples.find(sample => sample.mib <= idleMib + IDLE_MARGIN_MIB)?.seconds
}

export type GpuRecovery = { idleMib: number; peakMib: number; backSeconds?: number; samples: GpuSample[]; startedAt: number }

export function gpuRecoveryLine(recovery: GpuRecovery, timeoutSeconds = RECOVERY_TIMEOUT_SECONDS): string {
  const numbers = `(idle ${recovery.idleMib} MiB, peak ${recovery.peakMib} MiB)`
  return recovery.backSeconds === undefined
    ? `Pause queue: GPU not back to idle after ${timeoutSeconds} s ${numbers}`
    : `Pause queue: GPU back to idle in ${recovery.backSeconds.toFixed(1)} s ${numbers}`
}

export interface GpuRecoveryOptions {
  idleMib: number
  readGpu(): Promise<number>
  /** Pause queue. It is started after the first sample and not waited for, so the samples cover the time it takes. */
  pause(): Promise<void>
  now(): number
  sleep(milliseconds: number): Promise<void>
  intervalMs?: number
  timeoutMs?: number
}

/** Presses Pause queue and samples GPU memory every interval, from the press until it is back to idle or the timeout passes. */
export async function measureGpuRecovery(options: GpuRecoveryOptions): Promise<GpuRecovery> {
  const interval = options.intervalMs ?? 250
  const timeout = options.timeoutMs ?? RECOVERY_TIMEOUT_SECONDS * 1000
  const startedAt = options.now()
  const samples: GpuSample[] = []
  const sample = async () => { const mib = await options.readGpu(); samples.push({ seconds: (options.now() - startedAt) / 1000, mib }) }
  await sample()
  let pauseError: { error: unknown } | undefined
  const pausing = options.pause().then(() => {}, error => { pauseError = { error } })
  while (backToIdleSeconds(samples, options.idleMib) === undefined && options.now() - startedAt < timeout) {
    await options.sleep(interval)
    await sample()
  }
  await pausing
  if (pauseError) throw pauseError.error
  return { idleMib: options.idleMib, peakMib: Math.max(...samples.map(item => item.mib)), backSeconds: backToIdleSeconds(samples, options.idleMib), samples, startedAt }
}

/** The pieces saved before the pause, how many of them were written again afterwards, and how many are new. Keys are piece names, values are modified times. */
export function reuseReport(before: Map<string, number>, after: Map<string, number>): { saved: number; rewritten: number; added: number } {
  const rewritten = [...before].filter(([name, modified]) => after.get(name) !== modified).length
  return { saved: before.size, rewritten, added: [...after.keys()].filter(name => !before.has(name)).length }
}

/**
 * A backup of the app database for the run to work on, so the owner's Queue, settings and Notebooks are never written.
 * The source is opened read-only and the destination must be a new file.
 */
export async function copyDatabase(sourcePath: string, copyPath: string): Promise<void> {
  if (resolve(sourcePath).toLowerCase() === resolve(copyPath).toLowerCase()) throw new Error('The working copy must not be the app database')
  if (existsSync(copyPath)) throw new Error(`${copyPath} already exists`)
  if (!existsSync(sourcePath)) throw new Error(`App database not found at ${sourcePath}`)
  const source = new DatabaseSync(sourcePath, { readOnly: true })
  try { await backup(source, copyPath) } finally { source.close() }
}

/** The copy starts with an empty Queue that is not paused, so work waiting in the owner's Queue never runs and only the one Job does. */
function prepareCopy(database: AppDatabase): void {
  database.run('DELETE FROM jobs')
  database.run("INSERT INTO settings (key, value) VALUES ('queue.paused', 'false') ON CONFLICT(key) DO UPDATE SET value = excluded.value")
}

type Snapshot = { outputs: Map<string, number>; pieces: Map<string, number> }

/** What is on disk for a Job: each finished stage's output file and every narration WAV, with modified times. */
function takeSnapshot(job: Job, directory: string): Snapshot {
  const snapshot: Snapshot = { outputs: new Map(), pieces: new Map() }
  for (const [index, stage] of job.stages.entries()) {
    if (stage.outputPath && existsSync(stage.outputPath)) snapshot.outputs.set(stage.name, statSync(stage.outputPath).mtimeMs)
    const work = join(directory, jobStageDirectoryName(index, stage.name))
    if (!existsSync(work)) continue
    for (const entry of readdirSync(work, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.wav')) snapshot.pieces.set(`${stage.name}/${entry.name}`, statSync(join(work, entry.name)).mtimeMs)
    }
  }
  return snapshot
}

export interface QueueDevDeps {
  /** The app database. It is only copied. */
  databasePath: string
  readGpu(): Promise<number>
  sleep(milliseconds: number): Promise<void>
  now(): number
  sampleIntervalMs?: number
  createJob(database: AppDatabase, scheduler: EngineScheduler): { type: JobType; input: unknown; storageRoot: string }
  log(line: string): void
}

export type QueueDevResult = {
  jobId: string
  pause: GpuRecovery
  stages: { name: string; state: string; output: 'kept' | 'rewritten after the pause' | 'made after the pause' | 'none' }[]
  pieces: { saved: number; rewritten: number; added: number }
  video?: string
}

export async function runQueueDevJob(args: QueueDevArgs, deps: QueueDevDeps): Promise<QueueDevResult> {
  const temporary = mkdtempSync(join(tmpdir(), 'citadex-queue-dev-'))
  let database: AppDatabase | undefined
  let scheduler: EngineScheduler | undefined
  let jobs: ReturnType<typeof createJobs> | undefined
  try {
    const copyPath = join(temporary, 'citadex.db')
    await copyDatabase(deps.databasePath, copyPath)
    database = openDatabase(copyPath)
    prepareCopy(database)
    scheduler = new EngineScheduler()
    const { type, input, storageRoot } = deps.createJob(database, scheduler)
    const pauseIndex = type.stages.findIndex(stage => stage.name === args.pauseAt)
    if (pauseIndex < 0) throw new Error(`The ${type.type} Job has no stage "${args.pauseAt}" (stages: ${type.stages.map(stage => stage.name).join(', ')})`)

    const idleSamples: number[] = []
    for (let index = 0; index < IDLE_SAMPLES; index++) {
      if (index) await deps.sleep(deps.sampleIntervalMs ?? 250)
      idleSamples.push(await deps.readGpu())
    }
    const idleMib = medianMib(idleSamples)
    deps.log(`GPU idle: ${idleMib} MiB`)

    let jobId = ''
    const states = new Map<string, string>()
    let stageRunning!: () => void
    const reachedStage = new Promise<void>(resolve => { stageRunning = resolve })
    let ended!: (job: Job) => void
    const finished = new Promise<Job>(resolve => { ended = resolve })
    jobs = createJobs(database, { storageRoot, scheduler, types: [type], onStateChange: job => {
      jobId = job.id
      for (const stage of job.stages) {
        if (states.get(stage.name) === stage.state) continue
        states.set(stage.name, stage.state)
        deps.log(`${stage.name}: ${stage.state}`)
      }
      if (job.stages[pauseIndex].state === 'running') stageRunning()
      if (['done', 'failed', 'cancelled'].includes(job.state)) ended(job)
    } })
    const queued = jobs.enqueue({ notebookId: args.video.notebookId, type: type.type, title: 'Video', input })
    jobId = queued.id
    const directory = join(storageRoot, 'Jobs', jobId)
    const endedEarly = (job: Job) => new Error(`The Job ended (${job.state}${job.error ? `: ${job.error}` : ''}) before the pause at ${args.pauseAt} after ${args.pauseAfterSeconds} s`)

    await Promise.race([reachedStage, finished.then(job => { throw endedEarly(job) })])
    await Promise.race([deps.sleep(args.pauseAfterSeconds * 1000), finished.then(job => { throw endedEarly(job) })])

    const queue = jobs
    const current = () => queue.listAll().find(job => job.id === jobId)!
    const pause = await measureGpuRecovery({ idleMib, readGpu: deps.readGpu, pause: () => queue.pauseQueue(), now: deps.now, sleep: deps.sleep,
      intervalMs: deps.sampleIntervalMs, timeoutMs: RECOVERY_TIMEOUT_SECONDS * 1000 })
    deps.log(gpuRecoveryLine(pause))
    if (pause.peakMib <= idleMib + IDLE_MARGIN_MIB) deps.log(`Warning: GPU memory never rose above idle + ${IDLE_MARGIN_MIB} MiB, so ${args.pauseAt} may not have been using the GPU`)
    // Resuming earlier would load the engines again while the measurement is still running.
    const wait = pause.startedAt + args.resumeAfterSeconds * 1000 - deps.now()
    if (wait > 0) await deps.sleep(wait)
    const before = takeSnapshot(current(), directory)
    jobs.resumeQueue()
    const final = await finished
    if (final.state !== 'done') throw new Error(`The Job ended ${final.state} after resume${final.error ? `: ${final.error}` : ''}`)

    const after = takeSnapshot(current(), directory)
    const stages = final.stages.map(stage => {
      const had = before.outputs.get(stage.name)
      const now = after.outputs.get(stage.name)
      const output: QueueDevResult['stages'][number]['output'] = now === undefined ? 'none' : had === undefined ? 'made after the pause' : had === now ? 'kept' : 'rewritten after the pause'
      return { name: stage.name, state: stage.state, output }
    })
    const pieces = reuseReport(before.pieces, after.pieces)
    const renderIndex = final.stages.findIndex(stage => stage.name === 'render')
    const renderOutput = renderIndex < 0 ? undefined : final.stages[renderIndex].outputPath
    const video = renderOutput ? join(directory, jobStageDirectoryName(renderIndex, 'render'), (JSON.parse(readFileSync(renderOutput, 'utf8')) as VideoRenderManifest).file) : undefined
    deps.log(`Job ${jobId}`)
    for (const [index, stage] of stages.entries()) deps.log(`  ${index + 1}. ${stage.name}: ${stage.state} · output ${stage.output === 'kept' ? 'kept from before the pause' : stage.output}`)
    deps.log(`Narration pieces: ${pieces.saved} saved before the pause, ${pieces.rewritten} rewritten, ${pieces.added} recorded after resume`)
    if (video) deps.log(`Video: ${video}`)
    return { jobId, pause, stages, pieces, video }
  } finally {
    try { await jobs?.stop() } finally {
      try { await scheduler?.stop() } finally {
        database?.close()
        rmSync(temporary, { recursive: true, force: true })
      }
    }
  }
}

/** Used GPU memory in MiB, from the first GPU nvidia-smi lists. */
function readNvidiaSmi(): Promise<number> {
  return new Promise((resolvePromise, reject) => {
    execFile('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { windowsHide: true }, (error, stdout) => {
      const value = Number.parseInt(stdout.split(/\r?\n/)[0] ?? '', 10)
      if (error || !Number.isFinite(value)) reject(new Error(`nvidia-smi gave no GPU memory reading${error ? `: ${error.message}` : ''}`))
      else resolvePromise(value)
    })
  })
}

export async function runQueueDev(arguments_: string[]): Promise<QueueDevResult> {
  const args = parseQueueDevArgs(arguments_)
  if (!process.env.APPDATA && !process.env.CITADEX_DATABASE_PATH) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  return runQueueDevJob(args, {
    databasePath: process.env.CITADEX_DATABASE_PATH ?? join(process.env.APPDATA!, 'citadex-notebook', 'citadex.db'),
    readGpu: readNvidiaSmi,
    sleep: milliseconds => new Promise(resolvePromise => setTimeout(resolvePromise, milliseconds)),
    now: () => Date.now(),
    createJob: (database, scheduler) => createDevVideoJob(args.video, { database, scheduler }),
    log: line => console.log(line),
  })
}
