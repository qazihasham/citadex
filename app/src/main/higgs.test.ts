import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { AudioCppEngine, buildHiggsArgs, maxSpeechSeconds, readMonoPcmWav, splitMergedWav, voiceHostTurns, writeMonoPcmWav, type HiggsRunner } from './higgs'
import type { EngineProcessHandle } from './engine-process'

const directories: string[] = []
async function workDir(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'citadex-higgs-'))
  directories.push(directory)
  return directory
}
afterEach(async () => { await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))) })

test('builds one measured audio.cpp batch request', () => {
  expect(buildHiggsArgs({ modelPath: 'D:/models/Higgs', voiceRef: 'D:/voice.wav', referenceText: 'Hello there.', textDir: 'D:/job/text', manifestPath: 'D:/job/manifest.json', outputPath: 'D:/job/out.wav', seed: 23 })).toEqual([
    '--task', 'tts', '--family', 'higgs_audio_tts', '--model', 'D:/models/Higgs', '--backend', 'cuda',
    '--voice-ref', 'D:/voice.wav', '--reference-text', 'Hello there.', '--request-option', 'seed=23',
    '--batch-text-dir', 'D:/job/text', '--batch-merge-audio', 'concat', '--batch-manifest-out', 'D:/job/manifest.json', '--out', 'D:/job/out.wav',
  ])
})

test('uses the measured run-on speech allowance', () => {
  expect(maxSpeechSeconds('One two three four.')).toBe(4 / 1.4 + 3)
  expect(maxSpeechSeconds('')).toBe(3)
  expect(maxSpeechSeconds(Array(42).fill('word').join(' '))).toBe(33)
})

test('round-trips mono 16-bit PCM WAV and splits by manifest sample counts', () => {
  const wav = writeMonoPcmWav({ sampleRate: 24_000, samples: Int16Array.from([-12, 0, 12, 24]) })
  expect(readMonoPcmWav(wav)).toEqual({ sampleRate: 24_000, samples: Int16Array.from([-12, 0, 12, 24]) })
  const clips = splitMergedWav(wav, { requests: [{ id: '000', samples: 2 }, { id: '001', samples: 2 }] })
  expect(clips.map((clip) => [...readMonoPcmWav(clip).samples])).toEqual([[-12, 0], [12, 24]])
  expect(() => splitMergedWav(wav, { requests: [{ id: '000', samples: 3 }] })).toThrow(/sample counts/i)
})

function outputRunner(options: { samples?: number[]; sampleSets?: number[][]; codes?: Array<number | null> } = {}): HiggsRunner {
  let calls = 0
  return async (_command, args) => {
    const call = calls++
    if (options.codes?.[call] !== undefined && options.codes[call] !== 0) return { code: options.codes[call]!, stderr: 'max_tokens reached' }
    const textDir = args[args.indexOf('--batch-text-dir') + 1]!
    const count = (await import('node:fs/promises')).readdir(textDir).then((names) => names.length)
    const turnCount = await count
    const samples = options.sampleSets?.[call] ?? options.samples ?? Array.from({ length: turnCount }, () => 24_000)
    await writeFile(args[args.indexOf('--batch-manifest-out') + 1]!, JSON.stringify({ requests: samples.map((n, index) => ({ id: String(index).padStart(3, '0'), samples: n })) }))
    await writeFile(args[args.indexOf('--out') + 1]!, writeMonoPcmWav({ sampleRate: 24_000, samples: Int16Array.from({ length: samples.reduce((a, b) => a + b, 0) }, () => 100) }))
    return { code: 0 }
  }
}

const paths = { executablePath: 'C:/runtime/audiocpp_cli.exe', modelPath: 'C:/models/Higgs' }
const request = (directory: string, signal = new AbortController().signal, run = outputRunner()) =>
  voiceHostTurns({ texts: ['First turn.', 'Second turn.'], voiceRef: { path: 'D:/voice.wav', text: 'Sample transcript.', name: 'Siren' }, workDir: directory, signal, run, paths })

test('voices a successful batch with the first seed', async () => {
  const directory = await workDir()
  const run = vi.fn(outputRunner())
  await expect(request(directory, new AbortController().signal, run)).resolves.toHaveLength(2)
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0]![1]).toContain('seed=11')
})

