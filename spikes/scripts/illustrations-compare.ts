import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requestIllustrationImage } from '../src/illustration-client';
import {
  buildIllustrationPrompt,
  buildIllustrationSheet,
  ILLUSTRATION_MODELS,
  assertIllustrationImageCount,
  planIllustrationJobs,
  runIllustrationGenerationSequence,
  waitForIllustrationServer,
  type IllustrationModel,
  type IllustrationPrompts,
  type IllustrationSheetItem,
  type IllustrationSize,
} from '../src/illustrations';
import { EngineProcess } from '../src/server';
import { waitForHttp } from '../src/proc';
import { VramSampler, type VramSample } from '../src/vram';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PROMPTS_PATH = 'C:/Citadex/spike-work/m2/illustration-prompts.json';
const OUTPUT_ROOT = 'C:/Citadex/spike-work/m2/illustrations';
const ENGINE_DIR = 'C:/Citadex/runtimes/stable-diffusion.cpp/master-1056-9234ad8';
const ENGINE_EXE = join(ENGINE_DIR, 'sd-server.exe');
const PORT = 1234;
const TIMEOUT_MS = 180_000;

interface ModelConfig {
  id: IllustrationModel;
  slug: string;
  diffusionModel: string;
  vae: string;
  llm: string;
  steps: number;
}

const MODELS: Record<IllustrationModel, ModelConfig> = {
  'Z-Image Turbo': {
    id: 'Z-Image Turbo', slug: 'z-image-turbo',
    diffusionModel: 'models/image/z-image-turbo/z_image_turbo-Q8_0.gguf',
    vae: 'models/image/vae/split_files/vae/ae.safetensors',
    llm: 'models/image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf', steps: 8,
  },
  'FLUX.2 klein 4B': {
    id: 'FLUX.2 klein 4B', slug: 'flux2-klein-4b',
    diffusionModel: 'models/image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf',
    vae: 'models/image/flux2-vae/diffusion_pytorch_model.safetensors',
    llm: 'models/image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf', steps: 4,
  },
};

function parseArgs(args: string[]): { size: IllustrationSize; sizeName: string; styles?: string[] } {
  let sizeName = '1280x720';
  let styles: string[] | undefined;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--size') sizeName = args[++index] ?? '';
    else if (args[index] === '--styles') styles = (args[++index] ?? '').split(',').filter(Boolean);
    else throw new Error(`unknown argument: ${args[index]}`);
  }
  const match = /^(\d+)x(\d+)$/.exec(sizeName);
  if (!match) throw new Error('--size must be WIDTHxHEIGHT');
  const size = { width: Number(match[1]), height: Number(match[2]) };
  if (size.width < 1 || size.height < 1) throw new Error('--size dimensions must be positive');
  if (styles && styles.length === 0) throw new Error('--styles requires at least one style id');
  return { size, sizeName, styles };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

