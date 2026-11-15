import { expect, test, vi } from 'vitest'
import { EngineScheduler } from './engine-scheduler'
import type { EngineProcessHandle } from './engine-process'
import { buildIllustrationPrompt, buildSdServerArgs, drawIllustration, IllustrationEngine } from './illustration-engine'

class FakeProcess implements EngineProcessHandle {
  running = false
  exited = new Promise<Error>(() => {})
  start = vi.fn(async () => { this.running = true })
  stop = vi.fn(async () => { this.running = false })
  isRunning(): boolean { return this.running }
}

const paths = { executablePath: 'C:/sd/sd-server.exe', diffusionModel: 'C:/models/flux.gguf', vae: 'C:/models/vae.safetensors', llm: 'C:/models/qwen.gguf' }
const done = (b64: string) => new Response(JSON.stringify({ status: 'completed', result: { images: [{ b64_json: b64 }] } }))

test('builds sd-server arguments for FLUX.2 klein with CPU text encoder', () => {
  expect(buildSdServerArgs(paths, 43123)).toEqual([
    '--diffusion-model', 'C:/models/flux.gguf', '--vae', 'C:/models/vae.safetensors', '--llm', 'C:/models/qwen.gguf', '--backend', 'te=cpu', '--cfg-scale', '1.0', '--steps', '4', '--listen-ip', '127.0.0.1', '--listen-port', '43123',
  ])
})

test('keeps charts, graph marks and all text out of Illustration subjects and styles', () => {
  const prompt = buildIllustrationPrompt('A rising trend', 'technical marker style', 'navy and gold')
  for (const forbidden of ['no charts', 'no graphs', 'no axes', 'no trend arrows', 'no numbers', 'no letters', 'no words']) {
    expect(prompt).toContain(forbidden)
  }
})

test('builds sd-server and generation settings for Z-Image Turbo', async () => {
  const zImagePaths = { ...paths, diffusionModel: 'C:/models/z-image.gguf', vae: 'C:/models/z-vae.safetensors', steps: 8 }
  expect(buildSdServerArgs(zImagePaths, 43123)).toContain('8')
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ poll_url: '/jobs/1' })))
    .mockResolvedValueOnce(done('aGVsbG8='))
  const engine = new IllustrationEngine(zImagePaths, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch })
  await engine.start()
  await engine.generate({ subject: 'x', styleSheet: 'y', palette: 'z', seed: 1 })
  const body = JSON.parse(String(fetch.mock.calls.find(([url]) => String(url).endsWith('/sdcpp/v1/img_gen'))?.[1]?.body))
  expect(body.sample_steps).toBe(8)
  await engine.stop()
})

test('switching an active Illustration engine restarts it with the selected model', async () => {
  const children = [new FakeProcess(), new FakeProcess()]
  const restartedProcess = children[1]
  const engine = new IllustrationEngine(paths, {
    createProcess: () => children.shift()!,
    freePort: async () => 43123,
    fetch: vi.fn(async () => new Response('{}')),
  })
  await engine.start()

  await engine.setModel({ diffusionModel: 'C:/models/z-image.gguf', vae: 'C:/models/z-vae.safetensors', steps: 8, cfgScale: 1.0 })

  expect(engine.isRunning()).toBe(true)
  expect(engine.getModel()).toMatchObject({ diffusionModel: 'C:/models/z-image.gguf', steps: 8 })
  expect(restartedProcess.start).toHaveBeenCalledWith(paths.executablePath, expect.arrayContaining(['C:/models/z-image.gguf', '8']))
  expect(children).toHaveLength(0)
  await engine.stop()
})

test('builds theme prompt in order with the fixed grounding ending', () => {
  expect(buildIllustrationPrompt('A neuron', 'simple flat forms', 'navy and coral')).toBe('subject concept: A neuron; no charts, no graphs, no axes, no trend arrows, no numbers, no letters, no words, style: simple flat forms; no charts, no graphs, no axes, no trend arrows, no numbers, no letters, no words, colours: navy and coral, clean composition, plain background, no charts, no graphs, no axes, no trend arrows, no numbers, no letters, no words')
})

test('draws a 1024 square PNG through the GPU scheduler and polls completed job', async () => {
  const child = new FakeProcess()
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const engine = new IllustrationEngine(paths, { createProcess: () => child, freePort: async () => 43123, pollIntervalMs: 0, fetch: vi.fn(async (input, init) => {
    const url = String(input); calls.push({ url, init })
    if (url === 'http://127.0.0.1:43123/') return new Response('{}')
    if (url.endsWith('/health')) return new Response('Not found', { status: 404 })
    if (url.endsWith('/sdcpp/v1/img_gen')) return new Response(JSON.stringify({ poll_url: '/jobs/1' }))
    return done('aGVsbG8=')
  }) })
  const png = await drawIllustration({ subject: 'A neuron', styleSheet: 'simple flat forms', palette: 'navy and coral', seed: 17 }, new EngineScheduler(), engine)
  expect(png.toString()).toBe('hello')
  expect(engine.device).toBe('gpu')
  expect(child.start).toHaveBeenCalledWith(paths.executablePath, expect.arrayContaining(['--listen-port', '43123']))
  expect(calls[0].url).toBe('http://127.0.0.1:43123/')
  const body = JSON.parse(String(calls.find(({ url }) => url.endsWith('/sdcpp/v1/img_gen'))?.init?.body))
  expect(body).toMatchObject({ prompt: expect.stringContaining('no charts'), width: 1024, height: 1024, seed: 17 })
  await engine.stop()
})

test.each([
  ['failed', new Response(JSON.stringify({ status: 'failed', error: 'model error' })) , 'model error'],
  ['completed without image', new Response(JSON.stringify({ status: 'completed', result: { images: [] } })), 'completed without an image'],
] as const)('reports polling response %s', async (_label, payload, message) => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ poll_url: '/jobs/1' })))
    .mockResolvedValueOnce(payload)
  const engine = new IllustrationEngine(paths, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch })
  await engine.start()
  await expect(engine.generate({ subject: 'x', styleSheet: 'y', palette: 'z', seed: 1 })).rejects.toThrow(message)
  await engine.stop()
})

test('times out a pending async job and propagates abort', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ poll_url: '/jobs/1' })))
    .mockImplementation(async () => new Response(JSON.stringify({ status: 'running' })))
  const timed = new IllustrationEngine(paths, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch, timeoutMs: 5, pollIntervalMs: 0 })
  await timed.start()
  await expect(timed.generate({ subject: 'x', styleSheet: 'y', palette: 'z', seed: 1 })).rejects.toThrow('timed out')
  await timed.stop()
  const aborted = new AbortController(); aborted.abort()
  const other = new IllustrationEngine(paths, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch })
  await other.start()
  await expect(other.generate({ subject: 'x', styleSheet: 'y', palette: 'z', seed: 1 }, aborted.signal)).rejects.toThrow()
  await other.stop()
})
