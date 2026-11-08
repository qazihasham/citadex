import { copyFileSync, existsSync, mkdirSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { buildDiskSpdArgs, parseDiskSpdXml } from '../src/disk';
import { loadConfig } from '../src/config';
import { run } from '../src/proc';
import { writeResult } from '../src/results';

const DISKSPD = 'C:\\Citadex\\tools\\diskspd\\v2.3\\amd64\\diskspd.exe';
const LOAD_TEST_DIR = 'C:\\Citadex\\load-test';
const MODELS = [
  { name: 'Gemma 4 12B', relativePath: join('llm', 'gemma-4-12b', 'gemma-4-12b-it-qat-q4_0.gguf') },
  { name: 'MOSS-TTSD', relativePath: join('audio', 'MOSS-TTSD-GGUF', 'moss_ttsd_q4_k_codec_f16.gguf') },
] as const;
const TIMEOUT_MS = 120_000;
const FLAGS = ['-b1M', '-d15', '-W2', '-o8', '-t1', '-s', '-w0', '-Sh', '-Rxml'] as const;

async function measure(filePath: string, name: string, drive: 'C:' | 'D:') {
  const result = await run(DISKSPD, buildDiskSpdArgs(filePath), { timeoutMs: TIMEOUT_MS });
  if (result.timedOut) throw new Error(`DiskSpd timed out after ${TIMEOUT_MS} ms for ${filePath}`);
  if (result.code !== 0) throw new Error(`DiskSpd exited with code ${result.code} for ${filePath}: ${(result.stderr || result.stdout).slice(0, 1000)}`);
  const parsed = parseDiskSpdXml(result.stdout);
  const sizeBytes = statSync(filePath).size;
  return {
    file: name,
    drive,
    path: filePath,
    sizeBytes,
    bytesRead: parsed.bytesRead,
    throughputMiBPerSecond: parsed.throughputMiBPerSecond,
    estimatedLoadTimeSeconds: sizeBytes / (parsed.throughputMiBPerSecond * 1024 * 1024),
  };
}

async function main(): Promise<void> {
  const config = loadConfig();
  if (!existsSync(DISKSPD)) throw new Error(`DiskSpd executable not found: ${DISKSPD}`);

  const inputs = MODELS.map((model) => ({ ...model, sourcePath: join(config.modelsDir, model.relativePath) }));
  for (const input of inputs) {
    if (!existsSync(input.sourcePath)) throw new Error(`required model file not found: ${input.sourcePath}`);
  }

  const directoryExisted = existsSync(LOAD_TEST_DIR);
  mkdirSync(LOAD_TEST_DIR, { recursive: true });
  const copies = inputs.map((input) => ({ ...input, copyPath: join(LOAD_TEST_DIR, input.name.replaceAll(' ', '-') + '.gguf') }));
  for (const copy of copies) {
    if (existsSync(copy.copyPath)) throw new Error(`refusing to overwrite existing temporary copy: ${copy.copyPath}`);
  }

  const createdCopies: string[] = [];
  const measurements = [];
  let cleanupError: string | undefined;
  try {
    for (const copy of copies) {
      measurements.push(await measure(copy.sourcePath, copy.name, 'D:'));
      copyFileSync(copy.sourcePath, copy.copyPath);
      createdCopies.push(copy.copyPath);
      measurements.push(await measure(copy.copyPath, copy.name, 'C:'));
    }
  } finally {
    const cleanupErrors: string[] = [];
    for (const copyPath of createdCopies) {
      try {
        if (existsSync(copyPath)) unlinkSync(copyPath);
      } catch (error) {
        cleanupErrors.push((error as Error).message);
      }
    }
    try {
      if (!directoryExisted && existsSync(LOAD_TEST_DIR)) rmdirSync(LOAD_TEST_DIR);
    } catch (error) {
      cleanupErrors.push((error as Error).message);
    }
    if (cleanupErrors.length > 0) cleanupError = cleanupErrors.join('; ');
  }

  const result = await writeResult('disk-read', {
    method: 'Unbuffered sequential read from real model files; estimated load time is file size divided by measured throughput.',
    flags: [...FLAGS],
    diskSpd: DISKSPD,
    measurements,
    temporaryCopiesDeleted: true,
    ...(cleanupError ? { cleanupError } : {}),
  });
  console.log(JSON.stringify({ measurements, temporaryCopiesDeleted: true, ...(cleanupError ? { cleanupError } : {}), result: result.jsonPath }, null, 2));
}

main().catch((error) => {
  console.error(`bench:disk failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
