import { run } from './proc';

/** Polled by `VramSampler` roughly every `intervalMs` milliseconds. */
export type VramQuery = () => Promise<number>;

export class VramQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VramQueryError';
  }
}

/**
 * Parses `nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits`
 * output. Uses the first device when several GPUs are reported.
 */
export function parseMemoryUsedMiB(output: string): number {
  const firstLine = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (firstLine === undefined || !/^\d+$/.test(firstLine)) {
    throw new VramQueryError(`cannot parse memory.used output: ${JSON.stringify(output)}`);
  }
  return Number.parseInt(firstLine, 10);
}

/**
 * Reads the GPU's current memory usage in MiB. Throws `VramQueryError` when
 * `nvidia-smi` is missing, fails, or prints something unexpected.
 */
export async function queryMemoryUsedMiB(executable = 'nvidia-smi'): Promise<number> {
  let result;
  try {
    result = await run(
      executable,
      ['--query-gpu=memory.used', '--format=csv,noheader,nounits'],
      { timeoutMs: 10_000 },
    );
  } catch (error) {
    throw new VramQueryError(`could not run ${executable}: ${(error as Error).message}`);
  }
  if (result.timedOut || result.code !== 0) {
    const detail = result.timedOut ? 'timed out' : `exited with code ${result.code}`;
    throw new VramQueryError(`${executable} ${detail}: ${(result.stderr || result.stdout).trim()}`);
  }
  try {
    return parseMemoryUsedMiB(result.stdout);
  } catch (error) {
    throw new VramQueryError(`${executable} returned unusable output: ${(error as Error).message}`);
  }
}

export interface VramSample {
  /** MiB used before monitoring started. */
  baselineMiB: number;
  /** Highest MiB seen, including the baseline. */
  peakMiB: number;
  /** Peak minus baseline. */
  deltaMiB: number;
  /** Number of polls between start and stop (baseline not counted). */
  sampleCount: number;
}

export type VramStartResult = { ok: true } | { ok: false; error: string };
export type VramStopResult = { ok: true; sample: VramSample } | { ok: false; error: string };

export interface VramSamplerOptions {
  /** MiB query. Defaults to `queryMemoryUsedMiB` via `nvidia-smi`. */
  query?: VramQuery;
  /** Poll interval in milliseconds. Default 200. */
  intervalMs?: number;
}

/**
 * Samples GPU memory usage while a spike runs. `start()` takes a baseline
 * reading before monitoring begins and polls about every `intervalMs`
 * milliseconds; `stop()` stops polling and returns baseline, peak and
 * peak minus baseline in MiB. If the query cannot be run (for example
 * `nvidia-smi` is missing), `start()` returns an error instead of crashing.
 */
export class VramSampler {
  private readonly query: VramQuery;
  private readonly intervalMs: number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pollPromise: Promise<void> | null = null;
  private running = false;
  private baselineMiB = 0;
  private peakMiB = 0;
  private sampleCount = 0;

  constructor(opts: VramSamplerOptions = {}) {
    this.query = opts.query ?? queryMemoryUsedMiB;
    this.intervalMs = opts.intervalMs ?? 200;
  }

  async start(): Promise<VramStartResult> {
    if (this.running) {
      return { ok: false, error: 'VramSampler.start() called while already running' };
    }
    let baseline: number;
    try {
      baseline = await this.query();
    } catch (error) {
      return { ok: false, error: `could not sample VRAM: ${(error as Error).message}` };
    }
    this.baselineMiB = baseline;
    this.peakMiB = baseline;
    this.sampleCount = 0;
    this.running = true;
    this.timer = setInterval(() => this.tick(), this.intervalMs);
    this.timer.unref();
    return { ok: true };
  }

  async stop(): Promise<VramStopResult> {
    if (!this.running) {
      return { ok: false, error: 'VramSampler.stop() called without a successful start()' };
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    if (this.pollPromise) {
      await this.pollPromise;
    }
    return {
      ok: true,
      sample: {
        baselineMiB: this.baselineMiB,
        peakMiB: this.peakMiB,
        deltaMiB: this.peakMiB - this.baselineMiB,
        sampleCount: this.sampleCount,
      },
    };
  }

  private tick(): void {
    if (this.pollPromise) return;
    this.pollPromise = this.poll();
  }

  private async poll(): Promise<void> {
    try {
      const used = await this.query();
      this.sampleCount += 1;
      if (used > this.peakMiB) this.peakMiB = used;
    } catch {
      // A failed poll is skipped; the next tick tries again.
    }
    this.pollPromise = null;
  }
}
