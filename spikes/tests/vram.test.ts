import { describe, it, expect } from 'vitest';
import { parseMemoryUsedMiB, queryMemoryUsedMiB, VramSampler, VramQueryError } from '../src/vram';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Recorded on this machine (RTX 4070, driver 595.79) with:
//   nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits
const RECORDED_MEMORY_USED = '1439\r\n';

describe('parseMemoryUsedMiB', () => {
  it('parses the recorded nvidia-smi output', () => {
    expect(parseMemoryUsedMiB(RECORDED_MEMORY_USED)).toBe(1439);
  });

  it('uses the first device when several GPUs are reported', () => {
    expect(parseMemoryUsedMiB('958\r\n24576\r\n')).toBe(958);
  });

  it('throws on output it cannot parse', () => {
    expect(() => parseMemoryUsedMiB('N/A\r\n')).toThrow(VramQueryError);
    expect(() => parseMemoryUsedMiB('')).toThrow(VramQueryError);
  });
});

describe('queryMemoryUsedMiB', () => {
  it('rejects with a clear error when nvidia-smi is missing', async () => {
    await expect(queryMemoryUsedMiB('cit5-definitely-missing-exe')).rejects.toThrow(VramQueryError);
    await expect(queryMemoryUsedMiB('cit5-definitely-missing-exe')).rejects.toThrow(
      /cit5-definitely-missing-exe/,
    );
  });
});

describe('VramSampler', () => {
  it('reports baseline, peak and delta in MiB from polls between start and stop', async () => {
    let value = 100;
    const query = () => {
      value += 50;
      return Promise.resolve(value);
    };
    const sampler = new VramSampler({ query, intervalMs: 5 });

    const start = await sampler.start();
    await sleep(150);
    const stop = await sampler.stop();

    expect(start).toEqual({ ok: true });
    expect(stop.ok).toBe(true);
    if (!stop.ok) return;
    expect(stop.sample.baselineMiB).toBe(150);
    expect(stop.sample.peakMiB).toBeGreaterThanOrEqual(250);
    expect(stop.sample.deltaMiB).toBe(stop.sample.peakMiB - stop.sample.baselineMiB);
    expect(stop.sample.sampleCount).toBeGreaterThanOrEqual(5);
  });

  it('never lets peak fall below baseline', async () => {
    let value = 500;
    const query = () => {
      const current = value;
      value -= 50;
      return Promise.resolve(current);
    };
    const sampler = new VramSampler({ query, intervalMs: 5 });

    await sampler.start();
    await sleep(60);
    const stop = await sampler.stop();

    expect(stop.ok).toBe(true);
    if (!stop.ok) return;
    expect(stop.sample).toEqual({ baselineMiB: 500, peakMiB: 500, deltaMiB: 0, sampleCount: expect.any(Number) });
  });

  it('returns an error instead of crashing when the query fails', async () => {
    const query = () => Promise.reject(new Error('spawn nvidia-smi ENOENT'));
    const sampler = new VramSampler({ query, intervalMs: 5 });

    const start = await sampler.start();

    expect(start.ok).toBe(false);
    if (!start.ok) {
      expect(start.error).toMatch(/nvidia-smi/);
    }
    const stop = await sampler.stop();
    expect(stop.ok).toBe(false);
  });

  it('refuses to stop before a successful start', async () => {
    const sampler = new VramSampler({ query: () => Promise.resolve(1) });

    const stop = await sampler.stop();

    expect(stop.ok).toBe(false);
    if (!stop.ok) {
      expect(stop.error).toMatch(/start/);
    }
  });

  it('refuses to start twice while running', async () => {
    const sampler = new VramSampler({ query: () => Promise.resolve(1), intervalMs: 50 });

    const first = await sampler.start();
    const second = await sampler.start();
    await sampler.stop();

    expect(first).toEqual({ ok: true });
    expect(second.ok).toBe(false);
  });
});
