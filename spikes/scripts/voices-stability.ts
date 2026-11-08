import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWavDurationSeconds } from '../src/audio';
import { buildVibeVoiceArgs } from '../src/bakeoff-vibevoice';
import { loadConfig } from '../src/config';
import { toVibeVoiceText, type DialogueTurn } from '../src/dialogue';
import { planTrimmedReferences, copyTrimmedReferences, type HostsTestCase } from '../src/hosts-test';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { VramSampler } from '../src/vram';
import { buildStabilityListeningSheet, mergeStabilityRenders, parseStabilityArgs, planStabilityHostCases, planStabilityVariants, stabilityRenderFileName, stabilityRenderId, type StabilityRender } from '../src/voices-stability';

const MODEL_FOLDER = 'VibeVoice-1.5B-GGUF';
const TIMEOUT_MS = 3_600_000;
const SCRIPT_DIR = fileURLToPath(new URL('../voices/scripts/', import.meta.url));
const RESULTS_DIR = fileURLToPath(new URL('../results/', import.meta.url));
const OUTPUT_FOLDER = 'stability';
function localDate(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function commandForResult(executable: string, args: string[], textLength: number): string {
  const safeArgs = [...args];
  const textIndex = safeArgs.indexOf('--text') + 1;
  safeArgs[textIndex] = `<script text omitted: ${textLength} characters>`;
  return [executable, ...safeArgs].map((part) => JSON.stringify(part)).join(' ');
}

async function render(
  testCase: HostsTestCase,
  variant: ReturnType<typeof planStabilityVariants>[number],
  config: ReturnType<typeof loadConfig>,
  executable: string,
  modelDir: string,
  env: NodeJS.ProcessEnv,
  tag?: string,
): Promise<StabilityRender> {
  const renderId = stabilityRenderId(testCase.id, variant.id, tag);
  const turns = JSON.parse(readFileSync(join(SCRIPT_DIR, testCase.script), 'utf8')) as DialogueTurn[];
  const text = toVibeVoiceText(turns, testCase.voices.map(({ name }) => name));
  const outputPath = join(config.workDir, 'voices', OUTPUT_FOLDER, stabilityRenderFileName(testCase.id, variant.id, tag));
  const samples = variant.trimReferences
    ? copyTrimmedReferences(planTrimmedReferences(testCase.voiceSamples, join(config.workDir, 'voices', OUTPUT_FOLDER, 'trimmed'), 10))
    : testCase.voiceSamples;
  const args = buildVibeVoiceArgs({ modelDir, outputPath, voiceSamples: samples, text, requestOptions: variant.requestOptions });
  const record: StabilityRender = {
    id: renderId,
    file: outputPath,
    hosts: testCase.hosts,
    voices: testCase.voices.map(({ name }) => name),
    variant: variant.id,
    settings: variant.settings,
    command: commandForResult(executable, args, text.length),
    script: testCase.script,
    wallTimeMs: null,
    audioLengthSeconds: null,
    realTimeFactor: null,
    peakVramMiB: null,
    error: null,
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  const sampler = new VramSampler();
  const started = await sampler.start();
  if (!started.ok) {
    record.error = started.error;
    return record;
  }
  let runResult: Awaited<ReturnType<typeof run>> | undefined;
  const sampledPromise = (async () => {
    try {
      runResult = await run(executable, args, { cwd: dirname(executable), env, timeoutMs: TIMEOUT_MS });
    } catch (error) {
      record.error = (error as Error).message;
    } finally {
      const sampled = await sampler.stop();
      if (sampled.ok) record.peakVramMiB = sampled.sample.peakMiB;
      else record.error ??= sampled.error;
    }
  })();
  await sampledPromise;
  if (runResult) {
    record.wallTimeMs = Math.round(runResult.wallMs);
    if (runResult.timedOut) record.error = `audiocpp_cli timed out after ${TIMEOUT_MS} ms: ${runResult.stderr.trim()}`;
    else if (runResult.code !== 0) record.error = `audiocpp_cli exited with code ${runResult.code}: ${(runResult.stderr || runResult.stdout).trim()}`;
    else if (!existsSync(outputPath)) record.error = `audiocpp_cli did not create WAV: ${outputPath}`;
    else {
      try {
        const audioLengthSeconds = readWavDurationSeconds(readFileSync(outputPath));
        record.audioLengthSeconds = audioLengthSeconds;
        record.realTimeFactor = runResult.wallMs / 1000 / audioLengthSeconds;
      } catch (error) { record.error = (error as Error).message; }
    }
  }
  return record;
}

async function main(): Promise<void> {
  const options = parseStabilityArgs(process.argv.slice(2));
  const config = loadConfig();
  const engine = readLock().engines['audio.cpp'];
  if (!engine) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');
  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = options.model
    ? isAbsolute(options.model) ? options.model : join(config.modelsDir, 'audio', options.model)
    : join(config.modelsDir, 'audio', MODEL_FOLDER);
  const libraryDir = join(config.workDir, 'voices', 'library');
  const cataloguePath = join(libraryDir, 'catalogue.json');
  for (const path of [executable, modelDir, ...(options.voices === 'library' ? [cataloguePath] : [])]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }
  const catalogue = options.voices === 'library'
    ? JSON.parse(readFileSync(cataloguePath, 'utf8')) as { voices: Array<{ id: string; name: string; reference: string }> }
    : { voices: [] };
  const planned = planStabilityHostCases(catalogue, libraryDir, join(config.workDir, 'voices', 'hosts-provisional'), options.voices);
  for (const testCase of planned) {
    if (!existsSync(join(SCRIPT_DIR, testCase.script))) throw new Error(`required script not found: ${testCase.script}`);
    for (const sample of testCase.voiceSamples) if (!existsSync(sample)) throw new Error(`required Voice reference not found: ${sample}`);
  }
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)), dirname(executable), env[pathKey]].filter(Boolean).join(';');
  const variants = planStabilityVariants();
  const queue = planned.flatMap((testCase) => variants
    .filter((variant) => options.variants === undefined || options.variants.includes(variant.id))
    .map((variant) => ({ testCase, variant })))
    .filter(({ testCase, variant }) => options.only === undefined || stabilityRenderId(testCase.id, variant.id) === options.only);
  const incoming: StabilityRender[] = [];
  for (const { testCase, variant } of queue) {
    const record = await render(testCase, variant, config, executable, modelDir, env, options.tag);
    record.model = modelDir;
    record.tag = options.tag ?? null;
    incoming.push(record);
    console.log(JSON.stringify({ id: record.id, error: record.error }));
  }
  const now = new Date();
  const date = localDate(now);
  mkdirSync(RESULTS_DIR, { recursive: true });
  const base = join(RESULTS_DIR, `voices-stability-${date}`);
  const jsonPath = `${base}.json`;
  const previous = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) as { renders?: StabilityRender[] } : {};
  const renders = mergeStabilityRenders(previous.renders ?? [], incoming);
  writeFileSync(jsonPath, `${JSON.stringify({ spike: 'voices-stability', date, renders }, null, 2)}\n`, 'utf8');
  const markdownPath = `${base}.md`;
  writeFileSync(markdownPath, buildStabilityListeningSheet(renders, date), 'utf8');
  console.log(JSON.stringify({ result: jsonPath, listeningSheet: markdownPath, renders: incoming.length }, null, 2));
  if (incoming.some(({ error }) => error !== null)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`voices:stability failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
