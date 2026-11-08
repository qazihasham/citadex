import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWavDurationSeconds } from '../src/audio';
import { buildMossArgs, buildMossReferenceText, loadMossDialogue } from '../src/bakeoff-moss';
import { loadConfig } from '../src/config';
import { loadHostVoices } from '../src/voices-design';
import { readLock } from '../src/lockfile';
import { run } from '../src/proc';
import { writeResult } from '../src/results';
import { VramSampler } from '../src/vram';

const MODEL_FOLDER = 'MOSS-TTSD-GGUF';
const TIMEOUT_MS = 3_600_000;
const VRAM_LIMIT_MIB = 10.5 * 1024;
const SCRIPTS_DIR = fileURLToPath(new URL('../voices/scripts/', import.meta.url));
const RENDERS = [
  { id: '2min', file: 'two-host-2min.json' },
  { id: '10min', file: 'two-host-10min.json' },
] as const;

type RenderId = (typeof RENDERS)[number]['id'];

function parseOptions(args: string[]): { hostsDir?: string; only?: RenderId } {
  let hostsDir: string | undefined;
  let only: RenderId | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--hosts-dir') {
      const value = args[++index];
      if (!value) throw new Error('--hosts-dir requires a directory path');
      hostsDir = value;
    } else if (argument === '--only') {
      const value = args[++index];
      if (value !== '2min' && value !== '10min') throw new Error('--only must be 2min or 10min');
      only = value;
    } else {
      throw new Error(`unknown argument: ${argument}`);
    }
  }
  return { hostsDir, only };
}

function commandForResult(executable: string, args: string[], scriptLength: number): string {
  const reportedArgs = [...args];
  const textIndex = reportedArgs.indexOf('--text') + 1;
  reportedArgs[textIndex] = `<script text omitted: ${scriptLength} characters>`;
  return [executable, ...reportedArgs].map((part) => JSON.stringify(part)).join(' ');
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (engine === undefined) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelDir = join(config.modelsDir, 'audio', MODEL_FOLDER);
  const hostsDir = resolve(options.hostsDir ?? join(config.workDir, 'voices', 'hosts'));
  for (const path of [executable, modelDir, join(hostsDir, 'A.wav'), join(hostsDir, 'B.wav')]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }

  const hostVoices = loadHostVoices();
  const referenceText = buildMossReferenceText(hostVoices.passage);
  const outputDir = join(config.workDir, 'voices', 'bakeoff');
  mkdirSync(outputDir, { recursive: true });

  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const renders: Array<Record<string, unknown>> = [];
  let failed = false;
  const selected = RENDERS.filter(({ id }) => options.only === undefined || id === options.only);
  for (const render of selected) {
    const turns = JSON.parse(readFileSync(join(SCRIPTS_DIR, render.file), 'utf8')) as Array<{ speaker: 'A' | 'B'; text: string }>;
    const text = loadMossDialogue(turns);
    const outputPath = join(outputDir, `moss-${render.id}.wav`);
    const args = buildMossArgs({ modelDir, outputPath, hostsDir, referenceText, text });
    const record: Record<string, unknown> = {
      id: render.id,
      hostsDir,
      command: commandForResult(executable, args, text.length),
      scriptLength: text.length,
      wallTimeMs: null,
      audioDurationSeconds: null,
      realTimeFactor: null,
      baselineVramMiB: null,
      peakVramDeltaMiB: null,
      peakVramTotalMiB: null,
      peakVramOver10_5GB: null,
      error: null,
    };

    const sampler = new VramSampler();
    const samplerStarted = await sampler.start();
    let sampleResult: Awaited<ReturnType<VramSampler['stop']>> | undefined;
    let runResult: Awaited<ReturnType<typeof run>> | undefined;
    if (!samplerStarted.ok) {
      record.error = samplerStarted.error;
    } else {
      try {
        runResult = await run(executable, args, { cwd: dirname(executable), env, timeoutMs: TIMEOUT_MS });
      } catch (error) {
        record.error = (error as Error).message;
      } finally {
        sampleResult = await sampler.stop();
      }
      if (sampleResult?.ok) {
        record.baselineVramMiB = sampleResult.sample.baselineMiB;
        record.peakVramDeltaMiB = sampleResult.sample.deltaMiB;
        record.peakVramTotalMiB = sampleResult.sample.peakMiB;
        record.peakVramOver10_5GB = sampleResult.sample.peakMiB > VRAM_LIMIT_MIB;
      } else if (sampleResult && !sampleResult.ok) {
        record.error ??= sampleResult.error;
      }
      if (runResult) {
        record.wallTimeMs = Math.round(runResult.wallMs);
        if (runResult.timedOut) {
          record.error = `audiocpp_cli timed out after ${TIMEOUT_MS} ms: ${runResult.stderr.trim()}`;
        } else if (runResult.code !== 0) {
          record.error = `audiocpp_cli exited with code ${runResult.code}: ${(runResult.stderr || runResult.stdout).trim()}`;
        } else if (!existsSync(outputPath)) {
          record.error = `audiocpp_cli did not create WAV: ${outputPath}`;
        } else {
          try {
            const audioDurationSeconds = readWavDurationSeconds(readFileSync(outputPath));
            record.audioDurationSeconds = audioDurationSeconds;
            record.realTimeFactor = runResult.wallMs / 1000 / audioDurationSeconds;
          } catch (error) {
            record.error = (error as Error).message;
          }
        }
      }
    }
    if (record.error !== null) failed = true;
    renders.push(record);
    console.log(JSON.stringify(record));
  }

  const result = await writeResult('bakeoff-moss', { renders });
  console.log(JSON.stringify({ result: result.jsonPath, renders: renders.map(({ id, error }) => ({ id, error })) }, null, 2));
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`bakeoff:moss failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
