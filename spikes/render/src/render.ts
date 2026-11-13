export type EncoderPath = "hardware" | "software";
export type SentenceRange = { first: number; last: number };
export type TrimmedRange = { startSeconds: number; endSeconds: number; durationSeconds: number };

export function trimmedRange(
  timings: Array<{ index: number; startSeconds: number; endSeconds: number }>,
  sentences: SentenceRange | undefined,
  tailSeconds: number,
): TrimmedRange {
  if (!Number.isFinite(tailSeconds) || tailSeconds < 0 || timings.length === 0) {
    throw new Error("Sentence range and tail must be valid");
  }
  const first = sentences?.first ?? timings[0].index;
  const last = sentences?.last ?? timings[timings.length - 1].index;
  const start = timings.find((timing) => timing.index === first);
  const end = timings.find((timing) => timing.index === last);
  if (!start || !end || start.startSeconds < 0 || end.endSeconds < start.startSeconds) {
    throw new Error("Sentence range does not match the timings");
  }
  const endSeconds = end.endSeconds + tailSeconds;
  return { startSeconds: start.startSeconds, endSeconds, durationSeconds: endSeconds - start.startSeconds };
}

export function frameTime(frame: number, fps = 30): number {
  if (!Number.isInteger(frame) || frame < 0 || !Number.isFinite(fps) || fps <= 0) {
    throw new Error("Frame and frame rate must be valid non-negative values");
  }
  return frame / fps;
}

export function audioFrameCount(durationSeconds: number, sampleRate: number, fps = 30): number {
  const videoFrames = Math.floor(durationSeconds * fps + Number.EPSILON);
  return Math.round(videoFrames / fps * sampleRate);
}

export async function chooseVideoEncoderConfig(
  isConfigSupported: (config: VideoEncoderConfig) => Promise<{ supported?: boolean }>,
  width = 1920,
  height = 1080,
): Promise<{ path: EncoderPath; config: VideoEncoderConfig }> {
  const base: VideoEncoderConfig = { codec: "avc1.640028", width, height, bitrate: 12_000_000, framerate: 30 };
  for (const [path, hardwareAcceleration] of [["hardware", "prefer-hardware"], ["software", "prefer-software"]] as const) {
    const config = { ...base, hardwareAcceleration };
    if ((await isConfigSupported(config)).supported) return { path, config };
  }
  throw new Error("No supported H.264 encoder");
}

export async function chooseAudioEncoderConfig(
  isConfigSupported: (config: AudioEncoderConfig) => Promise<{ supported?: boolean }>,
): Promise<{ path: "native" | "fallback"; config: AudioEncoderConfig }> {
  const config: AudioEncoderConfig = { codec: "mp4a.40.2", sampleRate: 48_000, numberOfChannels: 2, bitrate: 192_000 };
  if ((await isConfigSupported(config)).supported) return { path: "native", config };
  return { path: "fallback", config };
}
