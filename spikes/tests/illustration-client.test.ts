import { createServer } from 'node:http';
import { once } from 'node:events';
import { afterEach, describe, expect, it } from 'vitest';
import { requestIllustrationImage } from '../src/illustration-client';

describe('requestIllustrationImage', () => {
  let server: ReturnType<typeof createServer> | undefined;

  afterEach(async () => {
    if (server?.listening) {
      server.close();
      await once(server, 'close');
    }
  });

  it('sends the generation settings to the documented endpoint and returns PNG bytes', async () => {
    let received: { url?: string; body?: Record<string, unknown> } = {};
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        received = { url: request.url, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown> };
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ images: [Buffer.from('png-data').toString('base64')] }));
      });
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('fake server did not bind a TCP port');

    const result = await requestIllustrationImage(`http://127.0.0.1:${address.port}`, {
      diffusionModel: 'diffusion.gguf', vae: 'vae.safetensors', llm: 'qwen.gguf',
      prompt: 'manga subject, no text', seed: 4242, steps: 4, size: { width: 720, height: 1280 },
    });

    expect(received.url).toBe('/sdapi/v1/txt2img');
    expect(received.body).toMatchObject({ prompt: 'manga subject, no text', width: 720, height: 1280, steps: 4, cfg_scale: 1, seed: 4242, batch_size: 1 });
    expect(result.png).toEqual(Buffer.from('png-data'));
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
  });
});
