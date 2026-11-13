import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requestIllustrationConsistencyImage } from '../src/illustration-client';
import {
  buildConsistencyPage,
  buildConsistencyPrompt,
  planIllustrationConsistencyJobs,
  type ConsistencyPrompts,
  type IllustrationConsistencyItem,
} from '../src/illustration-consistency';
import { EngineProcess } from '../src/server';
import { waitForHttp } from '../src/proc';
import { VramSampler, type VramSample } from '../src/vram';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PROMPTS_PATH = 'C:/Citadex/spike-work/m2/illustration-prompts.json';
const OUTPUT_ROOT = 'C:/Citadex/spike-work/m2/illustrations/consistency';
const ROUND_ONE_ROOT = 'C:/Citadex/spike-work/m2/illustrations/1280x720/flux2-klein-4b';
const ENGINE_DIR = 'C:/Citadex/runtimes/stable-diffusion.cpp/master-1056-9234ad8';
const ENGINE_EXE = join(ENGINE_DIR, 'sd-server.exe');
const PORT = 1234;
const SIZE = { width: 1280, height: 720 };
const FLUX = {
  diffusionModel: 'models/image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf',
  vae: 'models/image/flux2-vae/diffusion_pytorch_model.safetensors',
  llm: 'models/image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf', steps: 4,
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

async function readRoundOneTimings(): Promise<Map<string, number>> {
  const timings = new Map<string, number>();
  for (const logPath of [
    'C:/Citadex/spike-work/m2/illustrations-run.log',
    'C:/Citadex/spike-work/m2/illustrations-run2.log',
  ]) {
    try {
      const log = await readFile(logPath, 'utf8');
      for (const line of log.split(/\r?\n/)) {
        const normalized = line.trim();
        const match = /^FLUX\.2 klein 4B · ([^ ·]+) · ([^:]+): ([\d.]+) s$/.exec(normalized)
          ?? /^FLUX\.2 klein 4B ([^ ]+) ([^:]+): ([\d.]+) s$/.exec(normalized);
        if (match) timings.set(`${match[1]}/${match[2]}`, Number(match[3]));
      }
    } catch { /* Round-one timings were not saved in every run. */ }
  }
  return timings;
}

async function main(): Promise<void> {
  const prompts = JSON.parse(await readFile(PROMPTS_PATH, 'utf8')) as ConsistencyPrompts;
  const jobs = planIllustrationConsistencyJobs(prompts);
  await mkdir(OUTPUT_ROOT, { recursive: true });
  const roundOneTimings = await readRoundOneTimings();
  const items: IllustrationConsistencyItem[] = [];
  for (const styleId of prompts.finalStyles) {
    for (const subject of prompts.subjects) {
      const imagePath = join(ROUND_ONE_ROOT, styleId, `${subject.id}.png`);
      const relativeImagePath = `${'A'}/${styleId}/${subject.id}.png`;
      await mkdir(dirname(join(OUTPUT_ROOT, relativeImagePath)), { recursive: true });
      await copyFile(imagePath, join(OUTPUT_ROOT, relativeImagePath));
      items.push({
        styleId, styleName: styleId, subjectId: subject.id, subjectName: subject.id, method: 'A',
        imagePath: relativeImagePath, seconds: roundOneTimings.get(`${styleId}/${subject.id}`) ?? null,
      });
    }
  }

  const sampler = new VramSampler();
  const monitor = await sampler.start();
  if (!monitor.ok) throw new Error(monitor.error);
  const engine = new EngineProcess();
  const start = engine.start(ENGINE_EXE, [
    '--diffusion-model', resolve(ROOT, FLUX.diffusionModel), '--vae', resolve(ROOT, FLUX.vae),
    '--llm', resolve(ROOT, FLUX.llm), '--cfg-scale', '1.0', '--steps', String(FLUX.steps),
    '--listen-ip', '127.0.0.1', '--listen-port', String(PORT),
  ], { cwd: ENGINE_DIR, env: { ...process.env, PATH: `${ENGINE_DIR};${join(ENGINE_DIR, 'cudart-runtime')};${process.env.PATH ?? ''}` } });
  if (!start.ok) {
    await sampler.stop();
    throw new Error(start.error);
  }

  const timings: Record<'B' | 'C', number[]> = { B: [], C: [] };
  let vramSample: VramSample | undefined;
  try {
    const readinessController = new AbortController();
    try {
      await Promise.race([
        waitForHttp(`http://127.0.0.1:${PORT}/`, 600_000, { intervalMs: 500, signal: readinessController.signal })
          .then((value) => { if (!value.ok) throw new Error(value.error); }),
        engine.waitForExit(600_000).then((value) => { throw new Error(value.ok ? `sd-server exited with code ${value.code} before becoming ready` : value.error); }),
      ]);
    } finally { readinessController.abort(); }
    const baseUrl = `http://127.0.0.1:${PORT}`;
    const firstBImageByStyle = new Map<string, Buffer>();
    const firstJobsByStyle = new Map<string, typeof jobs>();
    for (const job of jobs) {
      const group = firstJobsByStyle.get(job.style.id) ?? [];
      group.push(job);
      firstJobsByStyle.set(job.style.id, group);
    }
    for (const styleId of prompts.finalStyles) {
      const styleJobs = firstJobsByStyle.get(styleId) ?? [];
      for (const job of styleJobs.filter(({ method }) => method === 'sheet')) {
        const prompt = buildConsistencyPrompt(job.subject.text, job.style.sheet, prompts.suffix);
        const result = await requestIllustrationConsistencyImage(baseUrl, { ...FLUX, prompt, seed: job.seed, size: SIZE });
        const relativeImagePath = `B/${styleId}/${job.subject.id}.png`;
        await mkdir(dirname(join(OUTPUT_ROOT, relativeImagePath)), { recursive: true });
        await writeFile(join(OUTPUT_ROOT, relativeImagePath), result.png);
        if (job.subject.id === prompts.subjects[0]?.id) firstBImageByStyle.set(styleId, result.png);
        timings.B.push(result.elapsedMs);
        items.push({ styleId, styleName: styleId, subjectId: job.subject.id, subjectName: job.subject.id, method: 'B', imagePath: relativeImagePath, seconds: result.elapsedMs / 1000 });
        console.log(`B ${styleId} ${job.subject.id}: ${(result.elapsedMs / 1000).toFixed(1)} s`);
      }
      for (const job of styleJobs.filter(({ method }) => method === 'reference')) {
        const prompt = buildConsistencyPrompt(job.subject.text, job.style.sheet, prompts.suffix);
        const reference = job.subject.id === prompts.subjects[0]?.id ? undefined : firstBImageByStyle.get(styleId);
        if (job.subject.id !== prompts.subjects[0]?.id && !reference) throw new Error(`missing B reference image for ${styleId}`);
        const result = await requestIllustrationConsistencyImage(baseUrl, { ...FLUX, prompt, seed: job.seed, size: SIZE }, reference);
        const relativeImagePath = `C/${styleId}/${job.subject.id}.png`;
        await mkdir(dirname(join(OUTPUT_ROOT, relativeImagePath)), { recursive: true });
        await writeFile(join(OUTPUT_ROOT, relativeImagePath), result.png);
        timings.C.push(result.elapsedMs);
        items.push({ styleId, styleName: styleId, subjectId: job.subject.id, subjectName: job.subject.id, method: 'C', imagePath: relativeImagePath, seconds: result.elapsedMs / 1000 });
        console.log(`C ${styleId} ${job.subject.id}: ${(result.elapsedMs / 1000).toFixed(1)} s`);
      }
    }
  } finally {
    const stopped = await engine.stop();
    const sample = await sampler.stop();
    if (!stopped.ok) throw new Error(stopped.error);
    if (!sample.ok) throw new Error(sample.error);
    vramSample = sample.sample;
  }
  if (!vramSample) throw new Error('VRAM sample was not captured');

  await writeFile(join(OUTPUT_ROOT, 'result.json'), `${JSON.stringify({
    model: 'FLUX.2 klein 4B', size: SIZE, imageCount: items.length,
    imageTimeMs: {
      B: { median: median(timings.B), maximum: Math.max(...timings.B) },
      C: { median: median(timings.C), maximum: Math.max(...timings.C) },
    },
    vramMiB: { baseline: vramSample.baselineMiB, peakAboveBaseline: vramSample.deltaMiB, peakTotal: vramSample.peakMiB },
  }, null, 2)}\n`);
  await writeFile(join(OUTPUT_ROOT, 'consistency.html'), buildConsistencyPage(items, SIZE));
  console.log(`Wrote ${items.length} images and ${join(OUTPUT_ROOT, 'consistency.html')}`);
}

main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
