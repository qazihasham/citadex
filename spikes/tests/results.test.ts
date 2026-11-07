import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { parseGpuInfo, queryGpuInfo, writeResult, GpuInfoError } from '../src/results';

// Recorded on this machine (RTX 4070) with:
//   nvidia-smi --query-gpu=name,driver_version --format=csv,noheader
const RECORDED_GPU_INFO = 'NVIDIA GeForce RTX 4070, 595.79\r\n';

const tempRoots: string[] = [];

afterEach(() => {
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('parseGpuInfo', () => {
  it('parses the recorded nvidia-smi output', () => {
    expect(parseGpuInfo(RECORDED_GPU_INFO)).toEqual({
      name: 'NVIDIA GeForce RTX 4070',
      driver: '595.79',
    });
  });

  it('throws on output it cannot parse', () => {
    expect(() => parseGpuInfo('')).toThrow(GpuInfoError);
    expect(() => parseGpuInfo('no comma here\r\n')).toThrow(GpuInfoError);
    expect(() => parseGpuInfo('OnlyAName,\r\n')).toThrow(GpuInfoError);
  });
});

describe('queryGpuInfo', () => {
  it('rejects with a clear error when nvidia-smi is missing', async () => {
    await expect(queryGpuInfo('cit5-definitely-missing-exe')).rejects.toThrow(GpuInfoError);
    await expect(queryGpuInfo('cit5-definitely-missing-exe')).rejects.toThrow(/cit5-definitely-missing-exe/);
  });
});

describe('writeResult', () => {
  it('writes a dated json result and a markdown table with the environment', async () => {
    const resultsDir = mkdtempSync(join(tmpdir(), 'cit5-results-'));
    tempRoots.push(resultsDir);

    const written = await writeResult(
      'smoke-vram',
      { baselineMiB: 958, peakMiB: 2600, deltaMiB: 1642, engine: 'llama.cpp' },
      {
        resultsDir,
        now: () => new Date(2026, 10, 8, 14, 5, 0),
        gpu: { name: 'Fake GPU', driver: '1.2.3' },
      },
    );

    expect(written.jsonPath).toBe(join(resultsDir, 'smoke-vram-2026-11-08.json'));
    expect(written.markdownPath).toBe(join(resultsDir, 'smoke-vram-2026-11-08.md'));

    const json = JSON.parse(readFileSync(written.jsonPath, 'utf8'));
    expect(json).toEqual({
      spike: 'smoke-vram',
      date: '2026-11-08',
      gpu: { name: 'Fake GPU', driver: '1.2.3' },
      measurements: { baselineMiB: 958, peakMiB: 2600, deltaMiB: 1642, engine: 'llama.cpp' },
    });

    const markdown = readFileSync(written.markdownPath, 'utf8');
    expect(markdown).toContain('# smoke-vram · 2026-11-08');
    expect(markdown).toContain('| Date | 2026-11-08 |');
    expect(markdown).toContain('| GPU | Fake GPU |');
    expect(markdown).toContain('| Driver | 1.2.3 |');
    expect(markdown).toContain('| baselineMiB | 958 |');
    expect(markdown).toContain('| deltaMiB | 1642 |');
    expect(markdown).toContain('| engine | llama.cpp |');
  });
});
