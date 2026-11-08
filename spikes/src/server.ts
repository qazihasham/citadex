import { spawn, type ChildProcess } from 'node:child_process';
import { run } from './proc';

export interface EngineProcessOptions {
  cwd?: string;
  /** Full environment for the child. Callers merge `PATH` themselves. */
  env?: NodeJS.ProcessEnv;
}

export type WaitLineResult = { ok: true; elapsedMs: number; line: string } | { ok: false; error: string };
export type WaitExitResult = { ok: true; code: number | null; timedOut: boolean; wallMs: number } | { ok: false; error: string };
export type StopResult = { ok: true; code: number | null; wallMs: number } | { ok: false; error: string };
export type StartResult = { ok: true } | { ok: false; error: string };

interface LineWaiter {
  pattern: RegExp;
  resolve: (result: WaitLineResult) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

/**
 * A spawned engine process that can be watched while it runs and stopped
 * afterwards. `stop()` kills the whole process tree on Windows via
 * `taskkill /T /F /PID <pid>`, because `ChildProcess.kill()` only kills the
 * top process and engine servers spawn helper processes of their own.
 * CIT-5's `run()` is for short commands; this is for long-running engines.
 */
export class EngineProcess {
  private child: ChildProcess | null = null;
  private startedAt = 0;
  private startError: string | null = null;
  private stdoutBuf = '';
  private stderrBuf = '';
  private lineWaiters: LineWaiter[] = [];
  private exitWaiters: { resolve: (result: WaitExitResult) => void }[] = [];
  private exitCode: number | null = null;
  private exited = false;

  get pid(): number | null {
    return this.child?.pid ?? null;
  }

  get stdout(): string {
    return this.stdoutBuf;
  }

  get stderr(): string {
    return this.stderrBuf;
  }

