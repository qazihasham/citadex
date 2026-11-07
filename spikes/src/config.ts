import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** Locations every spike uses. See `docs/adr/0003-storage-split-c-and-d.md`. */
export interface SpikeConfig {
  /** Models under test. Must already exist. */
  modelsDir: string;
  /** Engines are installed here (C:). Created if missing. */
  runtimesDir: string;
  /** Big scratch files for spikes (C:). Created if missing. */
  workDir: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const DEFAULT_CONFIG_PATH = fileURLToPath(new URL('../config.json', import.meta.url));

const REQUIRED_KEYS = ['modelsDir', 'runtimesDir', 'workDir'] as const;

/**
 * Reads `config.json` (by default `spikes/config.json`), validates it and
 * returns the three locations as absolute paths.
 *
 * `runtimesDir` and `workDir` are created if missing. A missing key, a
 * `modelsDir` that does not exist, or a directory that cannot be created
 * throws a `ConfigError` naming the key or path.
 */
export function loadConfig(configPath: string = DEFAULT_CONFIG_PATH): SpikeConfig {
  if (!existsSync(configPath)) {
    throw new ConfigError(
      `config file not found: ${configPath}. Copy config.example.json to config.json and edit it.`,
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new ConfigError(`config file is not valid JSON: ${configPath} (${(error as Error).message})`);
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ConfigError(`config file must contain a JSON object: ${configPath}`);
  }

  const config = raw as Record<string, unknown>;
  for (const key of REQUIRED_KEYS) {
    if (typeof config[key] !== 'string' || (config[key] as string).length === 0) {
      throw new ConfigError(`config file ${configPath} is missing required key "${key}".`);
    }
  }

  const modelsDir = resolve(config.modelsDir as string);
  const runtimesDir = resolve(config.runtimesDir as string);
  const workDir = resolve(config.workDir as string);

  if (!existsSync(modelsDir)) {
    throw new ConfigError(`modelsDir "${modelsDir}" does not exist. Set it to the models directory from config.example.json.`);
  }

  for (const [key, dir] of [
    ['runtimesDir', runtimesDir],
    ['workDir', workDir],
  ] as const) {
    try {
      mkdirSync(dir, { recursive: true });
    } catch (error) {
      throw new ConfigError(`could not create ${key} "${dir}": ${(error as Error).message}`);
    }
  }

  return { modelsDir, runtimesDir, workDir };
}
