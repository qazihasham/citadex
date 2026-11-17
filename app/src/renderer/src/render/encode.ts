/** Encoder choices and frame maths for the video render, ported from the render spike. */
export type EncoderPath = 'hardware' | 'software'

export function frameTime(frame: number, fps = 30): number {
  if (!Number.isInteger(frame) || frame < 0 || !Number.isFinite(fps) || fps <= 0) {
    throw new Error('Frame and frame rate must be valid non-negative values')
  }
  return frame / fps
}

/** Samples of audio for a video of this length, kept to a whole number of frames so picture and sound end together. */
export function audioFrameCount(durationSeconds: number, sampleRate: number, fps = 30): number {
  // The small allowance keeps a duration that is an exact number of frames (frames / fps x fps can land just under it) from losing one.
  const videoFrames = Math.floor(durationSeconds * fps + 1e-6)
  return Math.round(videoFrames / fps * sampleRate)
}

export async function chooseVideoEncoderConfig(
  isConfigSupported: (config: VideoEncoderConfig) => Promise<{ supported?: boolean }>,
  width = 1920,
  height = 1080,
): Promise<{ path: EncoderPath; config: VideoEncoderConfig }> {
  const base: VideoEncoderConfig = { codec: 'avc1.640028', width, height, bitrate: 12_000_000, framerate: 30 }
  for (const [path, hardwareAcceleration] of [['hardware', 'prefer-hardware'], ['software', 'prefer-software']] as const) {
    const config = { ...base, hardwareAcceleration }
    if ((await isConfigSupported(config)).supported) return { path, config }
  }
  throw new Error('No supported H.264 encoder')
}

export async function chooseAudioEncoderConfig(
  isConfigSupported: (config: AudioEncoderConfig) => Promise<{ supported?: boolean }>,
): Promise<{ path: 'native' | 'fallback'; config: AudioEncoderConfig }> {
  const config: AudioEncoderConfig = { codec: 'mp4a.40.2', sampleRate: 48_000, numberOfChannels: 2, bitrate: 192_000 }
  if ((await isConfigSupported(config)).supported) return { path: 'native', config }
  return { path: 'fallback', config }
}

/** Narration goes to the encoder this many seconds at a time, so a long video never holds its whole track in the page. */
export const AUDIO_CHUNK_SECONDS = 10

/** The sample ranges that cover `totalSamples` exactly, in order: whole chunks, then one shorter last chunk if needed. */
export function audioChunkRanges(totalSamples: number, chunkSamples: number): Array<{ start: number; count: number }> {
  if (!Number.isInteger(totalSamples) || totalSamples < 0 || !Number.isInteger(chunkSamples) || chunkSamples <= 0) {
    throw new Error('Sample counts must be whole numbers and the chunk size positive')
  }
  const ranges: Array<{ start: number; count: number }> = []
  for (let start = 0; start < totalSamples; start += chunkSamples) ranges.push({ start, count: Math.min(chunkSamples, totalSamples - start) })
  return ranges
}
