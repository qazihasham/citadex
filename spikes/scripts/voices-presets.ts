import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { buildVoicePresetArgs } from '../src/voices-presets';
import { loadHostVoices } from '../src/voices-design';
import { VramSampler } from '../src/vram';

const MODEL_FOLDER = 'Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF';
const VOICE_IDS = ['aiden', 'dylan', 'eric', 'ono_anna', 'ryan', 'serena', 'sohee', 'uncle_fu', 'vivian'] as const;
const SEED = 1;
const TIMEOUT_MS = 300_000;

async function main(): Promise<void> {
  const config = loadConfig();
  const engine = readLock().engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', MODEL_FOLDER);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);
  if (!existsSync(modelDir)) throw new Error(`required model folder not found: ${modelDir}`);

  const passage = loadHostVoices().passage;
  const candidatesDir = join(config.workDir, 'voices', 'candidates');
  mkdirSync(candidatesDir, { recursive: true });
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const clips: Array<Record<string, string | number>> = [];
  for (const voiceId of VOICE_IDS) {
    const outputPath = join(candidatesDir, `preset-${voiceId}.wav`);
    const args = buildVoicePresetArgs({ modelDir, outputPath, voiceId, text: passage, seed: SEED });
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
      voiceId,
      model: MODEL_FOLDER,
      seed: SEED,
      command,
      wallTimeMs: Math.round(runResult.wallMs),
      audioDurationSeconds: readWavDurationSeconds(readFileSync(outputPath)),
      peakVramDeltaMiB: sampleResult.sample.deltaMiB,
      file: outputPath,
    };
    clips.push(clip);
    console.log(JSON.stringify(clip));
  }

  const result = await writeResult('voices-presets', {
    clips,
    files: clips.map((clip) => clip.file),
  });
  console.log(JSON.stringify({ result: result.jsonPath, files: clips.map((clip) => clip.file) }, null, 2));
}

main().catch((error) => {
  console.error(`voices:presets failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
