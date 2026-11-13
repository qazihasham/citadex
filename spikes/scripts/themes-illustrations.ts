import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requestIllustrationConsistencyImage } from '../src/illustration-client';
import { buildArtifactThemePrompt, createArtifactThemeScenes, planArtifactThemeJobs } from '../src/artifact-themes';
import type { IllustrationPrompts, IllustrationStyle } from '../src/illustrations';
import { EngineProcess } from '../src/server';
import { waitForHttp } from '../src/proc';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = 'C:/Citadex/spike-work/m2';
const OUTPUT = join(WORK, 'themes');
const ENGINE_DIR = 'C:/Citadex/runtimes/stable-diffusion.cpp/master-1056-9234ad8';
const ENGINE_EXE = join(ENGINE_DIR, 'sd-server.exe');
const PORT = 1234;
const SIZE = { width: 1280, height: 720 };
const FLUX = {
  diffusionModel: resolve(ROOT, 'models/image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf'),
  vae: resolve(ROOT, 'models/image/flux2-vae/diffusion_pytorch_model.safetensors'),
  llm: resolve(ROOT, 'models/image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf'), steps: 4,
};

async function main(): Promise<void> {
  const prompts = JSON.parse(await readFile(join(WORK, 'illustration-prompts.json'), 'utf8')) as IllustrationPrompts & { styles: Array<IllustrationStyle & { sheet?: string }> };
  const jobs = planArtifactThemeJobs(prompts);
  const scenes = JSON.parse(await readFile(join(WORK, 'scenes.json'), 'utf8'));
  await mkdir(OUTPUT, { recursive: true });
  const engine = new EngineProcess();
  const start = engine.start(ENGINE_EXE, [
    '--diffusion-model', FLUX.diffusionModel, '--vae', FLUX.vae, '--llm', FLUX.llm, '--cfg-scale', '1.0', '--steps', String(FLUX.steps),
    '--listen-ip', '127.0.0.1', '--listen-port', String(PORT),
  ], { cwd: ENGINE_DIR, env: { ...process.env, PATH: `${ENGINE_DIR};${join(ENGINE_DIR, 'cudart-runtime')};${process.env.PATH ?? ''}` } });
  if (!start.ok) throw new Error(start.error);
  try {
    const readinessController = new AbortController();
    try {
      await Promise.race([
        waitForHttp(`http://127.0.0.1:${PORT}/`, 600_000, { intervalMs: 500, signal: readinessController.signal })
          .then((value) => { if (!value.ok) throw new Error(value.error); }),
        engine.waitForExit(600_000).then((value) => {
          if (!value.ok) throw new Error(value.error);
          const stderrTail = engine.stderr.trim().slice(-2000);
          throw new Error([`sd-server exited with code ${value.code} before becoming ready`, stderrTail].filter(Boolean).join('\n'));
        }),
      ]);
    } finally { readinessController.abort(); }

    for (const job of jobs) {
      const directory = join(OUTPUT, job.theme.id);
      await mkdir(directory, { recursive: true });
      const prompt = buildArtifactThemePrompt(job.subject.text, job.style.sheet, job.theme.palette, prompts.suffix);
      const result = await requestIllustrationConsistencyImage(`http://127.0.0.1:${PORT}`, { ...FLUX, prompt, seed: job.seed, size: SIZE });
      await writeFile(join(directory, `${job.subject.id}.png`), result.png);
      console.log(`${job.theme.id} ${job.subject.id}: ${(result.elapsedMs / 1000).toFixed(1)} s`);
    }
  } finally {
    const stopped = await engine.stop();
    if (!stopped.ok) throw new Error(stopped.error);
  }

  for (const theme of new Set(jobs.map(({ theme }) => theme))) {
    const directory = join(OUTPUT, theme.id);
    const themedScenes = createArtifactThemeScenes(scenes, theme.id, directory);
    await writeFile(join(directory, 'scenes.json'), `${JSON.stringify(themedScenes, null, 2)}\n`);
  }
  console.log(`Wrote 16 Illustrations and scene files under ${OUTPUT}`);
}

main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
