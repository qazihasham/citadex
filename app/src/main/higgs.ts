import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'
import type { Engine } from './engine-scheduler'
import { EngineProcess, type EngineProcessHandle } from './engine-process'
import { defaultHiggsPaths } from './setup'

export interface MonoPcmWav { sampleRate: number; samples: Int16Array }
export interface HiggsManifest { requests: Array<{ id: string; samples: number }> }
export interface VoiceRef { path: string; text: string; name?: string }
export interface HiggsPaths { executablePath: string; modelPath: string }

export function buildHiggsArgs(options: { modelPath: string; voiceRef: string; referenceText: string; textDir: string; manifestPath: string; outputPath: string; seed: number }): string[] {
  return ['--task', 'tts', '--family', 'higgs_audio_tts', '--model', options.modelPath, '--backend', 'cuda',
    '--voice-ref', options.voiceRef, '--reference-text', options.referenceText, '--request-option', `seed=${options.seed}`,
    '--batch-text-dir', options.textDir, '--batch-merge-audio', 'concat', '--batch-manifest-out', options.manifestPath, '--out', options.outputPath]
}

export function maxSpeechSeconds(text: string): number {
  const words = text.trim().split(/\s+/u).filter(Boolean).length
  return words / 1.4 + 3
}

export function writeMonoPcmWav({ sampleRate, samples }: MonoPcmWav): Buffer {
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) throw new Error('Invalid WAV sample rate')
  const dataSize = samples.length * 2
  const wav = Buffer.alloc(44 + dataSize)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + dataSize, 4); wav.write('WAVE', 8)
  wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(dataSize, 40)
  for (let index = 0; index < samples.length; index++) wav.writeInt16LE(samples[index]!, 44 + index * 2)
  return wav
}

export function readMonoPcmWav(input: Uint8Array): MonoPcmWav {
  const wav = Buffer.from(input.buffer, input.byteOffset, input.byteLength)
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Invalid WAV header')
  let offset = 12, sampleRate = 0, data: Buffer | undefined, validFormat = false
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4)
    const size = wav.readUInt32LE(offset + 4)
    const start = offset + 8, end = start + size
    if (end > wav.length) throw new Error('Truncated WAV chunk')
    if (id === 'fmt ') {
      if (size < 16) throw new Error('Invalid WAV format chunk')
      validFormat = wav.readUInt16LE(start) === 1 && wav.readUInt16LE(start + 2) === 1 && wav.readUInt16LE(start + 14) === 16
      sampleRate = wav.readUInt32LE(start + 4)
    } else if (id === 'data') data = wav.subarray(start, end)
    offset = end + (size % 2)
  }
  if (!validFormat || !sampleRate || !data || data.length % 2) throw new Error('Expected mono 16-bit PCM WAV')
  const samples = new Int16Array(data.length / 2)
  for (let index = 0; index < samples.length; index++) samples[index] = data.readInt16LE(index * 2)
  return { sampleRate, samples }
}

export function splitMergedWav(wav: Uint8Array, manifest: HiggsManifest): Buffer[] {
  const parsed = readMonoPcmWav(wav)
  const requests = manifest?.requests
  if (!Array.isArray(requests) || requests.some((request) => !request || typeof request.id !== 'string' || !Number.isSafeInteger(request.samples) || request.samples < 0)) throw new Error('Invalid batch manifest')
  const total = requests.reduce((sum, request) => sum + request.samples, 0)
  if (total !== parsed.samples.length) throw new Error(`Manifest sample counts (${total}) do not add up to WAV sample count (${parsed.samples.length})`)
  let offset = 0
  return requests.map((request) => {
    const clip = writeMonoPcmWav({ sampleRate: parsed.sampleRate, samples: parsed.samples.slice(offset, offset + request.samples) })
    offset += request.samples
    return clip
  })
}

export interface HiggsRunResult { code: number | null; signal?: string | null; stderr?: string }
export type HiggsRunner = (command: string, args: string[], signal: AbortSignal) => Promise<HiggsRunResult>

