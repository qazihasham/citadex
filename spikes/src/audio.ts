export interface AudioCppArgsOptions {
  modelDir: string;
  outputPath: string;
  text: string;
  seed: number;
}

export function buildAudioCppArgs(options: AudioCppArgsOptions): string[] {
  return [
    '--task', 'tts',
    '--family', 'chatterbox_turbo',
    '--model', options.modelDir,
    '--backend', 'cuda',
    '--text', options.text,
    '--out', options.outputPath,
    '--seed', String(options.seed),
  ];
}

export function parseModelRoot(stdout: string): string | null {
  return stdout.match(/^model_root=(.+)$/m)?.[1] ?? null;
}

/** Returns WAV duration in seconds using its data chunk size and byte rate. */
export function readWavDurationSeconds(wav: Buffer): number {
  if (wav.length < 12 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('invalid WAV header: expected RIFF/WAVE');
  }

  let byteRate: number | undefined;
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString('ascii', offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkSize;
    if (chunkEnd > wav.length) throw new Error(`invalid WAV ${chunkId} chunk: data exceeds file length`);

    if (chunkId === 'fmt ') {
      if (chunkSize < 12) throw new Error('invalid WAV fmt chunk: missing byte rate');
      byteRate = wav.readUInt32LE(chunkStart + 8);
    } else if (chunkId === 'data') {
      if (byteRate === undefined || byteRate === 0) throw new Error('invalid WAV: missing or zero byte rate');
      return chunkSize / byteRate;
    }
    offset = chunkEnd + (chunkSize % 2);
  }
  throw new Error('invalid WAV: missing fmt or data chunk');
}
