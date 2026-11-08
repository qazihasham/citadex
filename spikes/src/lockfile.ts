import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { sha256File } from './download';

export class LockfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LockfileError';
  }
}

export interface LockAsset {
  name: string;
  url: string;
  size: number;
  sha256: string;
  /** `github-digest` when GitHub published the digest the download was checked against. */
  sha256Source: 'github-digest' | 'computed';
}

export interface LockEntry {
  repo: string;
  tag: string;
  releaseUrl: string;
  /** The CUDA variant chosen at install time and what the driver reported then. */
  cuda: { chosen: string; driverReports: string };
  assets: LockAsset[];
  /** Install folder, relative to `runtimesDir`. */
  installDir: string;
  /** Engine executable, relative to `runtimesDir`. */
  exe: string;
  /** Directories holding CUDA runtime DLLs, relative to `runtimesDir`. */
  dllDirs: string[];
  installedAt: string;
}

export interface RuntimesLock {
  engines: Record<string, LockEntry>;
}

export const DEFAULT_LOCK_PATH = fileURLToPath(new URL('../runtimes.lock.json', import.meta.url));

/** Reads the lock file; a missing file is an empty lock, invalid JSON is an error. */
export function readLock(lockPath: string = DEFAULT_LOCK_PATH): RuntimesLock {
  if (!existsSync(lockPath)) {
    return { engines: {} };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(lockPath, 'utf8'));
  } catch (error) {
    throw new LockfileError(`runtimes lock file is not valid JSON: ${lockPath} (${(error as Error).message})`);
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || typeof (raw as { engines?: unknown }).engines !== 'object') {
    throw new LockfileError(`runtimes lock file must contain an "engines" object: ${lockPath}`);
  }
  return raw as RuntimesLock;
}

export function writeLock(lock: RuntimesLock, lockPath: string = DEFAULT_LOCK_PATH): void {
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

export type VerifyResult = { ok: true } | { ok: false; error: string };

/**
 * Checks that an engine recorded in the lock is really installed: every
 * asset zip is present in the install dir and still hashes to its recorded
 * sha256, and the engine executable exists. This is what makes
 * `npm run engines:install` idempotent.
 */
export async function verifyInstalled(entry: LockEntry, runtimesDir: string): Promise<VerifyResult> {
  const installDir = join(runtimesDir, entry.installDir);
  for (const asset of entry.assets) {
    const zipPath = join(installDir, asset.name);
    if (!existsSync(zipPath)) {
      return { ok: false, error: `missing asset ${entry.installDir}/${asset.name}` };
    }
    let sha256: string;
    try {
      sha256 = await sha256File(zipPath);
    } catch (error) {
      return { ok: false, error: `could not hash ${zipPath}: ${(error as Error).message}` };
    }
    if (sha256 !== asset.sha256) {
      return { ok: false, error: `asset ${entry.installDir}/${asset.name} has sha256 ${sha256}, expected ${asset.sha256}` };
    }
  }
  if (!existsSync(join(runtimesDir, entry.exe))) {
    return { ok: false, error: `missing executable ${entry.exe}` };
  }
  return { ok: true };
}
