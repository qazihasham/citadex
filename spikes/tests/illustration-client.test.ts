import { createServer } from 'node:http';
import { once } from 'node:events';
import { afterEach, describe, expect, it } from 'vitest';
import { requestIllustrationConsistencyImage, requestIllustrationImage } from '../src/illustration-client';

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

describe('requestIllustrationConsistencyImage', () => {
  let server: ReturnType<typeof createServer> | undefined;

  afterEach(async () => {
    if (server?.listening) {
      server.close();
      await once(server, 'close');
    }
  });

  it('polls queued image generation until completion and sends the first reference image', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const urls: string[] = [];
    server = createServer((request, response) => {
      urls.push(`${request.method} ${request.url ?? ''}`);
      if (request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ status: 'completed', result: { images: [{ b64_json: Buffer.from('generated').toString('base64'), index: 0, generation_info: '' }], output_format: 'png' } }));
        return;
      }
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        bodies.push(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>);
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ id: 'job-1', kind: 'img_gen', poll_url: '/sdcpp/v1/jobs/job-1', status: 'queued' }));
      });
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('fake server did not bind a TCP port');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const request = { diffusionModel: 'diffusion.gguf', vae: 'vae.safetensors', llm: 'qwen.gguf', prompt: 'sheet prompt', seed: 4242, steps: 4, size: { width: 1280, height: 720 } };

    const result = await requestIllustrationConsistencyImage(baseUrl, request, Buffer.from('subject-one-png'));

    expect(urls).toEqual(['POST /sdcpp/v1/img_gen', 'GET /sdcpp/v1/jobs/job-1']);
    expect(bodies).toEqual([{
      prompt: 'sheet prompt', width: 1280, height: 720, sample_steps: 4, cfg_scale: 1, seed: 4242,
      ref_images: [Buffer.from('subject-one-png').toString('base64')],
    }]);
    expect(result.png).toEqual(Buffer.from('generated'));
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('throws the server error when asynchronous image generation fails', async () => {
    server = createServer((request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(request.method === 'POST'
        ? { id: 'job-2', kind: 'img_gen', poll_url: '/sdcpp/v1/jobs/job-2', status: 'queued' }
        : { status: 'failed', error: 'reference image rejected' }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('fake server did not bind a TCP port');

    await expect(requestIllustrationConsistencyImage(`http://127.0.0.1:${address.port}`, {
      diffusionModel: 'diffusion.gguf', vae: 'vae.safetensors', llm: 'qwen.gguf',
      prompt: 'sheet prompt', seed: 4242, steps: 4, size: { width: 1280, height: 720 },
    }, Buffer.from('subject-one-png'))).rejects.toThrow('reference image rejected');
  });
});
