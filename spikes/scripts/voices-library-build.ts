import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWavDurationSeconds } from '../src/audio';
import { buildVibeVoiceArgs } from '../src/bakeoff-vibevoice';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { buildVoiceCatalogue, loadVoicePicks, previewLine, shouldBuildVoicePreview } from '../src/voice-library-build';
import { VramSampler } from '../src/vram';

const MODEL_FOLDER = 'VibeVoice-1.5B-GGUF';
const TIMEOUT_MS = 3_600_000;
const RESULTS_DIR = fileURLToPath(new URL('../results/', import.meta.url));

function forceRequested(args: readonly string[]): boolean {
  const options = args.filter((arg) => arg !== '--force');
  if (options.length) throw new Error(`unknown argument: ${options[0]}`);
  return args.includes('--force');
}

async function main(): Promise<void> {
  const force = forceRequested(process.argv.slice(2));
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', MODEL_FOLDER);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);
  if (!existsSync(modelDir)) throw new Error(`required model folder not found: ${modelDir}`);

  const voicesDir = join(config.workDir, 'voices');
  const outputDir = join(voicesDir, 'library');
  mkdirSync(outputDir, { recursive: true });
  const picks = loadVoicePicks();
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const previews: Array<Record<string, unknown>> = [];
  const durations = new Map<string, number>();
  for (const voice of picks) {
    const voiceDir = join(outputDir, voice.id);
    mkdirSync(voiceDir, { recursive: true });
    const sourcePath = join(voicesDir, voice.source);
    if (!existsSync(sourcePath)) throw new Error(`required Voice reference clip not found: ${sourcePath}`);
    const referencePath = join(voiceDir, 'reference.wav');
    const previewPath = join(voiceDir, 'preview.wav');
    copyFileSync(sourcePath, referencePath);

    if (!shouldBuildVoicePreview(existsSync(previewPath), force)) {
      const audioSeconds = readWavDurationSeconds(readFileSync(previewPath));
      durations.set(voice.id, audioSeconds);
      previews.push({ id: voice.id, skipped: true, wallTimeMs: 0, audioSeconds, peakVramMiB: null });
      continue;
    }

    const text = `Speaker 1: ${previewLine(voice.name)}`;
    const args = buildVibeVoiceArgs({ modelDir, outputPath: previewPath, voiceSamples: [referencePath], text });
    const sampler = new VramSampler();
    const started = await sampler.start();
    if (!started.ok) throw new Error(started.error);
    let renderResult;
    let sampleResult: Awaited<ReturnType<VramSampler['stop']>> | undefined;
    try {
      renderResult = await run(executable, args, { cwd: dirname(executable), env, timeoutMs: TIMEOUT_MS });
    } finally {
      sampleResult = await sampler.stop();
    }
    if (sampleResult === undefined || !sampleResult.ok) throw new Error(sampleResult?.error ?? 'VRAM sampling did not finish');
    if (renderResult.timedOut) throw new Error(`audiocpp_cli timed out after ${TIMEOUT_MS} ms: ${renderResult.stderr.trim()}`);
    if (renderResult.code !== 0) throw new Error(`audiocpp_cli exited with code ${renderResult.code}: ${(renderResult.stderr || renderResult.stdout).trim()}`);
    if (!existsSync(previewPath)) throw new Error(`audiocpp_cli did not create WAV: ${previewPath}`);
    const audioSeconds = readWavDurationSeconds(readFileSync(previewPath));
    durations.set(voice.id, audioSeconds);
    const preview = {
      id: voice.id,
      skipped: false,
      wallTimeMs: Math.round(renderResult.wallMs),
      audioSeconds,
      peakVramMiB: sampleResult.sample.peakMiB,
      peakVramDeltaMiB: sampleResult.sample.deltaMiB,
    };
    previews.push(preview);
    console.log(JSON.stringify(preview));
  }

  const catalogue = buildVoiceCatalogue(picks, durations);
  writeFileSync(join(outputDir, 'catalogue.json'), `${JSON.stringify(catalogue, null, 2)}\n`, 'utf8');
  const result = await writeResult('voices-library-build', { previews }, { resultsDir: RESULTS_DIR });
  console.log(JSON.stringify({ catalogue: join(outputDir, 'catalogue.json'), result: result.jsonPath, voiceCount: picks.length }, null, 2));
}

main().catch((error) => {
  console.error(`voices:library:build failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
