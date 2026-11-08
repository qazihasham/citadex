import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWavDurationSeconds } from '../src/audio';
import { buildVibeVoiceArgs } from '../src/bakeoff-vibevoice';
import { loadConfig } from '../src/config';
import { toVibeVoiceText, type DialogueTurn } from '../src/dialogue';
import {
  buildHostCountTable,
  buildHostsListeningSheet,
  copyTrimmedReferences,
  planHostCases,
  planTrimmedReferences,
  type HostsTestCase,
} from '../src/hosts-test';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { VramSampler } from '../src/vram';

const MODEL_FOLDER = 'VibeVoice-1.5B-GGUF';
const TIMEOUT_MS = 3_600_000;
const VRAM_LIMIT_MIB = 10.5 * 1024;
const SCRIPTS_DIR = fileURLToPath(new URL('../voices/scripts/', import.meta.url));
const RESULTS_DIR = fileURLToPath(new URL('../results/', import.meta.url));
const MEASURED_ON = 'RTX 4070 12 GB, VibeVoice 1.5B Q8_0, audio.cpp v0.9.4';

interface Options { only?: string; trimRefs: boolean; }

function parseOptions(args: string[]): Options {
  let only: string | undefined;
  let trimRefs = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--only') {
      const value = args[++index];
      if (!['2host-2min', '3host-2min', '4host-2min', '4host-10min'].includes(value ?? '')) {
        throw new Error('--only must be 2host-2min, 3host-2min, 4host-2min or 4host-10min');
      }
      only = value;
    } else if (args[index] === '--trim-refs') {
      if (args[++index] !== '10') throw new Error('--trim-refs currently supports only 10 seconds');
      trimRefs = true;
    } else {
      throw new Error(`unknown argument: ${args[index]}`);
    }
  }
  return { only, trimRefs };
}

function commandForResult(executable: string, args: string[], textLength: number): string {
  const safeArgs = [...args];
  const textIndex = safeArgs.indexOf('--text') + 1;
  safeArgs[textIndex] = `<script text omitted: ${textLength} characters>`;
  return [executable, ...safeArgs].map((part) => JSON.stringify(part)).join(' ');
}

async function renderCase(
  testCase: HostsTestCase,
  config: ReturnType<typeof loadConfig>,
  executable: string,
  modelDir: string,
  env: NodeJS.ProcessEnv,
  trimmed: boolean,
): Promise<Record<string, unknown>> {
  const turns = JSON.parse(readFileSync(join(SCRIPTS_DIR, testCase.script), 'utf8')) as DialogueTurn[];
  const text = toVibeVoiceText(turns, testCase.voices.map(({ name }) => name));
  const id = trimmed ? `${testCase.id}-trim-refs-10` : testCase.id;
  const outputPath = join(config.workDir, 'voices', 'hosts-test', `${id}.wav`);
  const samples = trimmed
    ? copyTrimmedReferences(planTrimmedReferences(testCase.voiceSamples, join(config.workDir, 'voices', 'hosts-test', 'trimmed'), 10))
    : testCase.voiceSamples;
  const record: Record<string, unknown> = {
    case: id,
    hosts: testCase.hosts,
    script: testCase.script,
    voices: testCase.voices.map(({ id: voiceId, name }, index) => ({ host: index + 1, id: voiceId, name })),
    voiceSamples: samples,
    referenceClipLengthsSeconds: samples.map((path) => readWavDurationSeconds(readFileSync(path))),
    outputPath,
    command: null,
    wallTimeMs: null,
    audioLengthSeconds: null,
    realTimeFactor: null,
    baselineVramMiB: null,
    peakVramAboveBaselineMiB: null,
    peakVramTotalMiB: null,
    over10_5GB: null,
    error: null,
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  const args = buildVibeVoiceArgs({ modelDir, outputPath, voiceSamples: samples, text });
  record.command = commandForResult(executable, args, text.length);

  const sampler = new VramSampler();
  const started = await sampler.start();
  if (!started.ok) {
    record.error = started.error;
    return record;
  }
  let runResult: Awaited<ReturnType<typeof run>> | undefined;
  let sampled: Awaited<ReturnType<VramSampler['stop']>> | undefined;
  try {
    runResult = await run(executable, args, { cwd: dirname(executable), env, timeoutMs: TIMEOUT_MS });
  } catch (error) {
    record.error = (error as Error).message;
  } finally {
    sampled = await sampler.stop();
  }
  if (sampled?.ok) {
    record.baselineVramMiB = sampled.sample.baselineMiB;
    record.peakVramAboveBaselineMiB = sampled.sample.deltaMiB;
    record.peakVramTotalMiB = sampled.sample.peakMiB;
    record.over10_5GB = sampled.sample.peakMiB > VRAM_LIMIT_MIB;
  } else if (sampled && !sampled.ok) {
    record.error ??= sampled.error;
  }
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
      } catch (error) {
        record.error = (error as Error).message;
      }
    }
  }
  return record;
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (!engine) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');
  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', MODEL_FOLDER);
  const libraryDir = join(config.workDir, 'voices', 'library');
  const cataloguePath = join(libraryDir, 'catalogue.json');
  for (const path of [executable, modelDir, cataloguePath]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }
  const catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8')) as { voices: Array<{ id: string; name: string; reference: string }> };
  const planned = planHostCases(catalogue, libraryDir, SCRIPTS_DIR)
    .filter(({ id }) => options.only === undefined || options.only === id);
  for (const testCase of planned) {
    if (!existsSync(join(SCRIPTS_DIR, testCase.script))) throw new Error(`required script not found: ${testCase.script}`);
    for (const sample of testCase.voiceSamples) if (!existsSync(sample)) throw new Error(`required Voice reference not found: ${sample}`);
  }

  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)), dirname(executable), env[pathKey]].filter(Boolean).join(';');

  const records: Array<Record<string, unknown>> = [];
  for (const testCase of planned) records.push(await renderCase(testCase, config, executable, modelDir, env, false));
  if (options.trimRefs) {
    for (const testCase of planned) records.push(await renderCase(testCase, config, executable, modelDir, env, true));
  } else {
    const overLimit = new Set(records.filter((record) => record.hosts === 4 && record.over10_5GB === true).map((record) => record.case));
    for (const testCase of planned.filter(({ id }) => overLimit.has(id))) {
      records.push(await renderCase(testCase, config, executable, modelDir, env, true));
    }
  }

  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const spike = await writeResult('hosts-test', { renders: records }, { resultsDir: RESULTS_DIR, now: () => now });
  const table = buildHostCountTable(records.map(({ hosts, peakVramTotalMiB }) => ({
    hosts: hosts as 2 | 3 | 4,
    peakVramTotalMiB: typeof peakVramTotalMiB === 'number' ? peakVramTotalMiB : null,
  })));
  const tablePath = join(RESULTS_DIR, 'host-count-vram.json');
  writeFileSync(tablePath, `${JSON.stringify({ measuredOn: MEASURED_ON, date, hostCounts: table }, null, 2)}\n`, 'utf8');
  const listeningPath = join(RESULTS_DIR, `hosts-test-${date}.md`);
  writeFileSync(listeningPath, buildHostsListeningSheet(records.map((record) => ({
    id: String(record.case),
    hosts: Number(record.hosts),
    voices: (record.voices as Array<{ name: string }>).map(({ name }) => name),
  })), date), 'utf8');
  console.log(JSON.stringify({ result: spike.jsonPath, table: tablePath, listeningSheet: listeningPath, renders: records }, null, 2));
  if (records.some(({ error }) => error !== null)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`hosts:test failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
