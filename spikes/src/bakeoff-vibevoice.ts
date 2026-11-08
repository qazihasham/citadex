import { join } from 'node:path';

export const WINDOWS_COMMAND_LINE_LIMIT = 32_767;

export interface VibeVoiceArgsOptions {
  modelDir: string;
  outputPath: string;
  hostsDir?: string;
  voiceSamples?: readonly string[];
  requestOptions?: readonly string[];
  text: string;
}

export function buildVibeVoiceArgs(options: VibeVoiceArgsOptions): string[] {
  if (options.text.length > WINDOWS_COMMAND_LINE_LIMIT) {
    throw new Error(`VibeVoice dialogue is ${options.text.length} characters; Windows command lines are limited to ${WINDOWS_COMMAND_LINE_LIMIT} characters`);
  }
  const voiceSamples = options.voiceSamples ?? (options.hostsDir === undefined
    ? []
    : [join(options.hostsDir, 'A.wav'), join(options.hostsDir, 'B.wav')]);
  if (voiceSamples.length === 0) throw new Error('VibeVoice requires at least one Voice sample');
  return [
    '--task', 'tts',
    '--family', 'vibevoice',
    '--model', options.modelDir,
    '--backend', 'cuda',
    '--request-option', `voice_samples=${voiceSamples.join(',')}`,
    '--request-option', 'seed=7',
    ...(options.requestOptions ?? []).flatMap((option) => ['--request-option', option]),
    '--text', options.text,
    '--out', options.outputPath,
  ];
}
