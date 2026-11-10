import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import {
  buildHiggsAudioArgs,
  buildVoiceCatalogue,
  loadVoicePicks,
  maxSpeechSeconds,
  parseVoiceLibraryBuildArgs,
  previewLine,
  renderHiggsWithSeedRetries,
  shouldBuildVoicePreview,
} from '../src/voice-library-build';
import { VramSampler } from '../src/vram';

const TIMEOUT_MS = 3_600_000;
const RESULTS_DIR = fileURLToPath(new URL('../results/', import.meta.url));

async function main(): Promise<void> {
  const { force, modelFolder } = parseVoiceLibraryBuildArgs(process.argv.slice(2));
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', modelFolder);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);
  if (!existsSync(modelDir)) throw new Error(`required model folder not found: ${modelDir}`);

  const voicesDir = join(config.workDir, 'voices');
  const outputDir = join(voicesDir, 'library');
  mkdirSync(outputDir, { recursive: true });
  const picks = loadVoicePicks(voicesDir);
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

    const text = previewLine(voice.name);
    const { renderResult, sampleResult } = await renderHiggsWithSeedRetries(async (seed) => {
      const sampler = new VramSampler();
      const started = await sampler.start();
      if (!started.ok) throw new Error(started.error);
      let result;
      let sample: Awaited<ReturnType<VramSampler['stop']>> | undefined;
      try {
        result = await run(executable, buildHiggsAudioArgs({
          modelDir,
          referencePath,
          referenceText: voice.referenceText,
          outputPath: previewPath,
          text,
          seed,
        }), { cwd: dirname(executable), env, timeoutMs: TIMEOUT_MS });
      } finally {
        sample = await sampler.stop();
      }
      if (sample === undefined || !sample.ok) throw new Error(sample?.error ?? 'VRAM sampling did not finish');
      if (result.timedOut) throw new Error(`audiocpp_cli timed out after ${TIMEOUT_MS} ms: ${result.stderr.trim()}`);
      if (result.code !== 0) throw new Error(`audiocpp_cli exited with code ${result.code}: ${(result.stderr || result.stdout).trim()}`);
      if (!existsSync(previewPath)) throw new Error(`audiocpp_cli did not create WAV: ${previewPath}`);
      const audioSeconds = readWavDurationSeconds(readFileSync(previewPath));
      const limit = maxSpeechSeconds(text);
      if (audioSeconds > limit) {
        throw new Error(`Voice ${voice.name} seed ${seed} preview duration ${audioSeconds}s exceeds limit ${limit}s`);
      }
      return { renderResult: result, sampleResult: sample };
    });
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