async function runModel(model: ModelConfig, jobs: ReturnType<typeof planIllustrationJobs>, prompts: IllustrationPrompts, size: IllustrationSize, sizeName: string): Promise<IllustrationSheetItem[]> {
  const outputDir = join(OUTPUT_ROOT, sizeName, model.slug);
  await mkdir(outputDir, { recursive: true });
  const sampler = new VramSampler();
  const monitor = await sampler.start();
  if (!monitor.ok) throw new Error(monitor.error);

  const engine = new EngineProcess();
  const start = engine.start(ENGINE_EXE, [
    '--diffusion-model', resolve(ROOT, model.diffusionModel), '--vae', resolve(ROOT, model.vae),
    '--llm', resolve(ROOT, model.llm), '--cfg-scale', '1.0', '--steps', String(model.steps),
    '--listen-ip', '127.0.0.1', '--listen-port', String(PORT),
  ], { cwd: ENGINE_DIR, env: { ...process.env, PATH: `${ENGINE_DIR};${join(ENGINE_DIR, 'cudart-runtime')};${process.env.PATH ?? ''}` } });
  if (!start.ok) {
    await sampler.stop();
    throw new Error(start.error);
  }

  let timings: number[] = [];
  let loadMs = 0;
  let vramSample: VramSample | undefined;
  const sheetItems: IllustrationSheetItem[] = [];
  const modelJobs = jobs.filter((job) => job.model === model.id);
  try {
    const readinessController = new AbortController();
    try {
      await waitForIllustrationServer(
        waitForHttp(`http://127.0.0.1:${PORT}/`, 600_000, { intervalMs: 500, signal: readinessController.signal }),
        engine.waitForExit(600_000),
      );
    } finally {
      readinessController.abort();
    }
    const baseUrl = `http://127.0.0.1:${PORT}`;
    const sequence = await runIllustrationGenerationSequence(
      modelJobs,
      async () => {
        const job = modelJobs[0];
        if (!job) return 0;
        const prompt = buildIllustrationPrompt(job.subject.text, job.style.phrase, prompts.suffix);
        const warmup = await requestIllustrationImage(baseUrl, {
          diffusionModel: model.diffusionModel, vae: model.vae, llm: model.llm,
          prompt, seed: job.seed, steps: model.steps, size: { width: 256, height: 256 },
        });
        return warmup.elapsedMs;
      },
      async (job) => {
        const prompt = buildIllustrationPrompt(job.subject.text, job.style.phrase, prompts.suffix);
        const { png, elapsedMs } = await requestIllustrationImage(baseUrl, {
          diffusionModel: model.diffusionModel, vae: model.vae, llm: model.llm,
          prompt, seed: job.seed, steps: model.steps, size,
        });
        const relativeImagePath = join(model.slug, job.style.id, `${job.subject.id}.png`).replaceAll('\\', '/');
        const imagePath = join(OUTPUT_ROOT, sizeName, relativeImagePath);
        await mkdir(dirname(imagePath), { recursive: true });
        await writeFile(imagePath, png);
        sheetItems.push({
          styleId: job.style.id, styleName: job.style.id, subjectId: job.subject.id,
          subjectName: job.subject.id, model: model.id, imagePath: relativeImagePath,
          seconds: elapsedMs / 1000,
        });
        console.log(`${model.id} ${job.style.id} ${job.subject.id}: ${(elapsedMs / 1000).toFixed(1)} s`);
        return elapsedMs;
      },
    );
    loadMs = sequence.loadMs;
    timings = sequence.imageTimings;
    assertIllustrationImageCount(model.id, modelJobs.length, sheetItems.length);
  } finally {
    const stopped = await engine.stop();
    const sample = await sampler.stop();
    if (!stopped.ok) throw new Error(stopped.error);
    if (!sample.ok) throw new Error(sample.error);
    vramSample = sample.sample;
  }

  if (!vramSample) throw new Error(`VRAM sample was not captured for ${model.id}`);
  await writeFile(join(outputDir, 'result.json'), `${JSON.stringify({
    model: model.id, size, imageCount: timings.length, loadMs,
    imageTimeMs: { median: median(timings), maximum: Math.max(...timings) },
    vramMiB: {
      baseline: vramSample.baselineMiB,
      peakAboveBaseline: vramSample.deltaMiB,
      peakTotal: vramSample.peakMiB,
    },
  }, null, 2)}\n`);
  return sheetItems;
}

async function main(): Promise<void> {
  const { size, sizeName, styles } = parseArgs(process.argv.slice(2));
  const prompts = JSON.parse(await readFile(PROMPTS_PATH, 'utf8')) as IllustrationPrompts;
  const jobs = planIllustrationJobs(prompts, styles);
  const allItems: IllustrationSheetItem[] = [];
  for (const modelId of ILLUSTRATION_MODELS) {
    allItems.push(...await runModel(MODELS[modelId], jobs, prompts, size, sizeName));
  }
  const outputDir = join(OUTPUT_ROOT, sizeName);
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, 'compare.html'), buildIllustrationSheet(allItems, size));
  console.log(`Wrote ${jobs.length} images and ${join(outputDir, 'compare.html')}`);
}

main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
