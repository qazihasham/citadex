import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, afterEach } from 'vitest';
import { run, waitForHttp, ProcessStartError } from '../src/proc';

const servers: http.Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

describe('run', () => {
  it('returns exit code, stdout, stderr and wall time for a successful command', async () => {
    const result = await run(process.execPath, [
      '-e',
      'console.log("cit5-out"); console.error("cit5-err")',
    ]);

    expect(result.code).toBe(0);
    expect(result.timedOut).toBe(false);
    expect(result.stdout).toContain('cit5-out');
    expect(result.stderr).toContain('cit5-err');
    expect(result.wallMs).toBeGreaterThanOrEqual(0);
  });

  it('returns the exit code of a failing command', async () => {
    const result = await run(process.execPath, ['-e', 'process.exit(3)']);

    expect(result.code).toBe(3);
  });

  it('kills the process on timeout and reports it', async () => {
    const result = await run(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {
      timeoutMs: 250,
    });

    expect(result.timedOut).toBe(true);
    expect(result.code).toBeNull();
    expect(result.wallMs).toBeGreaterThanOrEqual(200);
    expect(result.wallMs).toBeLessThan(5000);
  });

  it('rejects with a clear error when the executable is missing', async () => {
    await expect(run('cit5-definitely-missing-exe', [])).rejects.toThrow(ProcessStartError);
    await expect(run('cit5-definitely-missing-exe', [])).rejects.toThrow(/cit5-definitely-missing-exe/);
  });
});

describe('waitForHttp', () => {
  it('resolves once the server answers, whatever status it returns', async () => {
    const server = http.createServer((_req, res) => {
      res.statusCode = 404;
      res.end('not found');
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    const result = await waitForHttp(`http://127.0.0.1:${port}/health`, 2000);

    expect(result).toEqual({ ok: true, status: 404 });
  });

  it('returns an error when the server never answers within the timeout', async () => {
    // Grab a free port, then close it so nothing is listening.
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    await new Promise<void>((resolve) => server.close(() => resolve()));

    const result = await waitForHttp(`http://127.0.0.1:${port}/health`, 400, { intervalMs: 50 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/did not answer/);
    }
  });
});
