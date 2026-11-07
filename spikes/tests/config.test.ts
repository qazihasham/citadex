import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, writeFileSync as write } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { loadConfig } from '../src/config';

const tempRoots: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cit5-config-'));
  tempRoots.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function writeConfig(dir: string, config: unknown): string {
  const configPath = join(dir, 'config.json');
  writeFileSync(configPath, JSON.stringify(config), 'utf8');
  return configPath;
}

describe('loadConfig', () => {
  it('returns the three paths and creates runtimesDir and workDir when missing', () => {
    const tmp = makeTempDir();
    const modelsDir = join(tmp, 'models');
    mkdirSync(modelsDir);
    const runtimesDir = join(tmp, 'Citadex', 'runtimes');
    const workDir = join(tmp, 'spike-work');
    const configPath = writeConfig(tmp, { modelsDir, runtimesDir, workDir });

    const config = loadConfig(configPath);

    expect(config).toEqual({ modelsDir, runtimesDir, workDir });
    expect(existsSync(runtimesDir)).toBe(true);
    expect(existsSync(workDir)).toBe(true);
  });

  it('fails naming a missing key', () => {
    const tmp = makeTempDir();
    const configPath = writeConfig(tmp, {
      modelsDir: tmp,
      runtimesDir: join(tmp, 'runtimes'),
    });

    expect(() => loadConfig(configPath)).toThrow(/workDir/);
  });

  it('fails naming a modelsDir that does not exist', () => {
    const tmp = makeTempDir();
    const missingModelsDir = join(tmp, 'no-such-models-dir');
    const configPath = writeConfig(tmp, {
      modelsDir: missingModelsDir,
      runtimesDir: join(tmp, 'runtimes'),
      workDir: join(tmp, 'work'),
    });

    expect(() => loadConfig(configPath)).toThrow(new RegExp(missingModelsDir.replace(/\\/g, '\\\\')));
  });

  it('fails with setup guidance when the config file itself is missing', () => {
    const tmp = makeTempDir();

    expect(() => loadConfig(join(tmp, 'config.json'))).toThrow(/config\.example\.json/);
  });

  it('fails clearly when the config file is not valid JSON', () => {
    const tmp = makeTempDir();
    const configPath = join(tmp, 'config.json');
    write(configPath, '{not valid json', 'utf8');

    expect(() => loadConfig(configPath)).toThrow(/valid JSON/);
  });

  it('fails clearly when a directory cannot be created', () => {
    const tmp = makeTempDir();
    const notADir = join(tmp, 'file.txt');
    writeFileSync(notADir, 'x', 'utf8');
    const configPath = writeConfig(tmp, {
      modelsDir: tmp,
      runtimesDir: join(notADir, 'runtimes'),
      workDir: join(tmp, 'work'),
    });

    expect(() => loadConfig(configPath)).toThrow(/runtimesDir/);
  });
});

describe('config.example.json', () => {
  it('documents the three required keys with the agreed locations', async () => {
    const exampleUrl = new URL('../config.example.json', import.meta.url);
    const example = JSON.parse(await readFile(exampleUrl, 'utf8'));

    expect(example).toEqual({
      modelsDir: 'D:\\Desktop\\Local NotebookLM\\models',
      runtimesDir: 'C:\\Citadex\\runtimes',
      workDir: 'C:\\Citadex\\spike-work',
    });
  });
});
