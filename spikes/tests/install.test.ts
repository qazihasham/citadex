import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findExecutable } from '../src/install';

const tempRoots: string[] = [];

afterEach(() => {
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('findExecutable', () => {
  it('finds the expected engine executable in an extracted subfolder', () => {
    const root = mkdtempSync(join(tmpdir(), 'cit6-exe-'));
    tempRoots.push(root);
    mkdirSync(join(root, 'bin'), { recursive: true });
    writeFileSync(join(root, 'bin', 'sd-cli.exe'), 'binary');

    expect(findExecutable(root, 'sd-cli.exe')).toBe(join('bin', 'sd-cli.exe'));
  });

  it('returns null when the expected engine executable is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'cit6-exe-'));
    tempRoots.push(root);

    expect(findExecutable(root, 'audiocpp_cli.exe')).toBeNull();
  });
});
