import { join } from 'node:path';
import { toMossText, type DialogueTurn } from './dialogue';

export const WINDOWS_COMMAND_LINE_LIMIT = 32_767;

export interface MossArgsOptions {
  modelDir: string;
  outputPath: string;
  hostsDir: string;
  referenceText: string;
  text: string;
}

export function buildMossArgs(options: MossArgsOptions): string[] {
  if (options.text.length > WINDOWS_COMMAND_LINE_LIMIT) {
    throw new Error(`MOSS dialogue is ${options.text.length} characters; Windows command lines are limited to ${WINDOWS_COMMAND_LINE_LIMIT} characters`);
  }
  return [
    '--task', 'clon',
    '--family', 'moss_ttsd',
    '--model', options.modelDir,
    '--backend', 'cuda',
    '--request-option', `voice_samples=${join(options.hostsDir, 'A.wav')},${join(options.hostsDir, 'B.wav')}`,
    '--request-option', `reference_text=${options.referenceText}`,
    '--request-option', 'language=English',
    '--seed', '7',
    '--text', options.text,
    '--out', options.outputPath,
  ];
}

export function buildMossReferenceText(passage: string): string {
  return `[S1] ${passage} [S2] ${passage}`;
}

export function loadMossDialogue(turns: readonly DialogueTurn[]): string {
  return toMossText(turns);
}
