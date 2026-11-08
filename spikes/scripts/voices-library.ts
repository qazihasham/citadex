import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { fileURLToPath } from 'node:url';
import { buildVoiceDesignArgs, loadHostVoices } from '../src/voices-design';
import { buildVoiceLibrarySheet, type VoiceLibrarySheetCandidate } from '../src/voices-library-sheet';
import { loadVoiceLibrary } from '../src/voices-library';
import { VramSampler } from '../src/vram';

const MODEL_FOLDER = 'Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF';
const SEEDS = [1, 2, 3] as const;
const TIMEOUT_MS = 300_000;
const RESULTS_DIR = fileURLToPath(new URL('../results/', import.meta.url));

async function main(): Promise<void> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', MODEL_FOLDER);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);
  if (!existsSync(modelDir)) throw new Error(`required model folder not found: ${modelDir}`);

  const library = loadVoiceLibrary();
  const hosts = loadHostVoices();
  const fixedVoices = library.fixedVoices.map((voice) => {
    const filePath = join(config.workDir, 'voices', 'hosts', voice.clip);
    if (!existsSync(filePath)) throw new Error(`required fixed Voice clip not found: ${filePath}`);
    return { name: voice.name, description: voice.description, filePath };
  });
  const candidatesDir = join(config.workDir, 'voices', 'library-candidates');
  mkdirSync(candidatesDir, { recursive: true });

  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const clips: Array<VoiceLibrarySheetCandidate & {
    command: string;
    wallTimeMs: number;
    peakVramDeltaMiB: number;
  }> = [];

  for (const slot of library.slots) {
    for (const seed of SEEDS) {
      const outputPath = join(candidatesDir, `${slot.name}-${seed}.wav`);
      const args = buildVoiceDesignArgs({
        modelDir,
        outputPath,
        description: slot.description,
        text: hosts.passage,
        seed,
      });
      const command = [executable, ...args].map((part) => JSON.stringify(part)).join(' ');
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

      const clip = {
        name: slot.name,
        description: slot.description,
        seed,
        durationSeconds: readWavDurationSeconds(readFileSync(outputPath)),
        filePath: outputPath,
        command,
        wallTimeMs: Math.round(runResult.wallMs),
        peakVramDeltaMiB: sampleResult.sample.deltaMiB,
      };
      clips.push(clip);
      console.log(JSON.stringify(clip));
    }
  }

  const result = await writeResult('voices-library', { clips }, { resultsDir: RESULTS_DIR });
  writeFileSync(result.markdownPath, buildVoiceLibrarySheet({ fixedVoices, candidates: clips }), 'utf8');
  console.log(JSON.stringify({ result: result.jsonPath, sheet: result.markdownPath, candidateCount: clips.length }, null, 2));
}

main().catch((error) => {
  console.error(`voices:library failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
