import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import type { JobType } from './jobs'
import { backToIdleSeconds, copyDatabase, gpuRecoveryLine, measureGpuRecovery, medianMib, parseQueueDevArgs, reuseReport, runQueueDevJob, type GpuRecovery } from './queue-dev'

vi.mock('./video-render-dev', () => ({ devRenderDeps: () => ({ renderer: { render: vi.fn() }, figureFiles: () => ({}) }) }))

const usage = 'Usage: npm run queue:dev'
const folders: string[] = []
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }) })
function folder() { const path = mkdtempSync(join(tmpdir(), 'queue-dev-test-')); folders.push(path); return path }

test('Queue dev takes a Notebook and Sources, and defaults to a 2 minute video paused 20 s into narration, resumed 5 s later', () => {
  expect(parseQueueDevArgs(['--notebook', 'n', '--sources', 'a,b'])).toMatchObject({
    video: { notebookId: 'n', sourceIds: ['a', 'b'], lengthMinutes: 2, audio: true, render: true, save: false },
    pauseAt: 'narration-audio', pauseAfterSeconds: 20, resumeAfterSeconds: 5,
  })
  expect(parseQueueDevArgs(['--notebook', 'n', '--sources', 'a'])).not.toHaveProperty('video.grounding')
  expect(parseQueueDevArgs(['--notebook', ' n ', '--sources', 'a', '--minutes', '5', '--pause-at', 'render', '--pause-after', '1.5', '--resume-after', '0', '--grounding', 'on'])).toMatchObject({
    video: { notebookId: 'n', lengthMinutes: 5, grounding: true }, pauseAt: 'render', pauseAfterSeconds: 1.5, resumeAfterSeconds: 0,
  })
})

test('Queue dev rejects a missing Notebook or Sources, bad numbers, a bad stage name and options it does not have', () => {
  const base = ['--notebook', 'n', '--sources', 'a']
  for (const bad of [[], ['--notebook', 'n'], ['--sources', 'a'], [...base, '--minutes', '0'], [...base, '--pause-after', '-1'], [...base, '--pause-after', ''],
    [...base, '--pause-after', 'soon'], [...base, '--resume-after', 'NaN'], [...base, '--pause-at', ''], [...base, '--pause-at', '../x'],
    [...base, '--grounding', 'maybe'], [...base, '--list'], [...base, '--render', 'off'], [...base, '--audio', 'off'], [...base, '--save', 'on']]) {
    expect(() => parseQueueDevArgs(bad)).toThrow(usage)
  }
})

test('Idle GPU memory is the median of the samples', () => {
  expect(medianMib([1200, 1000, 1100, 5000, 1050])).toBe(1100)
  expect(medianMib([1000, 2000])).toBe(1500)
  expect(() => medianMib([])).toThrow()
})

test('GPU is back to idle at the first sample at or below idle plus 300 MiB', () => {
  const samples = [{ seconds: 0, mib: 9000 }, { seconds: 0.25, mib: 4000 }, { seconds: 0.5, mib: 1301 }, { seconds: 0.75, mib: 1300 }, { seconds: 1, mib: 1000 }]
  expect(backToIdleSeconds(samples, 1000)).toBe(0.75)
  expect(backToIdleSeconds(samples.slice(0, 3), 1000)).toBeUndefined()
  expect(backToIdleSeconds([], 1000)).toBeUndefined()
})

test('The Pause queue line reports the time, idle and peak, or that the GPU never got back', () => {
  const recovery: GpuRecovery = { idleMib: 1000, peakMib: 9000, backSeconds: 3.456, samples: [], startedAt: 0 }
  expect(gpuRecoveryLine(recovery, 30)).toBe('Pause queue: GPU back to idle in 3.5 s (idle 1000 MiB, peak 9000 MiB)')
  expect(gpuRecoveryLine({ ...recovery, backSeconds: undefined }, 30)).toBe('Pause queue: GPU not back to idle after 30 s (idle 1000 MiB, peak 9000 MiB)')
})

test('Measuring recovery samples every interval from the pause, and stops at the first sample back to idle', async () => {
  let clock = 1_000
  const readings = [9000, 8000, 4000, 1100, 900]
  const reads: number[] = []
  const recovery = await measureGpuRecovery({
    idleMib: 1000, intervalMs: 250, timeoutMs: 30_000, now: () => clock, sleep: async ms => { clock += ms },
    readGpu: async () => { reads.push(clock); return readings.shift()! }, pause: async () => {},
  })
  expect(reads).toEqual([1000, 1250, 1500, 1750])
  expect(recovery).toMatchObject({ idleMib: 1000, peakMib: 9000, backSeconds: 0.75, startedAt: 1000 })
})

