import { spawn, type ChildProcess } from 'node:child_process';

export interface RunResult {
  /** Process exit code, or null if the process was killed on timeout. */
  code: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  /** Wall-clock time from spawn to exit, in milliseconds. */
  wallMs: number;
}

export class ProcessStartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProcessStartError';
  }
}

export interface RunOptions {
  /** Kill the process and report `timedOut` after this many milliseconds. */
  timeoutMs?: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

/**
 * Starts a command and resolves with its exit code, stdout, stderr and wall
 * time. Rejects with `ProcessStartError` only when the command cannot be
 * started (for example the executable is missing).
 */
export function run(command: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  return new Promise<RunResult>((resolve, reject) => {
    const start = performance.now();
    let child: ChildProcess;
    try {
      child = spawn(command, args, { cwd: opts.cwd, env: opts.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    } catch (error) {
      reject(new ProcessStartError(`could not start "${command}": ${(error as Error).message}`));
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => (stdout += chunk));
    child.stderr?.on('data', (chunk: string) => (stderr += chunk));

    const timer =
      opts.timeoutMs !== undefined
        ? setTimeout(() => {
            timedOut = true;
            child.kill();
          }, opts.timeoutMs)
        : null;

    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(new ProcessStartError(`could not start "${command}": ${error.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({
        code,
        timedOut,
        stdout,
        stderr,
        wallMs: performance.now() - start,
      });
    });
  });
}

export type HttpWaitResult = { ok: true; status: number } | { ok: false; error: string };

export interface WaitForHttpOptions {
  /** Milliseconds to wait between attempts. Default 250. */
  intervalMs?: number;
  signal?: AbortSignal;
}

/**
 * Waits until a server answers at `url` with any HTTP status. Any response
 * counts as answering; connection failures are retried until `timeoutMs`.
 */
export async function waitForHttp(
  url: string,
  timeoutMs: number,
  opts: WaitForHttpOptions = {},
): Promise<HttpWaitResult> {
  const intervalMs = opts.intervalMs ?? 250;
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no attempt made';

  for (;;) {
    if (opts.signal?.aborted) return { ok: false, error: `server at ${url} readiness wait was cancelled` };
    const remaining = deadline - Date.now();
    try {
      const timeoutSignal = AbortSignal.timeout(Math.max(1, Math.min(1000, remaining)));
      const signal = opts.signal ? AbortSignal.any([opts.signal, timeoutSignal]) : timeoutSignal;
      const response = await fetch(url, { signal });
      return { ok: true, status: response.status };
    } catch (error) {
      lastError = (error as Error).message;
    }
    if (Date.now() >= deadline) {
      return { ok: false, error: `server at ${url} did not answer within ${timeoutMs} ms (last error: ${lastError})` };
    }
    await new Promise((resolve) => setTimeout(resolve, Math.max(1, Math.min(intervalMs, deadline - Date.now()))));
  }
}