test('removes leftover text files from a reused attempt folder', async () => {
  const directory = await workDir()
  const textDir = join(directory, 'attempt-1', 'batch-text')
  await mkdir(textDir, { recursive: true })
  await writeFile(join(textDir, '005.txt'), 'Leftover text.')
  const seenCounts: number[] = []
  const run: HiggsRunner = async (_command, args) => {
    const batchTextDir = args[args.indexOf('--batch-text-dir') + 1]!
    seenCounts.push((await (await import('node:fs/promises')).readdir(batchTextDir)).length)
    const samples = [24_000, 24_000]
    await writeFile(args[args.indexOf('--batch-manifest-out') + 1]!, JSON.stringify({ requests: samples.map((n, index) => ({ id: String(index).padStart(3, '0'), samples: n })) }))
    await writeFile(args[args.indexOf('--out') + 1]!, writeMonoPcmWav({ sampleRate: 24_000, samples: Int16Array.from({ length: 48_000 }, () => 100) }))
    return { code: 0 }
  }
  await request(directory, new AbortController().signal, run)
  expect(seenCounts).toEqual([2])
})

test('voices every turn in one batch and retries a failing process exit', async () => {
  const directory = await workDir()
  const run = outputRunner({ codes: [7, 0] })
  const clips = await request(directory, new AbortController().signal, run)
  expect(clips).toHaveLength(2)
  expect(readMonoPcmWav(clips[0]!).samples).toHaveLength(24_000)
  expect((await readFile(join(directory, 'attempt-2', 'batch-text', '000.txt'), 'utf8'))).toBe('First turn.')
  expect((await readFile(join(directory, 'attempt-2', 'batch-text', '001.txt'), 'utf8'))).toBe('Second turn.')
})

test('fails when a successful retry writes no files after a failed seed wrote valid clips', async () => {
  const directory = await workDir()
  const writeOutput = outputRunner()
  const run = vi.fn<HiggsRunner>(async (command, args, signal) => {
    if (args.includes('seed=11')) {
      await writeOutput(command, args, signal)
      return { code: 1, stderr: 'max_tokens reached' }
    }
    return { code: 0 }
  })
  await expect(request(directory, new AbortController().signal, run)).rejects.toThrow(/Could not voice Siren:.*ENOENT/)
  expect(run.mock.calls.map((call) => call[1][call[1].indexOf('--request-option') + 1])).toEqual(['seed=11', 'seed=23', 'seed=7'])
})

test('retries a run-on turn with the next seed', async () => {
  const directory = await workDir()
  const run = vi.fn(outputRunner({ sampleSets: [[120_000, 24_000], [24_000]] }))
  await request(directory, new AbortController().signal, run)
  expect(run).toHaveBeenCalledTimes(2)
  expect(run.mock.calls.map((call) => call[1][call[1].indexOf('--request-option') + 1])).toEqual(['seed=11', 'seed=23'])
})

test('retries only the rejected turn and keeps the first batch clips', async () => {
  const directory = await workDir()
  const texts = Array.from({ length: 15 }, (_, index) => `Turn ${index + 1}.`)
  const run = vi.fn<HiggsRunner>(async (_command, args) => {
    const textDir = args[args.indexOf('--batch-text-dir') + 1]!
    const fs = await import('node:fs/promises')
    const names = (await fs.readdir(textDir)).sort()
    const batchTexts = await Promise.all(names.map((name) => readFile(join(textDir, name), 'utf8')))
    const seed = args[args.indexOf('--request-option') + 1]
    const samples = batchTexts.map((text) => text === 'Turn 8.' && seed === 'seed=11' ? 120_000 : seed === 'seed=23' ? 36_000 : 24_000)
    await writeFile(args[args.indexOf('--batch-manifest-out') + 1]!, JSON.stringify({ requests: samples.map((n, index) => ({ id: String(index).padStart(3, '0'), samples: n })) }))
    await writeFile(args[args.indexOf('--out') + 1]!, writeMonoPcmWav({ sampleRate: 24_000, samples: Int16Array.from({ length: samples.reduce((a, b) => a + b, 0) }, () => 100) }))
    return { code: 0 }
  })
  const clips = await voiceHostTurns({ texts, voiceRef: { path: 'D:/voice.wav', text: 'Sample transcript.' }, workDir: directory, signal: new AbortController().signal, run, paths })
  expect(run).toHaveBeenCalledTimes(2)
  const batches = await Promise.all(run.mock.calls.map(async (call) => {
    const textDir = call[1][call[1].indexOf('--batch-text-dir') + 1]!
    return (await Promise.all((await (await import('node:fs/promises')).readdir(textDir)).sort().map((name) => readFile(join(textDir, name), 'utf8'))))
  }))
  expect(batches[0]).toHaveLength(15)
  expect(batches[1]).toEqual(['Turn 8.'])
  expect(clips).toHaveLength(15)
  expect(clips.map((clip) => readMonoPcmWav(clip).samples.length)).toEqual([...Array(7).fill(24_000), 36_000, ...Array(7).fill(24_000)])
})

