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
