import { readFileSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface VoicePick {
  id: string;
  name: string;
  description: string;
  source: string;
  referenceText: string;
}

export interface VoiceCatalogueEntry extends Omit<VoicePick, 'source'> {
  reference: string;
  preview: string;
  previewSeconds: number;
}

export interface VoiceCatalogue {
  voices: VoiceCatalogueEntry[];
}

const DEFAULT_PICKS_PATH = fileURLToPath(new URL('../voices/library-picks.json', import.meta.url));

export function loadVoicePicks(sourceRoot: string, path: string = DEFAULT_PICKS_PATH): VoicePick[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`could not load Voice picks ${path}: ${(error as Error).message}`);
  }
  if (!Array.isArray(raw)) throw new Error(`Voice picks must contain an array: ${path}`);
  return raw.map((pick: unknown, index) => {
    if (typeof pick !== 'object' || pick === null || Array.isArray(pick)) {
      throw new Error(`Voice pick ${index + 1} must be an object: ${path}`);
    }
    const entry = pick as Record<string, unknown>;
    if (typeof entry.id !== 'string' || !/^[a-z0-9-]+$/.test(entry.id) ||
      typeof entry.name !== 'string' || !entry.name.trim() ||
      typeof entry.description !== 'string' || !entry.description.trim() ||
      typeof entry.source !== 'string' || !entry.source.trim()) {
      throw new Error(`Voice pick ${index + 1} must have an id, name, description and source: ${path}`);
    }
    const transcriptPath = join(sourceRoot, dirname(entry.source), `${basename(entry.source, extname(entry.source))}.txt`);
    let referenceText: string;
    try {
      referenceText = readFileSync(transcriptPath, 'utf8');
    } catch (error) {
      throw new Error(`Voice pick ${entry.id} transcript not found at ${transcriptPath}: ${(error as Error).message}`);
    }
    return { id: entry.id, name: entry.name, description: entry.description, source: entry.source, referenceText };
  });
}

export function previewLine(name: string): string {
  return `Hi, I'm ${name}. Welcome to Citadex! Today we're digging into how sleep shapes memory, so let's get started.`;
}

export function maxSpeechSeconds(text: string): number {
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
  return words / 2 + 2;
}

export function buildVoiceCatalogue(picks: readonly VoicePick[], previewSeconds: ReadonlyMap<string, number>): VoiceCatalogue {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const pick of picks) {
    const normalizedName = pick.name.toLocaleLowerCase('en-US');
    if (ids.has(pick.id) || names.has(normalizedName)) throw new Error('Voice ids and names must be unique');
    ids.add(pick.id);
    names.add(normalizedName);
  }
  const voices = picks.map((pick) => {
    const seconds = previewSeconds.get(pick.id);
    if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error(`Voice ${pick.id} is missing a valid preview duration`);
    }
    return {
      id: pick.id,
      name: pick.name,
      description: pick.description,
      reference: `${pick.id}/reference.wav`,
      preview: `${pick.id}/preview.wav`,
      previewSeconds: seconds,
      referenceText: pick.referenceText,
    };
  });
  return { voices };
}

export function shouldBuildVoicePreview(previewExists: boolean, force = false): boolean {
  return force || !previewExists;
}

export interface HiggsAudioArgsOptions {
  modelDir: string;
  referencePath: string;
  referenceText: string;
  outputPath: string;
  text: string;
  seed: number;
}

export function buildHiggsAudioArgs(options: HiggsAudioArgsOptions): string[] {
  return [
    '--task', 'tts', '--family', 'higgs_audio_tts', '--model', options.modelDir, '--backend', 'cuda',
    '--voice-ref', options.referencePath, '--reference-text', options.referenceText,
    '--request-option', `seed=${options.seed}`, '--text', options.text, '--out', options.outputPath,
  ];
}

export async function renderHiggsWithSeedRetries<T>(render: (seed: number) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (const seed of [11, 23, 7]) {
    try {
      return await render(seed);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}



export const DEFAULT_HIGGS_MODEL_FOLDER = 'Higgs-Audio-v3-TTS-4B-GGUF';

export interface VoiceLibraryBuildOptions {
  modelFolder: string;
  force: boolean;
}

export function parseVoiceLibraryBuildArgs(args: readonly string[]): VoiceLibraryBuildOptions {
  let modelFolder = DEFAULT_HIGGS_MODEL_FOLDER;
  let force = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--force') {
      force = true;
    } else if (argument === '--model') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--model requires a folder name');
      modelFolder = value;
      index += 1;
    } else {
      throw new Error(`unknown argument: ${argument}`);
    }
  }
  return { modelFolder, force };
}
