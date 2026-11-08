import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface VoicePick {
  id: string;
  name: string;
  description: string;
  source: string;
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

export function loadVoicePicks(path: string = DEFAULT_PICKS_PATH): VoicePick[] {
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
    return { id: entry.id, name: entry.name, description: entry.description, source: entry.source };
  });
}

export function previewLine(name: string): string {
  return `Hi, I'm ${name}. Welcome to Citadex! Today we're digging into how sleep shapes memory, so let's get started.`;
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
    };
  });
  return { voices };
}

export function shouldBuildVoicePreview(previewExists: boolean, force = false): boolean {
  return force || !previewExists;
}