  start(command: string, args: string[], opts: EngineProcessOptions = {}): StartResult {
    if (this.child) {
      return { ok: false, error: 'EngineProcess.start() called while already running' };
    }
    this.startedAt = performance.now();
    try {
      this.child = spawn(command, args, {
        cwd: opts.cwd,
        env: opts.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (error) {
      this.startError = `could not start "${command}": ${(error as Error).message}`;
      return { ok: false, error: this.startError };
    }

    this.child.stdout?.setEncoding('utf8');
    this.child.stderr?.setEncoding('utf8');
    this.child.stdout?.on('data', (chunk: string) => {
      this.stdoutBuf += chunk;
      this.checkWaiters();
    });
    this.child.stderr?.on('data', (chunk: string) => {
      this.stderrBuf += chunk;
      this.checkWaiters();
    });

    this.child.on('error', (error) => {
      if (this.exited) return;
      this.startError = `could not start "${command}": ${error.message}`;
      this.exited = true;
      this.failWaiters(this.startError);
    });

    this.child.on('close', (code) => {
      if (this.exited) return;
      this.exited = true;
      this.exitCode = code;
      this.failLineWaiters(`process exited with code ${code} before the line appeared`);
      const wallMs = performance.now() - this.startedAt;
      for (const waiter of this.exitWaiters.splice(0)) {
        waiter.resolve({ ok: true, code, timedOut: false, wallMs });
      }
    });

    return { ok: true };
  }

  /**
   * Resolves when a line matching `pattern` appears on stdout or stderr.
   * `elapsedMs` is the time from `start()` to the match.
   */
  waitForLine(pattern: RegExp, timeoutMs: number): Promise<WaitLineResult> {
    const existing = this.matchBuffer(pattern);
    if (existing !== null) {
      return Promise.resolve({ ok: true, elapsedMs: performance.now() - this.startedAt, line: existing });
    }
    if (this.startError) {
      return Promise.resolve({ ok: false, error: this.startError });
    }
    if (this.exited) {
      return Promise.resolve({
        ok: false,
        error: `process exited with code ${this.exitCode} before the line appeared`,
      });
    }
    return new Promise<WaitLineResult>((resolve) => {
      const waiter: LineWaiter = {
        pattern,
        resolve,
        timer: setTimeout(() => {
          this.removeWaiter(waiter);
          resolve({ ok: false, error: `no line matching ${pattern} within ${timeoutMs} ms` });
        }, timeoutMs),
      };
      this.lineWaiters.push(waiter);
    });
  }

  /** Resolves when the process exits; kills the tree on timeout. */
  waitForExit(timeoutMs: number): Promise<WaitExitResult> {
    if (this.startError) {
      return Promise.resolve({ ok: false, error: this.startError });
    }
    if (this.exited) {
      return Promise.resolve({
        ok: true,
        code: this.exitCode,
        timedOut: false,
        wallMs: performance.now() - this.startedAt,
      });
    }
    return new Promise<WaitExitResult>((resolve) => {
      let settled = false;
      const entry = {
        resolve: (result: WaitExitResult) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        },
      };
      const timer = setTimeout(() => {
        // The timeout owns the result now: stop the tree and report it.
        const index = this.exitWaiters.indexOf(entry);
        if (index !== -1) this.exitWaiters.splice(index, 1);
        void this.stop().then((stopped) => {
          if (stopped.ok) {
            entry.resolve({ ok: true, code: stopped.code, timedOut: true, wallMs: stopped.wallMs });
          } else {
            entry.resolve({ ok: false, error: stopped.error });
          }
        });
      }, timeoutMs);
      this.exitWaiters.push(entry);
    });
  }

  /**
   * Stops the process tree and resolves once the top process is gone. On an
   * already exited process it just reports the recorded exit code.
   */
  async stop(): Promise<StopResult> {
    if (this.startError) {
      return { ok: false, error: this.startError };
    }
    if (this.exited) {
      return { ok: true, code: this.exitCode, wallMs: performance.now() - this.startedAt };
    }
    if (!this.child?.pid) {
      return { ok: false, error: 'no process to stop' };
    }
    const pid = this.child.pid;

    if (process.platform === 'win32') {
      const kill = await run('taskkill', ['/T', '/F', '/PID', String(pid)], { timeoutMs: 30_000 });
      // taskkill exits 128 when the process is already gone; that is success for stop().
      if (kill.timedOut || (kill.code !== 0 && kill.code !== 1 && kill.code !== 128)) {
        return {
          ok: false,
          error: `taskkill /T /F /PID ${pid} failed (${kill.timedOut ? 'timed out' : `code ${kill.code}`}): ${(kill.stderr || kill.stdout).trim()}`,
        };
      }
    } else if (!this.child.kill('SIGKILL')) {
      return { ok: false, error: `could not kill process ${pid}` };
    }

    const exited = await this.awaitClose(10_000);
    if (!exited) {
      return { ok: false, error: `process ${pid} did not exit after taskkill` };
    }
    return { ok: true, code: this.exitCode, wallMs: performance.now() - this.startedAt };
  }

  private awaitClose(timeoutMs: number): Promise<boolean> {
    if (this.exited) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), timeoutMs);
      this.exitWaiters.push({
        resolve: () => {
          clearTimeout(timer);
          resolve(true);
        },
      });
      // Belt and braces: the close event may already have fired between checks.
      setTimeout(() => {
        if (this.exited) {
          clearTimeout(timer);
          resolve(true);
        }
      }, 50);
    });
  }

  private matchBuffer(pattern: RegExp): string | null {
    for (const buf of [this.stdoutBuf, this.stderrBuf]) {
      const line = buf.split(/\r?\n/).find((line) => pattern.test(line));
      if (line !== undefined) return line.trim();
    }
    return null;
  }

  private checkWaiters(): void {
    for (const waiter of [...this.lineWaiters]) {
      const line = this.matchBuffer(waiter.pattern);
      if (line !== null) {
        this.removeWaiter(waiter);
        waiter.resolve({ ok: true, elapsedMs: performance.now() - this.startedAt, line });
      }
    }
  }

  private removeWaiter(waiter: LineWaiter): void {
    const index = this.lineWaiters.indexOf(waiter);
    if (index !== -1) this.lineWaiters.splice(index, 1);
    if (waiter.timer) clearTimeout(waiter.timer);
  }

  private failLineWaiters(error: string): void {
    for (const waiter of this.lineWaiters.splice(0)) {
      if (waiter.timer) clearTimeout(waiter.timer);
      waiter.resolve({ ok: false, error });
    }
  }

  private failWaiters(error: string): void {
    this.failLineWaiters(error);
    for (const waiter of this.exitWaiters.splice(0)) {
      waiter.resolve({ ok: false, error });
    }
  }
}