export async function voiceHostTurns(options: { texts: string[]; voiceRef: VoiceRef; workDir: string; signal: AbortSignal; run: HiggsRunner; paths?: HiggsPaths }): Promise<Buffer[]> {
  const paths = options.paths ?? defaultHiggsPaths
  const seeds = [11, 23, 7]
  let lastFailure = 'all seeds failed'
  let batchNumber = 0
  let nextKey = options.texts.length
  const voiceBatch = async (entries: Array<{ text: string; originalIndex: number; key: number }>, allowSplit = true): Promise<Map<number, Buffer>> => {
    const accepted = new Map<number, Buffer>()
    let rejected = entries
    for (const seed of seeds) {
      if (rejected.length === 0) break
      options.signal.throwIfAborted()
      const attemptDir = join(options.workDir, `attempt-${++batchNumber}`)
      const textDir = join(attemptDir, 'batch-text')
      const manifestPath = join(attemptDir, 'manifest.json')
      const outputPath = join(attemptDir, 'out.wav')
      await rm(attemptDir, { recursive: true, force: true })
      await mkdir(textDir, { recursive: true })
      await Promise.all(rejected.map((entry, index) => writeFile(join(textDir, `${String(index).padStart(3, '0')}.txt`), entry.text, 'utf8')))
      await Promise.all([rm(outputPath, { force: true }), rm(manifestPath, { force: true })])
      const result = await options.run(paths.executablePath, buildHiggsArgs({ modelPath: paths.modelPath, voiceRef: options.voiceRef.path, referenceText: options.voiceRef.text, textDir, manifestPath, outputPath, seed }), options.signal)
      options.signal.throwIfAborted()
      if (result.code !== 0) {
        lastFailure = result.stderr || `audio.cpp exited with code ${String(result.code)}`
        continue
      }
      try {
        const [wav, manifestText] = await Promise.all([readFile(outputPath), readFile(manifestPath, 'utf8')])
        const clips = splitMergedWav(wav, JSON.parse(manifestText) as HiggsManifest)
        if (clips.length !== rejected.length) throw new Error('Batch manifest request count does not match turn count')
        const stillRejected: typeof rejected = []
        clips.forEach((clip, index) => {
          const entry = rejected[index]!
          const { samples, sampleRate } = readMonoPcmWav(clip)
          if (samples.length / sampleRate > maxSpeechSeconds(entry.text)) {
            lastFailure = `turn ${entry.originalIndex + 1} exceeded its speech allowance`
            stillRejected.push(entry)
          } else accepted.set(entry.key, clip)
        })
        rejected = stillRejected
      } catch (error) {
        lastFailure = error instanceof Error ? error.message : String(error)
      }
    }
    if (rejected.length > 0) {
      const unresolved: typeof rejected = []
      for (const entry of rejected) {
        if (!allowSplit || entry.text.trim().split(/\s+/u).filter(Boolean).length <= 12) {
          unresolved.push(entry)
          continue
        }
        const [first, second] = splitHostText(entry.text)
        const firstKey = nextKey++, secondKey = nextKey++
        const halves = await voiceBatch([{ text: first, originalIndex: entry.originalIndex, key: firstKey }, { text: second, originalIndex: entry.originalIndex, key: secondKey }], false)
        const firstClip = halves.get(firstKey)
        const secondClip = halves.get(secondKey)
        if (!firstClip || !secondClip) unresolved.push(entry)
        else accepted.set(entry.key, joinHostClips(firstClip, secondClip))
      }
      if (unresolved.length > 0) throw new Error(`Could not voice ${options.voiceRef.name ?? 'Host Voice'}: ${lastFailure}`)
    }
    return accepted
  }
  const clips = await voiceBatch(options.texts.map((text, originalIndex) => ({ text, originalIndex, key: originalIndex })))
  return options.texts.map((_, index) => clips.get(index)!)
}

function splitHostText(text: string): [string, string] {
  const midpoint = Math.floor(text.length / 2)
  const boundaries = [
    [...text.matchAll(/[.!?](?=\s|$)/gu)].map((match) => match.index! + 1),
    [...text.matchAll(/,(?=\s|$)/gu)].map((match) => match.index! + 1),
    [...text.matchAll(/\s+/gu)].map((match) => match.index! + match[0].length / 2),
  ]
  const boundary = boundaries.find((positions) => positions.length > 0)?.sort((a, b) => Math.abs(a - midpoint) - Math.abs(b - midpoint))[0]
  const splitAt = Math.max(1, Math.min(text.length - 1, Math.round(boundary ?? midpoint)))
  return [text.slice(0, splitAt).trim(), text.slice(splitAt).trim()]
}

function joinHostClips(first: Buffer, second: Buffer): Buffer {
  const a = readMonoPcmWav(first), b = readMonoPcmWav(second)
  if (a.sampleRate !== b.sampleRate) throw new Error('Cannot join voice clips with different sample rates')
  const silence = new Int16Array(Math.round(a.sampleRate * 0.15))
  const samples = new Int16Array(a.samples.length + silence.length + b.samples.length)
  samples.set(a.samples)
  samples.set(b.samples, a.samples.length + silence.length)
  return writeMonoPcmWav({ sampleRate: a.sampleRate, samples })
}

interface AudioCppEngineOptions extends HiggsPaths { id?: string }
interface AudioCppRuntime { createProcess(): EngineProcessHandle; fileExists(path: string): Promise<boolean> }

export class AudioCppEngine implements Engine {
  readonly id: string
  readonly device = 'gpu' as const
  private active?: EngineProcessHandle
  private readonly runtime: AudioCppRuntime

  constructor(private readonly options: AudioCppEngineOptions, runtime: Partial<AudioCppRuntime> = {}) {
    this.id = options.id ?? 'audio.cpp'
    this.runtime = { createProcess: () => new EngineProcess(), fileExists: async (path) => { try { await access(path, constants.F_OK); return true } catch { return false } }, ...runtime }
  }

  isRunning(): boolean { return this.active?.isRunning() ?? false }

  async start(): Promise<void> {
    if (!await this.runtime.fileExists(this.options.executablePath)) throw new Error(`audio.cpp executable not found: ${this.options.executablePath}`)
    if (!await this.runtime.fileExists(this.options.modelPath)) throw new Error(`Higgs model folder not found: ${this.options.modelPath}`)
  }

  async run(args: string[], signal: AbortSignal): Promise<HiggsRunResult> {
    signal.throwIfAborted()
    const process = this.runtime.createProcess()
    this.active = process
    const abort = () => { void process.stop() }
    let rejectAbort!: (reason: unknown) => void
    const aborted = new Promise<never>((_, reject) => { rejectAbort = reject })
    const rejectOnAbort = () => rejectAbort(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    signal.addEventListener('abort', rejectOnAbort, { once: true })
    signal.addEventListener('abort', abort, { once: true })
    try {
      await process.start(this.options.executablePath, args)
      const exit = await Promise.race([process.exited, aborted])
      const code = Number(exit.message.match(/Engine exited \(([^)]+)\)/u)?.[1])
      return { code: Number.isFinite(code) ? code : null, stderr: exit.message }
    } finally {
      signal.removeEventListener('abort', abort)
      signal.removeEventListener('abort', rejectOnAbort)
      if (this.active === process) this.active = undefined
    }
  }

  async stop(): Promise<void> {
    const process = this.active
    if (!process) return
    await process.stop()
    await process.exited
    if (this.active === process) this.active = undefined
  }
}