test('Measuring recovery gives up after the timeout when the GPU never comes back', async () => {
  let clock = 0
  const recovery = await measureGpuRecovery({
    idleMib: 1000, intervalMs: 250, timeoutMs: 1000, now: () => clock, sleep: async ms => { clock += ms }, readGpu: async () => 6000, pause: async () => {},
  })
  expect(recovery.backSeconds).toBeUndefined()
  expect(recovery.peakMib).toBe(6000)
  expect(recovery.samples.at(-1)!.seconds).toBeGreaterThanOrEqual(1)
  expect(recovery.samples.length).toBeLessThan(10)
})

test('Measuring recovery starts the pause without waiting for it, and passes on a pause that fails', async () => {
  let release!: () => void
  const events: string[] = []
  let clock = 0
  const done = measureGpuRecovery({
    idleMib: 1000, intervalMs: 250, timeoutMs: 30_000, now: () => clock, sleep: async ms => { clock += ms },
    readGpu: async () => { events.push('read'); return clock > 500 ? 1000 : 5000 },
    pause: () => new Promise<void>(resolve => { events.push('pause'); release = () => { events.push('paused'); resolve() } }),
  })
  await vi.waitFor(() => expect(events).toContain('read'))
  await vi.waitFor(() => expect(events.filter(event => event === 'read').length).toBeGreaterThan(2))
  release()
  expect((await done).backSeconds).toBeDefined()
  expect(events.indexOf('pause')).toBeLessThan(events.lastIndexOf('read'))
  await expect(measureGpuRecovery({ idleMib: 1, intervalMs: 1, timeoutMs: 10, now: () => 0, sleep: async () => {}, readGpu: async () => 1, pause: async () => { throw new Error('stop failed') } })).rejects.toThrow('stop failed')
})

test('Reuse counts the pieces saved before the pause and those written again after it', () => {
  const before = new Map([['a.wav', 10], ['b.wav', 20], ['c.wav', 30]])
  expect(reuseReport(before, new Map([['a.wav', 10], ['b.wav', 20], ['c.wav', 30], ['d.wav', 99]]))).toEqual({ saved: 3, rewritten: 0, added: 1 })
  expect(reuseReport(before, new Map([['a.wav', 10], ['b.wav', 21], ['d.wav', 99]]))).toEqual({ saved: 3, rewritten: 2, added: 1 })
  expect(reuseReport(new Map(), new Map())).toEqual({ saved: 0, rewritten: 0, added: 0 })
})

test('The database copy refuses to use the app database as its destination, or a file that exists', async () => {
  const directory = folder()
  const owner = join(directory, 'citadex.db')
  openDatabase(owner).close()
  await expect(copyDatabase(owner, owner)).rejects.toThrow('must not be the app database')
  await expect(copyDatabase(owner, owner.toUpperCase().replace('.DB', '.db'))).rejects.toThrow()
  const existing = join(directory, 'existing.db')
  openDatabase(existing).close()
  await expect(copyDatabase(owner, existing)).rejects.toThrow('already exists')
  await expect(copyDatabase(join(directory, 'missing.db'), join(directory, 'copy.db'))).rejects.toThrow('not found')
})

test('The database copy holds the same rows and leaves the original untouched', async () => {
  const directory = folder()
  const owner = join(directory, 'citadex.db')
  const database = openDatabase(owner)
  database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('nb', 'Research', 'now', 'now')")
  database.close()
  const before = hashOf(owner)
  const copy = join(directory, 'copy.db')
  await copyDatabase(owner, copy)
  const copied = openDatabase(copy)
  expect(copied.get("SELECT title FROM notebooks WHERE id = 'nb'")?.title).toBe('Research')
  copied.run("UPDATE notebooks SET title = 'Changed'")
  copied.close()
  expect(hashOf(owner)).toBe(before)
})

function hashOf(path: string) { return createHash('sha256').update(readFileSync(path)).digest('hex') }

/** A stand-in Video Job: a quick script stage, a narration stage that saves two WAVs and then blocks until paused, and a render stage. */
function fakeVideoJob(storageRoot: string, runs: { narration: number }) {
  const type: JobType = { type: 'video', stages: [
    { name: 'script', step: 'Writing', run: async () => ({ json: { ok: true } }) },
    { name: 'narration-audio', step: 'Recording narration', run: async ctx => {
      runs.narration++
      for (const name of ['line-a.wav', 'line-b.wav', 'line-c.wav', 'line-d.wav']) {
        await ctx.piece(name, async () => Buffer.from(name))
        if (runs.narration === 1 && name === 'line-b.wav') {
          await new Promise<void>(resolve => ctx.signal.addEventListener('abort', () => resolve(), { once: true }))
          ctx.signal.throwIfAborted()
        }
      }
      return { json: { lines: 4 } }
    } },
    { name: 'render', step: 'Rendering', run: async ctx => {
      const path = await ctx.piece('video.mp4', async () => Buffer.from('mp4'))
      return { json: { file: path.split(/[\\/]/).at(-1) } }
    } },
  ] }
  return { type, input: { presenterVoiceId: 'x' }, storageRoot }
}

