import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { writeMonoPcmWav } from './higgs'
import { MIX_SAMPLE_RATE, mixNarration } from './video-render-audio'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })
const workDirectory = () => { const directory = mkdtempSync(join(tmpdir(), 'citadex-mix-')); directories.push(directory); return directory }
const line = (directory: string, name: string, sampleRate: number, seconds: number, value: number) => {
  const path = join(directory, name)
  writeFileSync(path, writeMonoPcmWav({ sampleRate, samples: new Int16Array(Math.round(seconds * sampleRate)).fill(value) }))
  return path
}
function readStereo(path: string) {
  const wav = readFileSync(path)
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.toString('ascii', 8, 12)).toBe('WAVE')
  expect(wav.readUInt16LE(20)).toBe(1)
  const header = { channels: wav.readUInt16LE(22), sampleRate: wav.readUInt32LE(24), bits: wav.readUInt16LE(34), blockAlign: wav.readUInt16LE(32), dataSize: wav.readUInt32LE(40) }
  const frames = header.dataSize / 4
  expect(wav.length).toBe(44 + header.dataSize)
  const at = (frame: number, channel: 0 | 1) => wav.readInt16LE(44 + frame * 4 + channel * 2)
  return { ...header, frames, at }
}

test('writes one 48 kHz stereo 16-bit WAV of exactly round(duration x 48000) samples', async () => {
  const directory = workDirectory()
  const output = join(directory, 'narration.wav')
  const result = await mixNarration([], 3.37, output)
  const wav = readStereo(output)
  expect(MIX_SAMPLE_RATE).toBe(48000)
  expect(wav).toMatchObject({ channels: 2, sampleRate: 48000, bits: 16, blockAlign: 4 })
  expect(wav.frames).toBe(Math.round(3.37 * 48000))
  expect(result.sampleCount).toBe(wav.frames)
  expect(wav.at(0, 0)).toBe(0)
  expect(wav.at(wav.frames - 1, 1)).toBe(0)
})

test('places a 24 kHz mono line at its start sample, resampled to 48 kHz and copied to both channels', async () => {
  const directory = workDirectory()
  const output = join(directory, 'narration.wav')
  await mixNarration([{ file: line(directory, 'a.wav', 24000, 0.5, 1000), startSeconds: 1.25 }], 3, output)
  const wav = readStereo(output)
  const start = Math.round(1.25 * 48000)
  expect(wav.frames).toBe(144000)
  expect(wav.at(start - 1, 0)).toBe(0)
  expect(wav.at(start, 0)).toBe(1000)
  expect(wav.at(start, 1)).toBe(1000)
  expect(wav.at(start + 12000, 0)).toBe(1000)
  expect(wav.at(start + 24000 - 1, 1)).toBe(1000)
  expect(wav.at(start + 24000, 0)).toBe(0)
  expect(wav.at(start + 24000, 1)).toBe(0)
})

test('interpolates between samples when resampling', async () => {
  const directory = workDirectory()
  const output = join(directory, 'narration.wav')
  const path = join(directory, 'ramp.wav')
  writeFileSync(path, writeMonoPcmWav({ sampleRate: 24000, samples: Int16Array.from([0, 1000, 2000, 3000]) }))
  await mixNarration([{ file: path, startSeconds: 0 }], 0.01, output)
  const wav = readStereo(output)
  expect([0, 1, 2, 3, 4, 5].map(frame => wav.at(frame, 0))).toEqual([0, 500, 1000, 1500, 2000, 2500])
})

test('keeps a 48 kHz line as is, adds overlapping lines, clips at the end and refuses a missing file', async () => {
  const directory = workDirectory()
  const output = join(directory, 'narration.wav')
  const first = line(directory, 'a.wav', 48000, 1, 3000)
  const second = line(directory, 'b.wav', 48000, 1, 4000)
  await mixNarration([{ file: first, startSeconds: 0 }, { file: second, startSeconds: 0.5 }, { file: first, startSeconds: 1.9 }], 2, output)
  const wav = readStereo(output)
  expect(wav.frames).toBe(96000)
  expect(wav.at(23999, 0)).toBe(3000)
  expect(wav.at(24000, 0)).toBe(7000)
  expect(wav.at(47999, 1)).toBe(7000)
  expect(wav.at(48000, 0)).toBe(4000)
  expect(wav.at(72000, 0)).toBe(0)
  expect(wav.at(95999, 0)).toBe(3000)
  await expect(mixNarration([{ file: join(directory, 'missing.wav'), startSeconds: 0 }], 1, output)).rejects.toThrow()
  await expect(mixNarration([], 0, output)).rejects.toThrow(/duration/i)
})
