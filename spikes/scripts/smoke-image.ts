import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildImageArgs, readPngSize } from '../src/image';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { queryMemoryUsedMiB, VramSampler } from '../src/vram';

const PROMPT = 'a hand-drawn whiteboard sketch of a lightbulb, black marker on white';
const SEED = 42;
const TIMEOUT_MS = 300_000;

async function main(): Promise<void> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['stable-diffusion.cpp'];
  if (engine === undefined) throw new Error('stable-diffusion.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const diffusionModel = join(config.modelsDir, 'image', 'z-image-turbo', 'z_image_turbo-Q8_0.gguf');
  const llm = join(config.modelsDir, 'image', 'qwen3-4b-text-encoder', 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf');
  const vae = join(config.modelsDir, 'image', 'vae', 'split_files', 'vae', 'ae.safetensors');
  const outputPath = join(config.workDir, 'smoke', 'z-image.png');
  for (const path of [executable, diffusionModel, llm, vae]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }
  mkdirSync(dirname(outputPath), { recursive: true });

  const args = buildImageArgs({ diffusionModel, vae, llm, prompt: PROMPT, outputPath, seed: SEED });
  const commandLine = [executable, ...args].map((part) => JSON.stringify(part)).join(' ');
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const sampler = new VramSampler();
  const samplerStarted = await sampler.start();
  if (!samplerStarted.ok) throw new Error(samplerStarted.error);

  let runResult;
  let sampleResult: Awaited<ReturnType<VramSampler['stop']>> | undefined;
  try {
    runResult = await run(executable, args, { cwd: dirname(executable), env, timeoutMs: TIMEOUT_MS });
  } finally {
    sampleResult = await sampler.stop();
  }
  if (sampleResult === undefined || !sampleResult.ok) throw new Error(sampleResult?.error ?? 'VRAM sampling did not finish');

  const imageSize = existsSync(outputPath) ? readPngSize(readFileSync(outputPath)) : null;
  const vramAfterExitMiB = await queryMemoryUsedMiB();
  const vramWithin300MiBOfBaseline = Math.abs(vramAfterExitMiB - sampleResult.sample.baselineMiB) <= 300;
  const imageIs512Square = imageSize?.width === 512 && imageSize.height === 512;
  const pass = !runResult.timedOut && runResult.code === 0 && imageIs512Square && vramWithin300MiBOfBaseline;
  const measurements = {
    commandLine,
    wallTimeMs: Math.round(runResult.wallMs),
    exitCode: runResult.code,
    timedOut: runResult.timedOut,
    imageSize,
    baselineVramMiB: sampleResult.sample.baselineMiB,
    peakVramMiB: sampleResult.sample.peakMiB,
    peakVramDeltaMiB: sampleResult.sample.deltaMiB,
    vramAfterExitMiB,
    vramWithin300MiBOfBaseline,
    pass,
  };
  const result = await writeResult('smoke-image', measurements);
  console.log(JSON.stringify({ ...measurements, result: result.jsonPath }, null, 2));
  if (!pass) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`smoke:image failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