test('A queue run pauses the real Queue, measures the GPU, resumes, reports the reuse, and leaves the app database unchanged', async () => {
  const directory = folder()
  const owner = join(directory, 'citadex.db')
  const storageRoot = join(directory, 'storage')
  const database = openDatabase(owner)
  database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('nb', 'Research', 'now', 'now')")
  // Work already waiting in the owner's Queue, and a paused Queue: neither may leak into the run, and neither may change.
  database.run("INSERT INTO jobs (id, notebook_id, type, title, input, state, queue_order) VALUES ('old', 'nb', 'video', 'Video', '{}', 'queued', 1)")
  database.run("INSERT INTO settings (key, value) VALUES ('queue.paused', 'true')")
  database.close()
  const before = hashOf(owner)
  const temporaryBefore = readdirSync(tmpdir()).filter(name => name.startsWith('citadex-queue-dev-'))

  const runs = { narration: 0 }
  const gpu = [1000, 1000, 1000, 1000, 1000, 8000, 7000, 1100]
  const lines: string[] = []
  const result = await runQueueDevJob(
    { video: { list: false, notebookId: 'nb', sourceIds: ['a'], lengthMinutes: 2, audio: true, render: true, save: false } as never, pauseAt: 'narration-audio', pauseAfterSeconds: 0.3, resumeAfterSeconds: 0.2 },
    { databasePath: owner, readGpu: async () => gpu.length > 1 ? gpu.shift()! : gpu[0], sleep: ms => new Promise(resolve => setTimeout(resolve, ms)), now: () => Date.now(),
      sampleIntervalMs: 5, createJob: () => fakeVideoJob(storageRoot, runs), log: line => lines.push(line) },
  )

  expect(result.pause).toMatchObject({ idleMib: 1000, peakMib: 8000 })
  expect(result.pause.backSeconds).toBeDefined()
  expect(result.stages.map(stage => [stage.name, stage.state])).toEqual([['script', 'done'], ['narration-audio', 'done'], ['render', 'done']])
  expect(result.stages.map(stage => stage.output)).toEqual(['kept', 'made after the pause', 'made after the pause'])
  expect(result.pieces).toEqual({ saved: 2, rewritten: 0, added: 2 })
  expect(runs.narration).toBe(2)
  expect(existsSync(result.video!)).toBe(true)
  expect(result.video!.startsWith(join(storageRoot, 'Jobs', result.jobId))).toBe(true)
  expect(lines.some(line => line.startsWith('Pause queue: GPU back to idle in '))).toBe(true)
  expect(lines).toContain('narration-audio: running')
  expect(lines.some(line => line.includes('2 saved before the pause, 0 rewritten'))).toBe(true)
  expect(lines.some(line => line.includes(result.video!))).toBe(true)

  expect(hashOf(owner)).toBe(before)
  const after = openDatabase(owner)
  expect(after.get("SELECT state FROM jobs WHERE id = 'old'")?.state).toBe('queued')
  expect(after.get("SELECT value FROM settings WHERE key = 'queue.paused'")?.value).toBe('true')
  expect(after.all('SELECT id FROM jobs')).toHaveLength(1)
  after.close()
  expect(readdirSync(tmpdir()).filter(name => name.startsWith('citadex-queue-dev-'))).toEqual(temporaryBefore)
})

test('A queue run reports a stage name the Video Job does not have, and a Job that ends before the pause', async () => {
  const directory = folder()
  const owner = join(directory, 'citadex.db')
  const database = openDatabase(owner)
  database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('nb', 'Research', 'now', 'now')")
  database.close()
  const run = (pauseAt: string, pauseAfterSeconds: number) => runQueueDevJob(
    { video: { list: false, notebookId: 'nb', sourceIds: ['a'], lengthMinutes: 2, audio: true, render: true, save: false } as never, pauseAt, pauseAfterSeconds, resumeAfterSeconds: 0 },
    { databasePath: owner, readGpu: async () => 1000, sleep: ms => new Promise(resolve => setTimeout(resolve, ms)), now: () => Date.now(), sampleIntervalMs: 5,
      createJob: () => ({ type: { type: 'video', stages: [{ name: 'quick', step: 'Quick', run: async () => ({ json: {} }) }] }, input: {}, storageRoot: join(directory, 'storage') }), log: () => {} })
  await expect(run('narration-audio', 0)).rejects.toThrow('has no stage "narration-audio" (stages: quick)')
  await expect(run('quick', 30)).rejects.toThrow('ended (done) before the pause')
})
