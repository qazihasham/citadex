import { createHash } from 'node:crypto';
import { createWriteStream, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { mkdir } from 'node:fs/promises';

export class DownloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DownloadError';
  }
}

export interface DownloadProgress {
  /** Bytes written so far. */
  bytes: number;
  /** Total bytes when the server sent a content-length, else undefined. */
  totalBytes: number | undefined;
}

export interface DownloadOptions {
  /** When set, the downloaded bytes must hash to this value. */
  expectedSha256?: string;
  onProgress?: (progress: DownloadProgress) => void;
}

export interface DownloadResult {
  bytes: number;
  sha256: string;
}

/**
 * Downloads `url` to `destPath` in one streaming pass, hashing while writing.
 * Bytes land in `<destPath>.part` and are renamed into place only after a
 * successful download (and hash check), so a partial file is never mistaken
 * for a complete one. Fails with `DownloadError` on network errors, non-2xx
 * status or an sha256 mismatch, and leaves no file behind on failure.
 */
export async function downloadFile(
  url: string,
  destPath: string,
  opts: DownloadOptions = {},
): Promise<DownloadResult> {
  const partPath = `${destPath}.part`;
  let response: Response;
  try {
    response = await fetch(url, { redirect: 'follow' });
  } catch (error) {
    throw new DownloadError(`could not reach ${url}: ${(error as Error).message}`);
  }
  if (!response.ok || response.body === null) {
    throw new DownloadError(`download from ${url} failed with HTTP ${response.status}`);
  }

  await mkdir(dirname(destPath), { recursive: true });
  const hash = createHash('sha256');
  let bytes = 0;
  const totalBytes =
    response.headers.get('content-length') !== null
      ? Number(response.headers.get('content-length'))
      : undefined;

  try {
    const out = createWriteStream(partPath);
    try {
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        hash.update(buffer);
        bytes += buffer.length;
        out.write(buffer);
        opts.onProgress?.({ bytes, totalBytes });
      }
      await new Promise<void>((resolve, reject) => {
        out.end((error?: Error | null) => (error ? reject(error) : resolve()));
      });
    } finally {
      out.destroy();
    }
  } catch (error) {
    rmSync(partPath, { force: true });
    throw new DownloadError(`download from ${url} failed after ${bytes} bytes: ${(error as Error).message}`);
  }

  const sha256 = hash.digest('hex');
  if (opts.expectedSha256 !== undefined && sha256 !== opts.expectedSha256) {
    rmSync(partPath, { force: true });
    throw new DownloadError(
      `sha256 mismatch for ${url}: expected ${opts.expectedSha256}, got ${sha256}`,
    );
  }

  try {
    renameSync(partPath, destPath);
  } catch (error) {
    rmSync(partPath, { force: true });
    throw new DownloadError(`could not move download into place at ${destPath}: ${(error as Error).message}`);
  }

  return { bytes, sha256 };
}

/** Computes the SHA-256 of an existing file. */
export async function sha256File(path: string): Promise<string> {
  const { createReadStream } = await import('node:fs');
  return new Promise<string>((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(path);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}