test('splits a text rejected by all seeds and joins its halves with silence', async () => {
  const directory = await workDir()
  const longText = 'One two three four five six seven eight nine ten. Eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty.'
  const seenBatches: string[][] = []
  const run: HiggsRunner = async (_command, args) => {
    const textDir = args[args.indexOf('--batch-text-dir') + 1]!
    const names = (await (await import('node:fs/promises')).readdir(textDir)).sort()
    const batchTexts = await Promise.all(names.map((name) => readFile(join(textDir, name), 'utf8')))
    seenBatches.push(batchTexts)
    const seconds = batchTexts.map((text) => text === longText ? 60 : 1)
    const samples = seconds.map((value) => value * 24_000)
    await writeFile(args[args.indexOf('--batch-manifest-out') + 1]!, JSON.stringify({ requests: samples.map((n, index) => ({ id: String(index).padStart(3, '0'), samples: n })) }))
    await writeFile(args[args.indexOf('--out') + 1]!, writeMonoPcmWav({ sampleRate: 24_000, samples: Int16Array.from({ length: samples.reduce((a, b) => a + b, 0) }, () => 100) }))
    return { code: 0 }
  }
  const clips = await voiceHostTurns({ texts: [longText], voiceRef: { path: 'D:/voice.wav', text: 'Sample transcript.', name: 'Siren' }, workDir: directory, signal: new AbortController().signal, run, paths })
  expect(seenBatches.slice(0, 3)).toEqual([[longText], [longText], [longText]])
  expect(seenBatches[3]).toHaveLength(2)
  expect(seenBatches[3]!.join(' ')).toContain('ten.')
  expect(clips).toHaveLength(1)
  expect(readMonoPcmWav(clips[0]!).samples.length).toBe(51_600)
  expect(readMonoPcmWav(clips[0]!).samples.slice(24_000, 27_600).every((sample) => sample === 0)).toBe(true)
})

test('names the Voice after all seeds fail', async () => {
  const directory = await workDir()
  await expect(request(directory, new AbortController().signal, outputRunner({ codes: [1, 1, 1] }))).rejects.toThrow('Could not voice Siren')
})

test('honours abort during a request without retrying', async () => {
  const directory = await workDir()
  const controller = new AbortController()
  const run: HiggsRunner = async (_command, _args, signal) => {
    controller.abort(new DOMException('Cancelled', 'AbortError'))
    signal.throwIfAborted()
    return { code: 0 }
  }
  await expect(request(directory, controller.signal, run)).rejects.toMatchObject({ name: 'AbortError' })
})

test('AudioCppEngine checks its install paths and stops an active request after exit', async () => {
  let running = false
  let finish!: (error: Error) => void
  const exited = new Promise<Error>((resolve) => { finish = resolve })
  const handle: EngineProcessHandle = {
    start: async () => { running = true },
    isRunning: () => running,
    exited,
    stop: async () => { running = false; finish(new Error('Engine exited (1): stopped')) },
  }
  const fileExists = vi.fn(async () => true)
  const engine = new AudioCppEngine(paths, { fileExists, createProcess: () => handle })
  expect(engine.device).toBe('gpu')
  await engine.start()
  expect(fileExists).toHaveBeenNthCalledWith(1, paths.executablePath)
  expect(fileExists).toHaveBeenNthCalledWith(2, paths.modelPath)
  const runningRequest = engine.run([], new AbortController().signal)
  await Promise.resolve()
  expect(engine.isRunning()).toBe(true)
  await engine.stop()
  await expect(runningRequest).resolves.toMatchObject({ code: 1 })
  expect(engine.isRunning()).toBe(false)
  const missingEngine = new AudioCppEngine(paths, { fileExists: async () => false })
  await expect(missingEngine.start()).rejects.toThrow(/executable not found/)
})
