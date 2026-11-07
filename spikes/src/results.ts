import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { run } from './proc';

export interface GpuInfo {
  name: string;
  driver: string;
}

export class GpuInfoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GpuInfoError';
  }
}

/**
 * Parses `nvidia-smi --query-gpu=name,driver_version --format=csv,noheader`
 * output. Uses the first device when several GPUs are reported.
 */
export function parseGpuInfo(output: string): GpuInfo {
  const line = output
    .split(/\r?\n/)
    .map((candidate) => candidate.trim())
    .find((candidate) => candidate.length > 0);
  const comma = line?.indexOf(',') ?? -1;
  if (line === undefined || comma === -1) {
    throw new GpuInfoError(`cannot parse GPU info output: ${JSON.stringify(output)}`);
  }
  const name = line.slice(0, comma).trim();
  const driver = line.slice(comma + 1).trim();
  if (name.length === 0 || driver.length === 0) {
    throw new GpuInfoError(`cannot parse GPU info output: ${JSON.stringify(output)}`);
  }
  return { name, driver };
}

/**
 * Reads the GPU name and driver version. Throws `GpuInfoError` when
 * `nvidia-smi` is missing, fails, or prints something unexpected.
 */
export async function queryGpuInfo(executable = 'nvidia-smi'): Promise<GpuInfo> {
  let result;
  try {
    result = await run(executable, ['--query-gpu=name,driver_version', '--format=csv,noheader'], {
      timeoutMs: 10_000,
    });
  } catch (error) {
    throw new GpuInfoError(`could not run ${executable}: ${(error as Error).message}`);
  }
  if (result.timedOut || result.code !== 0) {
    const detail = result.timedOut ? 'timed out' : `exited with code ${result.code}`;
    throw new GpuInfoError(`${executable} ${detail}: ${(result.stderr || result.stdout).trim()}`);
  }
  try {
    return parseGpuInfo(result.stdout);
  } catch (error) {
    throw new GpuInfoError(`${executable} returned unusable output: ${(error as Error).message}`);
  }
}

export interface WriteResultOptions {
  /** Where result files go. Default `spikes/results`. */
  resultsDir?: string;
  /** Clock override for tests. */
  now?: () => Date;
  /** GPU info to record. Queried from `nvidia-smi` when omitted. */
  gpu?: GpuInfo;
}

export interface WrittenResult {
  jsonPath: string;
  markdownPath: string;
}

const DEFAULT_RESULTS_DIR = fileURLToPath(new URL('../results', import.meta.url));

function formatLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Records a spike's measurements as `spikes/results/<spikeName>-<YYYY-MM-DD>.json`
 * plus a matching `.md` with a table. Both include the date, GPU name and
 * driver so results stay reproducible. Rerunning a spike on the same day
 * overwrites that day's files.
 */
export async function writeResult(
  spikeName: string,
  measurements: Record<string, unknown>,
  opts: WriteResultOptions = {},
): Promise<WrittenResult> {
  const resultsDir = opts.resultsDir ?? DEFAULT_RESULTS_DIR;
  const date = formatLocalDate(opts.now ? opts.now() : new Date());
  const gpu = opts.gpu ?? (await queryGpuInfo());

  mkdirSync(resultsDir, { recursive: true });
  const base = join(resultsDir, `${spikeName}-${date}`);

  const jsonPath = `${base}.json`;
  const payload = { spike: spikeName, date, gpu, measurements };
  writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const markdownPath = `${base}.md`;
  const measurementRows = Object.entries(measurements).map(
    ([key, value]) => `| ${key} | ${typeof value === 'string' ? value : JSON.stringify(value)} |`,
  );
  const markdown = [
    `# ${spikeName} · ${date}`,
    '',
    '## Environment',
    '',
    '| Field | Value |',
    '| --- | --- |',
    `| Date | ${date} |`,
    `| GPU | ${gpu.name} |`,
    `| Driver | ${gpu.driver} |`,
    '',
    '## Results',
    '',
    '| Measurement | Value |',
    '| --- | --- |',
    ...measurementRows,
    '',
  ].join('\n');
  writeFileSync(markdownPath, markdown, 'utf8');

  return { jsonPath, markdownPath };
}
