import { readFile, rename, writeFile } from 'node:fs/promises'
import { readMonoPcmWav } from './higgs'

/** The narration track the video encoder turns into AAC. */
export const MIX_SAMPLE_RATE = 48000
const CHANNELS = 2
const HEADER_BYTES = 44

/** A narration line's WAV (absolute path) and where it starts on the final video clock. */
export type MixLine = { file: string; startSeconds: number }

/** Linear interpolation; the last sample is held so a line never reads past its end. */
function resample(samples: Int16Array, sampleRate: number): Int16Array | Float32Array {
  if (sampleRate === MIX_SAMPLE_RATE) return samples
  const length = Math.round(samples.length * MIX_SAMPLE_RATE / sampleRate)
  const out = new Float32Array(length)
  const last = samples.length - 1
  for (let index = 0; index < length; index++) {
    const position = index * sampleRate / MIX_SAMPLE_RATE
    const before = Math.min(Math.floor(position), last)
    const fraction = position - before
    out[index] = samples[before]! * (1 - fraction) + samples[Math.min(before + 1, last)]! * fraction
  }
  return out
}

/**
 * Mix the narration lines into one 48 kHz stereo 16-bit WAV of exactly round(durationSeconds x 48000) samples:
 * each line goes at its start, with silence elsewhere. Lines of other sample rates (Higgs writes 24 kHz mono) are
 * resampled; overlapping lines add, and a line running past the end is cut.
 */
export async function mixNarration(lines: MixLine[], durationSeconds: number, outputPath: string): Promise<{ sampleCount: number }> {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error('Narration duration must be a positive number of seconds')
  const sampleCount = Math.round(durationSeconds * MIX_SAMPLE_RATE)
  const mix = new Float32Array(sampleCount)
  for (const line of lines) {
    const { sampleRate, samples } = readMonoPcmWav(await readFile(line.file))
    const start = Math.round(line.startSeconds * MIX_SAMPLE_RATE)
    if (!Number.isFinite(start) || start < 0) throw new Error(`Narration line starts before the video: ${line.file}`)
    const clip = resample(samples, sampleRate)
    const end = Math.min(clip.length, sampleCount - start)
    for (let index = 0; index < end; index++) mix[start + index] += clip[index]!
  }
  const dataSize = sampleCount * CHANNELS * 2
  const wav = Buffer.alloc(HEADER_BYTES + dataSize)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + dataSize, 4); wav.write('WAVE', 8)
  wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(CHANNELS, 22)
  wav.writeUInt32LE(MIX_SAMPLE_RATE, 24); wav.writeUInt32LE(MIX_SAMPLE_RATE * CHANNELS * 2, 28); wav.writeUInt16LE(CHANNELS * 2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(dataSize, 40)
  for (let index = 0; index < sampleCount; index++) {
    const value = Math.max(-32768, Math.min(32767, Math.round(mix[index]!)))
    wav.writeInt16LE(value, HEADER_BYTES + index * 4)
    wav.writeInt16LE(value, HEADER_BYTES + index * 4 + 2)
  }
  await writeFile(`${outputPath}.tmp`, wav)
  await rename(`${outputPath}.tmp`, outputPath)
  return { sampleCount }
}
