import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildAudioCppArgs, parseModelRoot, readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { queryMemoryUsedMiB, VramSampler } from '../src/vram';

const TEXT = 'Citadex is running audio locally on this machine.';
const SEED = 42;
const TIMEOUT_MS = 300_000;
const HELP_TIMEOUT_MS = 60_000;

function directorySize(path: string): number {
  return readdirSync(path, { withFileTypes: true }).reduce((total, entry) => {
    const child = join(path, entry.name);
    return total + (entry.isDirectory() ? directorySize(child) : statSync(child).size);
  }, 0);
}

async function main(): Promise<void> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', 'Chatterbox-Turbo-GGUF');
  const modelFile = join(modelDir, 'chatterbox-turbo-q8_0.gguf');
  const outputPath = join(config.workDir, 'smoke', 'chatterbox.wav');
  for (const path of [executable, modelFile]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }
  mkdirSync(dirname(outputPath), { recursive: true });

  const args = buildAudioCppArgs({ modelDir, outputPath, text: TEXT, seed: SEED });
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

  if (runResult.timedOut) throw new Error(`audiocpp_cli timed out after ${TIMEOUT_MS} ms: ${runResult.stderr.trim()}`);
  if (runResult.code !== 0) throw new Error(`audiocpp_cli exited with code ${runResult.code}: ${(runResult.stderr || runResult.stdout).trim()}`);
  if (!existsSync(outputPath)) throw new Error(`audiocpp_cli did not create WAV: ${outputPath}`);

  const wavDurationSeconds = readWavDurationSeconds(readFileSync(outputPath));
  const helpResult = await run(executable, [
    '--task', 'tts', '--family', 'chatterbox_turbo', '--model', modelDir, '--help',
  ], { cwd: dirname(executable), env, timeoutMs: HELP_TIMEOUT_MS });
  if (helpResult.timedOut) throw new Error(`audiocpp_cli --help timed out after ${HELP_TIMEOUT_MS} ms: ${helpResult.stderr.trim()}`);
  if (helpResult.code !== 0) throw new Error(`audiocpp_cli --help exited with code ${helpResult.code}: ${(helpResult.stderr || helpResult.stdout).trim()}`);
  const unpackPath = parseModelRoot(helpResult.stdout);
  const unpackSizeBytes = unpackPath === null || !existsSync(unpackPath) ? null : directorySize(unpackPath);
  const vramAfterExitMiB = await queryMemoryUsedMiB();
  const vramWithin300MiBOfBaseline = Math.abs(vramAfterExitMiB - sampleResult.sample.baselineMiB) <= 300;
  const realTimeFactor = runResult.wallMs / 1000 / wavDurationSeconds;
  const pass = wavDurationSeconds > 0 && vramWithin300MiBOfBaseline && unpackPath !== null;

  const measurements = {
    commandLine,
    wallTimeMs: Math.round(runResult.wallMs),
    audioDurationSeconds: wavDurationSeconds,
    realTimeFactor,
    baselineVramMiB: sampleResult.sample.baselineMiB,
    peakVramMiB: sampleResult.sample.peakMiB,
    peakVramDeltaMiB: sampleResult.sample.deltaMiB,
    vramAfterExitMiB,
    vramWithin300MiBOfBaseline,
    unpackFolderPath: unpackPath,
    unpackFolderSizeBytes: unpackSizeBytes,
    pass,
  };
  const result = await writeResult('smoke-audio', measurements);
  console.log(JSON.stringify({ ...measurements, result: result.jsonPath }, null, 2));
  if (!pass) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`smoke:audio failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
