import { run } from './proc';

export class CudaVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CudaVersionError';
  }
}

/**
 * Parses the `CUDA Version: X.Y` field from plain `nvidia-smi` output — the
 * newest CUDA version the installed driver reports it supports. Throws
 * `CudaVersionError` when the field is missing or malformed.
 */
export function parseCudaVersion(banner: string): string {
  const match = banner.match(/CUDA Version:\s*(\d+\.\d+)/);
  if (match === null) {
    throw new CudaVersionError(`cannot find "CUDA Version" in nvidia-smi output: ${JSON.stringify(banner.slice(0, 200))}`);
  }
  return match[1];
}

/**
 * Runs `nvidia-smi` and returns the CUDA version the driver reports it
 * supports (for example `13.2`). Throws `CudaVersionError` when `nvidia-smi`
 * is missing, fails or prints no CUDA version.
 */
export async function queryDriverCudaVersion(executable = 'nvidia-smi'): Promise<string> {
  let result;
  try {
    result = await run(executable, [], { timeoutMs: 10_000 });
  } catch (error) {
    throw new CudaVersionError(`could not run ${executable}: ${(error as Error).message}`);
  }
  if (result.timedOut || result.code !== 0) {
    const detail = result.timedOut ? 'timed out' : `exited with code ${result.code}`;
    throw new CudaVersionError(`${executable} ${detail}: ${(result.stderr || result.stdout).trim()}`);
  }
  try {
    return parseCudaVersion(result.stdout);
  } catch (error) {
    throw new CudaVersionError(`${executable} returned unusable output: ${(error as Error).message}`);
  }
}
