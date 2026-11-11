import { expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { deferred } from './engine-deferred'
import type { EngineProcessHandle } from './engine-process'
import { buildLlamaServerArgs, LlamaServer, readLlamaPaths } from './llama-server'

class FakeProcess implements EngineProcessHandle {
  running = false
  readonly death = deferred<Error>()
  readonly exited = this.death.promise
  start = vi.fn(async () => { this.running = true })
  stop = vi.fn(async () => { this.running = false })
  isRunning(): boolean { return this.running }
}

const chatOptions = { id: 'llm', mode: 'chat', executablePath: 'C:/runtime/llama-server.exe', modelPath: 'D:/models/chat.gguf' } as const

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/llama/${name}.json`, import.meta.url), 'utf8')
}

test.each([
  ['chat', ['-m', 'D:/models/model.gguf', '--mmproj', 'C:/Citadex/models/llm/qwen3.5-9b/mmproj-F16.gguf', '-ngl', '99', '-np', '1', '-c', '8192', '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off']],
  ['embedding', ['-m', 'D:/models/model.gguf', '-ngl', '0', '-c', '4096', '-b', '4096', '-ub', '4096', '--embedding', '--pooling', 'mean', '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off']],
] as const)('builds the measured %s llama-server flags', (mode, expected) => {
  expect(buildLlamaServerArgs({ mode, modelPath: 'D:/models/model.gguf', port: 43123 })).toEqual(expected)
})

test('resolves engine paths from settings with the M0 defaults in one place', () => {
  expect(readLlamaPaths({ get: () => null })).toEqual({
    executablePath: 'C:/Citadex/runtimes/llama.cpp/b12192/llama-server.exe',
    chatModelPath: 'C:/Citadex/models/llm/qwen3.5-9b/Qwen3.5-9B-Q5_K_M.gguf',
    mmprojPath: 'C:/Citadex/models/llm/qwen3.5-9b/mmproj-F16.gguf',
    embeddingModelPath: 'C:/Citadex/models/embed/embeddinggemma-2/embeddinggemma-2-Q8_0.gguf',
  })
  const stored = new Map([
    ['engines.llamaServerPath', 'C:/custom/llama-server.exe'],
    ['models.chatPath', 'C:/custom/chat.gguf'],
    ['models.mmprojPath', 'C:/custom/mmproj.gguf'],
    ['models.embeddingPath', 'C:/custom/embedding.gguf'],
  ])
  expect(readLlamaPaths({ get: (key) => stored.get(key) ?? null })).toEqual({
    executablePath: 'C:/custom/llama-server.exe',
    chatModelPath: 'C:/custom/chat.gguf',
    mmprojPath: 'C:/custom/mmproj.gguf',
    embeddingModelPath: 'C:/custom/embedding.gguf',
  })
})

test('starts on a free loopback port and waits through connection refusal and loading health responses', async () => {
  const process = new FakeProcess()
  const request = vi.fn<typeof fetch>()
    .mockRejectedValueOnce(new Error('ECONNREFUSED'))
    .mockResolvedValueOnce(new Response('{"status":"loading model"}', { status: 503 }))
    .mockResolvedValueOnce(new Response('{"status":"ok"}'))
  const engine = new LlamaServer({ ...chatOptions, mmprojPath: 'D:/models/mmproj.gguf', pollIntervalMs: 1 }, {
    createProcess: () => process, freePort: async () => 43123, fetch: request,
  })
  expect(engine.isRunning()).toBe(false)
  await engine.start()
  expect(engine.isRunning()).toBe(true)
  expect(engine.device).toBe('gpu')
  expect(process.start).toHaveBeenCalledWith('C:/runtime/llama-server.exe', [
    '-m', 'D:/models/chat.gguf', '--mmproj', 'D:/models/mmproj.gguf', '-ngl', '99', '-np', '1', '-c', '8192',
    '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off',
  ])
  expect(request).toHaveBeenCalledTimes(3)
  expect(request.mock.calls.every(([url]) => url === 'http://127.0.0.1:43123/health')).toBe(true)
  await engine.stop()
  expect(process.stop).toHaveBeenCalledTimes(1)
  expect(engine.isRunning()).toBe(false)
})

test.each(['health failure', 'timeout', 'crash'] as const)('cleans up failed readiness after %s and can restart', async (failure) => {
  const failed = new FakeProcess()
  const recovered = new FakeProcess()
  let healthy = false
  const request = vi.fn<typeof fetch>(async () => {
    if (healthy) return new Response('{"status":"ok"}')
    if (failure === 'crash') {
      failed.running = false
      failed.death.resolve(new Error('Engine exited (7)'))
    }
    return new Response('{}', { status: failure === 'health failure' ? 500 : 503 })
  })
  const engine = new LlamaServer({ ...chatOptions, pollIntervalMs: 1, readinessTimeoutMs: 20 }, {
    createProcess: vi.fn().mockReturnValueOnce(failed).mockReturnValueOnce(recovered),
    freePort: async () => 43123, fetch: request,
  })
  await expect(engine.start()).rejects.toThrow(
    failure === 'health failure' ? 'HTTP 500' : failure === 'timeout' ? 'within 20 ms' : 'Engine exited (7)',
  )
  expect(failed.stop).toHaveBeenCalledTimes(1)
  expect(engine.isRunning()).toBe(false)
  healthy = true
  await engine.start()
  expect(engine.isRunning()).toBe(true)
  await engine.stop()
})

test.each([
  { data: [] },
  { data: [{ index: 0, embedding: [1] }, { index: 0, embedding: [2] }] },
  { data: [{ index: 1, embedding: [1] }, { index: 2, embedding: [2] }] },
  { data: [{ embedding: [1] }, { embedding: [2] }] },
  { data: [{ index: 0, embedding: [] }, { index: 1, embedding: [] }] },
  { data: [{ index: 0, embedding: [1, 'bad'] }, { index: 1, embedding: [2, 3] }] },
  { data: [{ index: 0, embedding: [1] }, { index: 1, embedding: [2, 3] }] },
])('rejects incomplete or malformed embedding vectors: %j', async (body) => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(Response.json(body))
  const engine = new LlamaServer({ ...chatOptions, mode: 'embedding' }, {
    createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request,
  })
  await engine.start()
  await expect(engine.embed(['first', 'second'], 'document')).rejects.toThrow('Invalid embedding response')
  await engine.stop()
})

test('requests a chat completion and parses text, reasoning length and timings from the M0 response shape', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response(fixture('chat-completion')))
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  await engine.start()
  expect(await engine.chat({ messages: [{ role: 'user', content: 'Say ready' }], max_tokens: 8, temperature: 0 })).toEqual({
    responseText: 'ready', finishReason: 'stop', reasoningChars: 8, promptTokens: 2048, promptTokensPerSecond: 123.4,
    predictedTokens: 256, generationTokensPerSecond: 21.5,
  })
  expect(request.mock.calls[1][0]).toBe('http://127.0.0.1:43123/v1/chat/completions')
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    messages: [{ role: 'user', content: 'Say ready' }], max_tokens: 8, temperature: 0, stream: false,
  })
  await engine.stop()
})

test('sends JSON-schema response_format unchanged and exposes the parsed structured response', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response(fixture('chat-schema')))
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  const response_format = {
    type: 'json_schema' as const,
    json_schema: { name: 'verdict', strict: true, schema: {
      type: 'object', additionalProperties: false, required: ['verdict', 'reason'],
      properties: { verdict: { type: 'string' }, reason: { type: 'string' } },
    } },
  }
  await engine.start()
  const result = await engine.chat({ messages: [{ role: 'user', content: 'Verify the unit' }], response_format })
  expect(result.json).toEqual({ verdict: 'supported', reason: 'The unit is identical to the provided quote.' })
  expect(result.generationTokensPerSecond).toBeNull()
  expect(result.reasoningChars).toBe(0)
  expect(JSON.parse(String(request.mock.calls[1][1]?.body)).response_format).toEqual(response_format)
  await engine.stop()
})

test('returns truncated schema text and finish reason without throwing on malformed JSON', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { role: 'assistant', content: '{"verdict":"supported"' }, finish_reason: 'length' }] }))
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  await engine.start()
  const response = await engine.chat({ messages: [{ role: 'user', content: 'Verify' }], response_format: {
    type: 'json_schema', json_schema: { name: 'verdict', schema: { type: 'object' } },
  } })
  expect(response).toMatchObject({ responseText: '{"verdict":"supported"', finishReason: 'length' })
  expect(response.json).toBeUndefined()
  await engine.stop()
})

test('counts the full chat prompt with the server template before inference', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(Response.json({ object: 'response.input_tokens', input_tokens: 6144 }))
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  await engine.start()
  const chatRequest = { messages: [{ role: 'user' as const, content: 'Read these passages.' }], max_tokens: 2048,
    response_format: { type: 'json_schema' as const, json_schema: { name: 'claims', strict: true, schema: { type: 'object' } } } }
  expect(await engine.countChatTokens(chatRequest)).toBe(6144)
  expect(request.mock.calls[1][0]).toBe('http://127.0.0.1:43123/v1/chat/completions/input_tokens')
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ ...chatRequest, stream: false })
  await engine.stop()
})

test.each([-1, 1.5, '6144', null, undefined])('rejects an invalid prompt token count (%s)', async input_tokens => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(Response.json({ input_tokens }))
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  await engine.start()
  await expect(engine.countChatTokens({ messages: [] })).rejects.toThrow('Invalid chat prompt token count')
  await engine.stop()
})

test('rejects unsuccessful completion responses with the HTTP status and server error', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response('{"error":"model unavailable"}', { status: 503 }))
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  await engine.start()
  await expect(engine.chat({ messages: [] })).rejects.toThrow('HTTP 503: {"error":"model unavailable"}')
  await engine.stop()
})

test('rejects an in-flight request promptly on engine exit and cancels its HTTP request', async () => {
  const process = new FakeProcess()
  const entered = deferred<void>()
  let signal: AbortSignal | undefined
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockImplementationOnce(async (_url, init) => {
      signal = init?.signal ?? undefined
      entered.resolve()
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal?.reason), { once: true })
      })
    })
  const engine = new LlamaServer(chatOptions, { createProcess: () => process, freePort: async () => 43123, fetch: request })
  await engine.start()
  const result = engine.chat({ messages: [] })
  const rejected = expect(result).rejects.toThrow('Engine exited (9)')
  await entered.promise
  process.running = false
  process.death.resolve(new Error('Engine exited (9)'))
  await rejected
  expect(signal?.aborted).toBe(true)
  expect(engine.isRunning()).toBe(false)
  await engine.stop()
})

test('caller cancellation of a Figure description reaches the in-flight HTTP request', async () => {
  const entered = deferred<void>()
  const release = deferred<Response>()
  let requestSignal: AbortSignal | undefined
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockImplementationOnce(async (_url, init) => {
      requestSignal = init?.signal ?? undefined
      entered.resolve()
      return Promise.race([release.promise, new Promise<Response>((_resolve, reject) => {
        requestSignal?.addEventListener('abort', () => reject(requestSignal!.reason), { once: true })
      })])
    })
  const engine = new LlamaServer(chatOptions, { createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request })
  await engine.start()
  try {
    const controller = new AbortController()
    const result = engine.chat({ messages: [] }, { signal: controller.signal })
    const outcome = result.catch(error => error as Error)
    await entered.promise
    controller.abort()
    expect(requestSignal?.aborted).toBe(true)
    expect(await outcome).toMatchObject({ name: 'AbortError' })
    const calls = request.mock.calls.length
    await expect(engine.chat({ messages: [] }, { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' })
    expect(request).toHaveBeenCalledTimes(calls)
  } finally {
    release.resolve(new Response(fixture('chat-completion')))
    await engine.stop()
  }
})

test('coalesces simultaneous starts and reuses a healthy process', async () => {
  const createProcess = vi.fn(() => new FakeProcess())
  const engine = new LlamaServer(chatOptions, {
    createProcess, freePort: async () => 43123, fetch: async () => new Response('{}'),
  })
  await Promise.all([engine.start(), engine.start()])
  expect(createProcess).toHaveBeenCalledTimes(1)
  await engine.start()
  expect(createProcess).toHaveBeenCalledTimes(1)
  await engine.stop()
})

test.each([
  ['query', ['task: search result | query: first', 'task: search result | query: second']],
  ['document', ['title: none | text: first', 'title: none | text: second']],
] as const)('embeds %s inputs on CPU with the measured prefixes and returns vectors in input order', async (kind, input) => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}'))
    .mockResolvedValueOnce(new Response(fixture('embeddings')))
  const engine = new LlamaServer({ ...chatOptions, mode: 'embedding' }, {
    createProcess: () => new FakeProcess(), freePort: async () => 43123, fetch: request,
  })
  await engine.start()
  expect(engine.device).toBe('cpu')
  expect(await engine.embed(['first', 'second'], kind)).toEqual([[0.125, -0.5, 0.25], [-0.25, 0.5, 0.75]])
  expect(request.mock.calls[1][0]).toBe('http://127.0.0.1:43123/v1/embeddings')
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ input, encoding_format: 'float' })
  await engine.stop()
})
