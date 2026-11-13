export interface ImageArgsOptions {
  diffusionModel: string;
  vae: string;
  llm: string;
  prompt: string;
  outputPath: string;
  seed: number;
  steps?: number;
  width?: number;
  height?: number;
}

export function buildImageArgs(options: ImageArgsOptions): string[] {
  return [
    '--diffusion-model', options.diffusionModel,
    '--vae', options.vae,
    '--llm', options.llm,
    '-p', options.prompt,
    '--cfg-scale', '1.0',
    '--steps', String(options.steps ?? 8),
    '-H', String(options.height ?? 512),
    '-W', String(options.width ?? 512),
    '--seed', String(options.seed),
    '-o', options.outputPath,
  ];
}

export interface PngSize {
  width: number;
  height: number;
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function readPngSize(png: Buffer): PngSize {
  if (png.length < 24 || !png.subarray(0, 8).equals(PNG_SIGNATURE) || png.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('not a PNG with a valid IHDR');
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
