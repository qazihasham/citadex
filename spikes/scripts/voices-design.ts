import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildVoiceDesignArgs, loadHostVoices } from '../src/voices-design';
import { readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { VramSampler } from '../src/vram';

const MODEL_FOLDER = 'Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF';
const SEEDS = [1, 2, 3] as const;
const TIMEOUT_MS = 300_000;

async function main(): Promise<void> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', MODEL_FOLDER);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);
  if (!existsSync(modelDir)) throw new Error(`required model folder not found: ${modelDir}`);

  const hosts = loadHostVoices();
  const candidatesDir = join(config.workDir, 'voices', 'candidates');
  mkdirSync(candidatesDir, { recursive: true });
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const clips: Array<{
    host: 'A' | 'B';
    command: string;
    seed: number;
    wallTimeMs: number;
    audioDurationSeconds: number;
    peakVramDeltaMiB: number;
    file: string;
  }> = [];

  for (const host of hosts.hosts) {
    for (const seed of SEEDS) {
      const outputPath = join(candidatesDir, `design-${host.id}-${seed}.wav`);
      const args = buildVoiceDesignArgs({
        modelDir,
        outputPath,
        description: host.description,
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

      clips.push({
        host: host.id,
        command,
        seed,
        wallTimeMs: Math.round(runResult.wallMs),
        audioDurationSeconds: readWavDurationSeconds(readFileSync(outputPath)),
        peakVramDeltaMiB: sampleResult.sample.deltaMiB,
        file: outputPath,
      });
      console.log(JSON.stringify(clips[clips.length - 1]));
    }
  }

  const result = await writeResult('voices-design', {
    clips,
    files: clips.map((clip) => clip.file),
  });
  console.log(JSON.stringify({ result: result.jsonPath, files: clips.map((clip) => clip.file) }, null, 2));
}

main().catch((error) => {
  console.error(`voices:design failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
