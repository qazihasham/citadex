import { describe, expect, it, vi } from 'vitest'
import { AUDIO_CHUNK_SECONDS, audioChunkRanges, audioFrameCount, chooseAudioEncoderConfig, chooseVideoEncoderConfig, frameTime } from './encode'

describe('render timing', () => {
  it('maps frame numbers to exact timeline times', () => {
    expect(frameTime(0)).toBe(0)
    expect(frameTime(1)).toBeCloseTo(1 / 30)
    expect(frameTime(1800)).toBe(60)
  })

  it('rejects frames that are not whole non-negative numbers', () => {
    expect(() => frameTime(-1)).toThrow('Frame and frame rate must be valid')
    expect(() => frameTime(1.5)).toThrow('Frame and frame rate must be valid')
    expect(() => frameTime(1, 0)).toThrow('Frame and frame rate must be valid')
  })

  it('keeps audio duration aligned to the frame-aligned video duration', () => {
    expect(audioFrameCount(60, 48_000)).toBe(2_880_000)
    expect(audioFrameCount(60.01, 48_000)).toBe(2_880_000)
    // A whole number of frames stays whole even when frames / fps x fps rounds just below it.
    for (const frames of [1799, 3571, 9001, 17_999]) expect(audioFrameCount(frames / 30, 48_000)).toBe(frames * 1600)
  })
})

describe('video encoder selection', () => {
  it('prefers a supported hardware H.264 config and falls back to software', async () => {
    const supported = vi.fn(async (config: VideoEncoderConfig) => ({ supported: config.hardwareAcceleration === 'prefer-hardware' }))
    await expect(chooseVideoEncoderConfig(supported)).resolves.toMatchObject({
      path: 'hardware',
      config: { codec: 'avc1.640028', hardwareAcceleration: 'prefer-hardware' },
    })
    supported.mockImplementation(async config => ({ supported: config.hardwareAcceleration === 'prefer-software' }))
    await expect(chooseVideoEncoderConfig(supported)).resolves.toMatchObject({ path: 'software', config: { hardwareAcceleration: 'prefer-software' } })
  })

  it('asks for the size of the chosen format', async () => {
    const supported = vi.fn(async () => ({ supported: true }))
    await chooseVideoEncoderConfig(supported, 1080, 1920)
    expect(supported).toHaveBeenCalledWith(expect.objectContaining({ width: 1080, height: 1920 }))
  })

  it('reports unsupported when neither encoder path is available', async () => {
    await expect(chooseVideoEncoderConfig(async () => ({ supported: false }))).rejects.toThrow('No supported H.264 encoder')
  })
})

it('uses Chromium AAC when supported and marks the AAC fallback otherwise', async () => {
  const supported = vi.fn(async () => ({ supported: true }))
  await expect(chooseAudioEncoderConfig(supported)).resolves.toMatchObject({ path: 'native', config: { codec: 'mp4a.40.2' } })
  await expect(chooseAudioEncoderConfig(async () => ({ supported: false }))).resolves.toMatchObject({ path: 'fallback', config: { codec: 'mp4a.40.2' } })
})

describe('audio chunk ranges', () => {
  it('cover a 60-minute video sample for sample, in whole chunks with a shorter last one', () => {
    const total = audioFrameCount(3600, 48_000)
    const ranges = audioChunkRanges(total, AUDIO_CHUNK_SECONDS * 48_000)
    expect(total).toBe(172_800_000)
    expect(ranges).toHaveLength(360)
    expect(ranges.reduce((sum, range) => sum + range.count, 0)).toBe(total)
    expect(ranges[0]).toEqual({ start: 0, count: 480_000 })
    expect(ranges.every((range, index) => range.start === index * 480_000)).toBe(true)
  })

  it('ends with a partial chunk when the length is not a whole number of chunks', () => {
    const total = 10_826 * 1600
    const ranges = audioChunkRanges(total, 480_000)
    expect(ranges.map(range => range.count)).toEqual([...Array(36).fill(480_000), 17_321_600 - 36 * 480_000])
    expect(ranges.at(-1)).toEqual({ start: 17_280_000, count: 41_600 })
    expect(ranges.reduce((sum, range) => sum + range.count, 0)).toBe(total)
    let next = 0
    for (const range of ranges) { expect(range.start).toBe(next); next += range.count }
  })

  it('handles lengths shorter than a chunk, an exact chunk and nothing, and rejects bad sizes', () => {
    expect(audioChunkRanges(100, 480_000)).toEqual([{ start: 0, count: 100 }])
    expect(audioChunkRanges(960_000, 480_000)).toEqual([{ start: 0, count: 480_000 }, { start: 480_000, count: 480_000 }])
    expect(audioChunkRanges(0, 480_000)).toEqual([])
    expect(() => audioChunkRanges(1.5, 10)).toThrow('whole numbers')
    expect(() => audioChunkRanges(10, 0)).toThrow('chunk size positive')
  })
})
