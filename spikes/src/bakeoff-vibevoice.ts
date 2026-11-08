import { join } from 'node:path';

export const WINDOWS_COMMAND_LINE_LIMIT = 32_767;

export interface VibeVoiceArgsOptions {
  modelDir: string;
  outputPath: string;
  hostsDir: string;
  text: string;
}

export function buildVibeVoiceArgs(options: VibeVoiceArgsOptions): string[] {
  if (options.text.length > WINDOWS_COMMAND_LINE_LIMIT) {
    throw new Error(`VibeVoice dialogue is ${options.text.length} characters; Windows command lines are limited to ${WINDOWS_COMMAND_LINE_LIMIT} characters`);
  }
  return [
    '--task', 'tts',
    '--family', 'vibevoice',
    '--model', options.modelDir,
    '--backend', 'cuda',
    '--request-option', `voice_samples=${join(options.hostsDir, 'A.wav')},${join(options.hostsDir, 'B.wav')}`,
    '--request-option', 'seed=7',
    '--text', options.text,
    '--out', options.outputPath,
  ];
}
