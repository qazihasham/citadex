import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { readLock, writeLock, verifyInstalled, LockfileError, type LockEntry } from '../src/lockfile';

const tempRoots: string[] = [];

afterEach(() => {
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cit6-lock-'));
  tempRoots.push(dir);
  return dir;
}

function entry(overrides: Partial<LockEntry> = {}): LockEntry {
  return {
    repo: 'ggml-org/llama.cpp',
    tag: 'b12192',
    releaseUrl: 'https://github.com/ggml-org/llama.cpp/releases/tag/b12192',
    cuda: { chosen: '13.5', driverReports: '13.2' },
    assets: [
      {
        name: 'llama-b12192-bin-win-cuda-13.5-x64.zip',
        url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12192/llama-b12192-bin-win-cuda-13.5-x64.zip',
        size: 170780016,
        sha256: 'd7b18ab8895df5138a1c1ae18b1478ecad5bdfca5be331c02904d511169c076c',
        sha256Source: 'github-digest',
      },
    ],
    installDir: 'llama.cpp/b12192',
    exe: 'llama.cpp/b12192/bin/llama-server.exe',
    dllDirs: ['llama.cpp/b12192/cudart-llama-bin-win-cuda-13.5-x64'],
    installedAt: '2026-11-08T02:00:00.000Z',
    ...overrides,
  };
}

function installedEngine(): { runtimesDir: string; lock: LockEntry } {
  const runtimesDir = tempDir();
  const e = entry();
  const installDir = join(runtimesDir, e.installDir);
  mkdirSync(installDir, { recursive: true });
  const body = Buffer.from('fake zip bytes');
  writeFileSync(join(installDir, e.assets[0].name), body);
  e.assets[0].sha256 = createHash('sha256').update(body).digest('hex');
  mkdirSync(join(runtimesDir, 'llama.cpp/b12192/bin'), { recursive: true });
  writeFileSync(join(runtimesDir, e.exe), 'fake exe');
  return { runtimesDir, lock: e };
}

describe('readLock / writeLock', () => {
  it('round-trips a lock with one engine', () => {
    const dir = tempDir();
    const path = join(dir, 'runtimes.lock.json');
    const lock = { engines: { 'llama.cpp': entry() } };

    writeLock(lock, path);
    expect(readLock(path)).toEqual(lock);
  });

  it('treats a missing lock file as empty', () => {
    expect(readLock(join(tempDir(), 'nope.json'))).toEqual({ engines: {} });
  });

  it('fails clearly on a lock file that is not valid JSON', () => {
    const dir = tempDir();
    const path = join(dir, 'runtimes.lock.json');
    writeFileSync(path, '{not json', 'utf8');
    expect(() => readLock(path)).toThrow(LockfileError);
  });
});

describe('verifyInstalled', () => {
  it('passes when every asset hashes to its recorded sha256 and the exe exists', async () => {
    const { runtimesDir, lock } = installedEngine();
    await expect(verifyInstalled(lock, runtimesDir)).resolves.toEqual({ ok: true });
  });

  it('fails when an asset hash does not match', async () => {
    const { runtimesDir, lock } = installedEngine();
    lock.assets[0].sha256 = '0'.repeat(64);
    const result = await verifyInstalled(lock, runtimesDir);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/sha256/);
  });

  it('fails when the zip is missing', async () => {
    const { runtimesDir, lock } = installedEngine();
    const { rmSync } = await import('node:fs');
    rmSync(join(runtimesDir, lock.installDir, lock.assets[0].name));
    const result = await verifyInstalled(lock, runtimesDir);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/missing asset/);
  });

  it('fails when the executable is missing', async () => {
    const { runtimesDir, lock } = installedEngine();
    const { rmSync } = await import('node:fs');
    rmSync(join(runtimesDir, lock.exe));
    const result = await verifyInstalled(lock, runtimesDir);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/missing executable/);
  });
});
