import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config';
import {
  buildPresenterResultsTable,
  PRESENTER_MODELS,
  runPresenterModel,
  splitPresenterSentences,
  type PresenterModelId,
  type PresenterModelResultRow,
} from '../src/presenter';
import { readLock } from '../src/lockfile';
import { queryMemoryUsedMiB } from '../src/vram';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HIGGS_MODEL_DIR = 'C:\\Citadex\\models\\audio\\Higgs-Audio-v3-TTS-4B-GGUF';
const VRAM_HEADROOM_MIB = 128;
const VRAM_BASELINE_TIMEOUT_MS = 30_000;

function parseModel(args: string[]): 'all' | PresenterModelId {
  if (args.length !== 2 || args[0] !== '--model') throw new Error('usage: npm run bakeoff:presenter -- --model <name>|all');
  const requested = args[1]!;
  if (requested === 'all') return 'all';
  if (PRESENTER_MODELS.some(({ id }) => id === requested)) return requested as PresenterModelId;
  throw new Error(`unknown Presenter model "${requested}"; choose ${PRESENTER_MODELS.map(({ id }) => id).join(', ')} or all`);
}

async function waitForVramBaseline(baselineMiB: number): Promise<void> {
  const deadline = Date.now() + VRAM_BASELINE_TIMEOUT_MS;
  let last = 0;
  while (Date.now() < deadline) {
    last = await queryMemoryUsedMiB();
    if (last <= baselineMiB + VRAM_HEADROOM_MIB) return;
    await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  }
  throw new Error(`VRAM did not return to baseline after model exit (baseline ${baselineMiB} MiB, current ${last} MiB)`);
}

function existingResult(outputDir: string, model: PresenterModelId): PresenterModelResultRow {
  const path = join(outputDir, model, 'result.json');
  if (!existsSync(path)) return { model, peakVramMiB: null, wallTimeSeconds: null, audioSeconds: null, rtf: null, runawayCount: 0 };
  try {
    const result = JSON.parse(readFileSync(path, 'utf8')) as Partial<PresenterModelResultRow>;
    return {
      model,
      peakVramMiB: typeof result.peakVramMiB === 'number' ? result.peakVramMiB : null,
      wallTimeSeconds: typeof result.wallTimeSeconds === 'number' ? result.wallTimeSeconds : null,
      audioSeconds: typeof result.audioSeconds === 'number' ? result.audioSeconds : null,
      rtf: typeof result.rtf === 'number' ? result.rtf : null,
      runawayCount: typeof result.runawayCount === 'number' ? result.runawayCount : 0,
    };
  } catch {
    return { model, peakVramMiB: null, wallTimeSeconds: null, audioSeconds: null, rtf: null, runawayCount: 0 };
  }
}

async function main(): Promise<void> {
  const selectedModel = parseModel(process.argv.slice(2));
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['audio.cpp'];
  if (!engine) throw new Error('audio.cpp is missing from runtimes.lock.json; run npm run engines:install');
  const executable = join(config.runtimesDir, engine.exe);
  const scriptPath = join(config.workDir, 'm2', 'presenter-script.txt');
  const voiceRoot = join(ROOT, 'app', 'resources', 'voices');
  const catalogue = JSON.parse(readFileSync(join(voiceRoot, 'catalogue.json'), 'utf8')) as {
    voices: Array<{ id: string; reference: string; referenceText: string }>;
  };
  const ryan = catalogue.voices.find(({ id }) => id === 'ryan');
  if (!ryan) throw new Error('Ryan is missing from app/resources/voices/catalogue.json');
  const voiceRef = join(voiceRoot, ryan.reference);
  for (const path of [executable, scriptPath, voiceRef]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }
  const script = readFileSync(scriptPath, 'utf8');
  const sentences = splitPresenterSentences(script);
  if (sentences.length === 0) throw new Error(`narration has no sentences: ${scriptPath}`);
  const outputDir = join(config.workDir, 'm2', 'presenter');
  mkdirSync(outputDir, { recursive: true });
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const models = PRESENTER_MODELS.filter(({ id }) => selectedModel === 'all' || selectedModel === id);
  let failures = 0;
  for (const model of models) {
    const modelDir = model.id === 'higgs-v3-q8_0'
      ? HIGGS_MODEL_DIR
      : join(config.modelsDir, 'audio', model.directory);
    if (!existsSync(modelDir)) throw new Error(`required model directory not found: ${modelDir}`);
    const modelOutputDir = join(outputDir, model.id);
    mkdirSync(modelOutputDir, { recursive: true });
    try {
      const rendered = await runPresenterModel({
        model: model.id,
        modelDir,
        outputDir: modelOutputDir,
        voiceRef,
        referenceText: ryan.referenceText,
        sentences,
        executable,
        env,
      });
      if (rendered.result.baselineVramMiB !== null) {
        try {
          await waitForVramBaseline(rendered.result.baselineVramMiB);
        } catch (error) {
          const message = (error as Error).message;
          const resultPath = join(modelOutputDir, 'result.json');
          const recorded = JSON.parse(readFileSync(resultPath, 'utf8')) as Record<string, unknown>;
          recorded.vramBaselineReturnError = message;
          writeFileSync(resultPath, `${JSON.stringify(recorded, null, 2)}\n`, 'utf8');
          console.error(`${model.id}: ${message}`);
          failures += 1;
          break;
        }
      }
    } catch (error) {
      const failure = {
        model: model.id,
        wallTimeSeconds: null,
        audioSeconds: null,
        rtf: null,
        peakVramMiB: null,
        runawayCount: 0,
        baselineVramMiB: null,
        peakVramAboveBaselineMiB: null,
        peakVramTotalMiB: null,
        loadTimeSeconds: null,
        error: (error as Error).message,
      };
      writeFileSync(join(modelOutputDir, 'result.json'), `${JSON.stringify(failure, null, 2)}\n`, 'utf8');
      console.error(`${model.id}: ${failure.error}`);
      failures += 1;
    }
  }

  const rows = PRESENTER_MODELS.map(({ id }) => existingResult(outputDir, id));
  const resultsPath = join(outputDir, 'results.md');
  writeFileSync(resultsPath, buildPresenterResultsTable(rows), 'utf8');
  console.log(`Presenter results: ${resultsPath}`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`bakeoff:presenter failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
