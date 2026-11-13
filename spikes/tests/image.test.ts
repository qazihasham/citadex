import { describe, expect, it } from 'vitest';
import { buildImageArgs, readPngSize } from '../src/image';

describe('buildImageArgs', () => {
  it('builds the Z-Image Turbo command arguments', () => {
    expect(buildImageArgs({
      diffusionModel: 'D:\\models\\z_image_turbo-Q8_0.gguf',
      vae: 'D:\\models\\ae.safetensors',
      llm: 'D:\\models\\Qwen3-4B.gguf',
      prompt: 'a hand-drawn whiteboard sketch of a lightbulb, black marker on white',
      outputPath: 'C:\\Citadex\\spike-work\\smoke\\z-image.png',
      seed: 42,
    })).toEqual([
      '--diffusion-model', 'D:\\models\\z_image_turbo-Q8_0.gguf',
      '--vae', 'D:\\models\\ae.safetensors',
      '--llm', 'D:\\models\\Qwen3-4B.gguf',
      '-p', 'a hand-drawn whiteboard sketch of a lightbulb, black marker on white',
      '--cfg-scale', '1.0', '--steps', '8', '-H', '512', '-W', '512',
      '--seed', '42', '-o', 'C:\\Citadex\\spike-work\\smoke\\z-image.png',
    ]);
  });

  it('uses the requested diffusion step count', () => {
    const args = buildImageArgs({
      diffusionModel: 'flux.gguf', vae: 'vae.safetensors', llm: 'qwen.gguf',
      prompt: 'test image', outputPath: 'image.png', seed: 42, steps: 4,
    });

    expect(args).toContain('--steps');
    expect(args[args.indexOf('--steps') + 1]).toBe('4');
  });

  it('uses requested image dimensions', () => {
    const args = buildImageArgs({
      diffusionModel: 'flux.gguf', vae: 'vae.safetensors', llm: 'qwen.gguf',
      prompt: 'test image', outputPath: 'image.png', seed: 42, width: 1280, height: 720,
    });

    expect(args.slice(args.indexOf('-H'), args.indexOf('--seed'))).toEqual(['-H', '720', '-W', '1280']);
  });
});

describe('readPngSize', () => {
  it('reads width and height from the PNG IHDR', () => {
    const png = Buffer.alloc(24);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png, 0);
    png.write('IHDR', 12, 'ascii');
    png.writeUInt32BE(512, 16);
    png.writeUInt32BE(512, 20);

    expect(readPngSize(png)).toEqual({ width: 512, height: 512 });
  });

  it('rejects data that does not contain a PNG IHDR', () => {
    expect(() => readPngSize(Buffer.alloc(24))).toThrow('not a PNG');
  });
});

