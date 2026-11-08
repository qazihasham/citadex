import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { downloadFile, sha256File, DownloadError } from '../src/download';

const servers: http.Server[] = [];
const tempRoots: string[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function startServer(handler: http.RequestListener): Promise<string> {
  const server = http.createServer(handler);
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve(`http://127.0.0.1:${port}`);
    });
  });
}

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cit6-dl-'));
  tempRoots.push(dir);
  return dir;
}

const payload = (size: number) => Buffer.alloc(size, 7);

describe('downloadFile', () => {
  it('downloads a file, reports progress and returns the sha256', async () => {
    const body = payload(256 * 1024);
    const expected = createHash('sha256').update(body).digest('hex');
    const url = await startServer((_req, res) => {
      res.writeHead(200, { 'content-length': String(body.length) });
      res.end(body);
    });
    const dest = join(tempDir(), 'asset.zip');

    const progress: number[] = [];
    const result = await downloadFile(url, dest, { onProgress: (p) => progress.push(p.bytes) });

    expect(result.bytes).toBe(body.length);
    expect(result.sha256).toBe(expected);
    expect(readFileSync(dest).equals(body)).toBe(true);
    expect(progress.at(-1)).toBe(body.length);
    expect(progress[0]).toBeLessThanOrEqual(body.length);
  });

  it('verifies the download against an expected sha256 and fails clearly on mismatch', async () => {
    const body = payload(1024);
    const url = await startServer((_req, res) => {
      res.writeHead(200, { 'content-length': String(body.length) });
      res.end(body);
    });
    const dest = join(tempDir(), 'asset.zip');

    await expect(
      downloadFile(url, dest, { expectedSha256: '0'.repeat(64) }),
    ).rejects.toThrow(DownloadError);
    await expect(
      downloadFile(url, dest, { expectedSha256: '0'.repeat(64) }),
    ).rejects.toThrow(/sha256 mismatch/);
  });

  it('fails clearly on an HTTP error status and leaves no partial file', async () => {
    const url = await startServer((_req, res) => {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
    });
    const dest = join(tempDir(), 'asset.zip');

    await expect(downloadFile(url, dest)).rejects.toThrow(DownloadError);
    await expect(downloadFile(url, dest)).rejects.toThrow(/404/);
    expect(() => readFileSync(dest)).toThrow();
  });

  it('fails clearly when the server is unreachable', async () => {
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    await new Promise<void>((resolve) => server.close(() => resolve()));

    const dest = join(tempDir(), 'asset.zip');
    await expect(downloadFile(`http://127.0.0.1:${port}/x`, dest)).rejects.toThrow(DownloadError);
  });
});

describe('sha256File', () => {
  it('hashes an existing file', async () => {
    const dir = tempDir();
    const file = join(dir, 'file.bin');
    const body = Buffer.from('citadex');
    writeFileSync(file, body);

    expect(await sha256File(file)).toBe(createHash('sha256').update(body).digest('hex'));
  });
});
