export interface VoicePresetArgsOptions {
  modelDir: string;
  outputPath: string;
  voiceId: string;
  text: string;
  seed: number;
}

export function buildVoicePresetArgs(options: VoicePresetArgsOptions): string[] {
  return [
    '--task', 'tts',
    '--family', 'qwen3_tts',
    '--model', options.modelDir,
    '--backend', 'cuda',
    '--voice-id', options.voiceId,
    '--text', options.text,
    '--language', 'en',
    '--seed', String(options.seed),
    '--out', options.outputPath,
  ];
}
