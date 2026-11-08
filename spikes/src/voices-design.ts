import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface HostVoice {
  id: 'A' | 'B';
  role: string;
  description: string;
}

export interface HostVoices {
  passage: string;
  hosts: [HostVoice, HostVoice];
}

export interface VoiceDesignArgsOptions {
  modelDir: string;
  outputPath: string;
  description: string;
  text: string;
  seed: number;
}

export function buildVoiceDesignArgs(options: VoiceDesignArgsOptions): string[] {
  return [
    '--task', 'vdes',
    '--family', 'qwen3_tts',
    '--model', options.modelDir,
    '--backend', 'cuda',
    '--instruct', options.description,
    '--text', options.text,
    '--language', 'en',
    '--seed', String(options.seed),
    '--out', options.outputPath,
  ];
}

const DEFAULT_HOSTS_PATH = fileURLToPath(new URL('../voices/hosts.json', import.meta.url));

export function loadHostVoices(path: string = DEFAULT_HOSTS_PATH): HostVoices {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`could not load hosts file ${path}: ${(error as Error).message}`);
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`hosts file must contain an object: ${path}`);
  }
  const value = raw as Record<string, unknown>;
  if (typeof value.passage !== 'string' || value.passage.trim().length === 0 || !Array.isArray(value.hosts)) {
    throw new Error(`hosts file must contain a passage and hosts array: ${path}`);
  }
  if (value.hosts.length !== 2) throw new Error(`hosts file must define exactly two hosts: ${path}`);

  const hosts = value.hosts.map((host: unknown, index: number) => {
    if (typeof host !== 'object' || host === null || Array.isArray(host)) {
      throw new Error(`hosts file entry ${index + 1} must be an object: ${path}`);
    }
    const entry = host as Record<string, unknown>;
    if ((entry.id !== 'A' && entry.id !== 'B') || typeof entry.role !== 'string' || entry.role.trim().length === 0 ||
      typeof entry.description !== 'string' || entry.description.trim().length === 0) {
      throw new Error(`hosts file entry ${index + 1} must have id A or B, a role and a description: ${path}`);
    }
    return { id: entry.id, role: entry.role, description: entry.description } as HostVoice;
  });
  if (hosts[0].id !== 'A' || hosts[1].id !== 'B') {
    throw new Error(`hosts file entries must be ordered A then B: ${path}`);
  }
  return { passage: value.passage, hosts: hosts as [HostVoice, HostVoice] };
}
