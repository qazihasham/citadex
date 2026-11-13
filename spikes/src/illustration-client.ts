import { buildImageArgs } from './image';
import type { IllustrationSize } from './illustrations';

export interface IllustrationGenerationRequest {
  diffusionModel: string;
  vae: string;
  llm: string;
  prompt: string;
  seed: number;
  steps: number;
  size: IllustrationSize;
}

export async function requestIllustrationImage(baseUrl: string, request: IllustrationGenerationRequest): Promise<{ png: Buffer; elapsedMs: number }> {
  const args = buildImageArgs({
    diffusionModel: request.diffusionModel,
    vae: request.vae,
    llm: request.llm,
    prompt: request.prompt,
    outputPath: '',
    seed: request.seed,
    steps: request.steps,
    width: request.size.width,
    height: request.size.height,
  });
  const read = (name: string): string => {
    const index = args.indexOf(name);
    if (index < 0 || !args[index + 1]) throw new Error(`image arguments omitted ${name}`);
    return args[index + 1]!;
  };
  const startedAt = performance.now();
  const response = await fetch(`${baseUrl}/sdapi/v1/txt2img`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      prompt: read('-p'),
      width: Number(read('-W')),
      height: Number(read('-H')),
      steps: Number(read('--steps')),
      cfg_scale: Number(read('--cfg-scale')),
      seed: Number(read('--seed')),
      batch_size: 1,
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw new Error(`image generation returned HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const payload = await response.json() as { images?: string[] };
  if (!payload.images?.[0]) throw new Error('sd-server response contained no image');
  return { png: Buffer.from(payload.images[0], 'base64'), elapsedMs: performance.now() - startedAt };
}

export async function requestIllustrationConsistencyImage(
  baseUrl: string,
  request: IllustrationGenerationRequest,
  referenceImage?: Buffer,
): Promise<{ png: Buffer; elapsedMs: number }> {
  const args = buildImageArgs({
    diffusionModel: request.diffusionModel, vae: request.vae, llm: request.llm,
    prompt: request.prompt, outputPath: '', seed: request.seed, steps: request.steps,
    width: request.size.width, height: request.size.height,
  });
  const read = (name: string): string => {
    const index = args.indexOf(name);
    if (index < 0 || !args[index + 1]) throw new Error(`image arguments omitted ${name}`);
    return args[index + 1]!;
  };
  const body: Record<string, unknown> = {
    prompt: read('-p'), width: Number(read('-W')), height: Number(read('-H')),
    sample_steps: Number(read('--steps')), cfg_scale: Number(read('--cfg-scale')),
    seed: Number(read('--seed')),
  };
  if (referenceImage) body.ref_images = [referenceImage.toString('base64')];
  const startedAt = performance.now();
  const timeoutMs = 180_000;
  const deadline = startedAt + timeoutMs;
  const response = await fetch(`${baseUrl}/sdcpp/v1/img_gen`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`image generation returned HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const job = await response.json() as { poll_url?: string };
  if (!job.poll_url) throw new Error('sd-server response omitted the image generation poll URL');

  while (performance.now() < deadline) {
    const remainingMs = deadline - performance.now();
    const pollResponse = await fetch(new URL(job.poll_url, baseUrl), { signal: AbortSignal.timeout(Math.max(1, Math.ceil(remainingMs))) });
    if (!pollResponse.ok) throw new Error(`image generation polling returned HTTP ${pollResponse.status}: ${(await pollResponse.text()).slice(0, 500)}`);
    const payload = await pollResponse.json() as {
      status?: string;
      error?: string;
      result?: { images?: Array<{ b64_json?: string }> };
    };
    if (payload.status === 'failed') throw new Error(payload.error || 'sd-server image generation failed');
    if (payload.status === 'completed') {
      const image = payload.result?.images?.[0]?.b64_json;
      if (!image) throw new Error('sd-server completed without an image');
      return { png: Buffer.from(image, 'base64'), elapsedMs: performance.now() - startedAt };
    }
    const pauseMs = Math.min(500, deadline - performance.now());
    if (pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  throw new Error(`image generation timed out after ${timeoutMs}ms`);
}
