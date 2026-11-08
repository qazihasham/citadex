import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface FixedVoice {
  name: string;
  description: string;
  clip: 'A.wav' | 'B.wav';
}

export interface VoiceLibrarySlot {
  name: string;
  description: string;
}

export interface VoiceLibrary {
  fixedVoices: FixedVoice[];
  slots: VoiceLibrarySlot[];
}

const DEFAULT_LIBRARY_PATH = fileURLToPath(new URL('../voices/library.json', import.meta.url));

export function loadVoiceLibrary(path: string = DEFAULT_LIBRARY_PATH): VoiceLibrary {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`could not load Voice library file ${path}: ${(error as Error).message}`);
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`Voice library file must contain an object: ${path}`);
  }

  const value = raw as Record<string, unknown>;
  if (!Array.isArray(value.fixedVoices) || !Array.isArray(value.slots)) {
    throw new Error(`Voice library file must contain fixedVoices and slots arrays: ${path}`);
  }
  const fixedVoices = value.fixedVoices.map((voice: unknown, index) => {
    if (typeof voice !== 'object' || voice === null || Array.isArray(voice)) {
      throw new Error(`Voice library fixed Voice ${index + 1} must be an object: ${path}`);
    }
    const entry = voice as Record<string, unknown>;
    if (typeof entry.name !== 'string' || !entry.name.trim() || typeof entry.description !== 'string' ||
      !entry.description.trim() || (entry.clip !== 'A.wav' && entry.clip !== 'B.wav')) {
      throw new Error(`Voice library fixed Voice ${index + 1} must have a name, description and A.wav or B.wav clip: ${path}`);
    }
    return { name: entry.name, description: entry.description, clip: entry.clip } as FixedVoice;
  });
  const slots = value.slots.map((slot: unknown, index) => {
    if (typeof slot !== 'object' || slot === null || Array.isArray(slot)) {
      throw new Error(`Voice library slot ${index + 1} must be an object: ${path}`);
    }
    const entry = slot as Record<string, unknown>;
    if (typeof entry.name !== 'string' || !entry.name.trim() || typeof entry.description !== 'string' || !entry.description.trim()) {
      throw new Error(`Voice library slot ${index + 1} must have a name and description: ${path}`);
    }
    return { name: entry.name, description: entry.description };
  });
  if (fixedVoices.length !== 2 || fixedVoices[0].clip !== 'A.wav' || fixedVoices[1].clip !== 'B.wav') {
    throw new Error(`Voice library must list fixed A.wav and B.wav Voices in order: ${path}`);
  }
  if (slots.length !== 6) throw new Error(`Voice library must define exactly six candidate slots: ${path}`);
  return { fixedVoices, slots };
}
