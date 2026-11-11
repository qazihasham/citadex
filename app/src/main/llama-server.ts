import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import type { Engine } from './engine-scheduler'
import { EngineProcess, type EngineProcessHandle } from './engine-process'
import type { Settings } from '../shared/citadex'
import { defaultLlamaPaths } from './setup'

export type LlamaMode = 'chat' | 'embedding'

export interface LlamaChatRequest {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string | Array<
    { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
  > }>
  max_tokens?: number
  temperature?: number
  response_format?: {
    type: 'json_schema'
    json_schema: { name: string; strict?: boolean; schema: Record<string, unknown> }
  }
}

export interface LlamaChatResponse {
  responseText: string
  finishReason?: string | null
  reasoningChars: number
  promptTokens: number | null
  promptTokensPerSecond: number | null
  predictedTokens: number | null
  generationTokensPerSecond: number | null
  /** Parsed JSON for schema requests. Callers validate their domain schema. */
  json?: unknown
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export interface LlamaPaths {
  executablePath: string
  chatModelPath: string
  mmprojPath: string
  embeddingModelPath: string
}

/** Settings keys are shared with the future Setup writer; no settings are mutated here. */
export function readLlamaPaths(settings: Pick<Settings, 'get'>): LlamaPaths {
  return {
    executablePath: settings.get('engines.llamaServerPath') || defaultLlamaPaths.executablePath,
    chatModelPath: settings.get('models.chatPath') || defaultLlamaPaths.chatModelPath,
    mmprojPath: settings.get('models.mmprojPath') || defaultLlamaPaths.mmprojPath,
    embeddingModelPath: settings.get('models.embeddingPath') || defaultLlamaPaths.embeddingModelPath,
  }
}

/** Adapted from the measured M0 llama-server invocation. */
export function buildLlamaServerArgs(options: { mode: LlamaMode; modelPath: string; mmprojPath?: string; port: number }): string[] {
  return [
    '-m', options.modelPath,
    ...(options.mode === 'chat'
      ? ['--mmproj', options.mmprojPath ?? defaultLlamaPaths.mmprojPath, '-ngl', '99', '-np', '1', '-c', '8192']
      : ['-ngl', '0', '-c', '4096', '-b', '4096', '-ub', '4096', '--embedding', '--pooling', 'mean']),
    '--host', '127.0.0.1', '--port', String(options.port), '--no-webui', '--reasoning', 'off',
  ]
}

interface LlamaServerOptions {
  id: string
  mode: LlamaMode
  executablePath: string
  modelPath: string
  mmprojPath?: string
  readinessTimeoutMs?: number
  pollIntervalMs?: number
}

interface LlamaRuntime {
  createProcess(): EngineProcessHandle
  freePort(): Promise<number>
  fetch: typeof fetch
}

async function freeLoopbackPort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  if (!address || typeof address === 'string') throw new Error('Could not allocate a loopback port')
  return address.port
}

export class LlamaServer implements Engine {
  readonly id: string
  readonly device: 'gpu' | 'cpu'
  private process?: EngineProcessHandle
  private ready = false
  private baseUrl = ''
  private startupAbort?: AbortController
  private starting?: Promise<void>
  private readonly runtime: LlamaRuntime

  constructor(private readonly options: LlamaServerOptions, runtime: Partial<LlamaRuntime> = {}) {
    this.id = options.id
    this.device = options.mode === 'chat' ? 'gpu' : 'cpu'
    this.runtime = { createProcess: () => new EngineProcess(), freePort: freeLoopbackPort, fetch, ...runtime }
  }

  isRunning(): boolean { return this.ready && (this.process?.isRunning() ?? false) }

  start(): Promise<void> {
    if (this.starting) return this.starting
    if (this.isRunning()) return Promise.resolve()
    this.starting = this.startProcess().finally(() => { this.starting = undefined })
    return this.starting
  }

  private async startProcess(): Promise<void> {
    this.ready = false
    const controller = new AbortController()
    this.startupAbort = controller
    try {
      await this.process?.stop()
      const port = await this.runtime.freePort()
      controller.signal.throwIfAborted()
      this.baseUrl = `http://127.0.0.1:${port}`
      const process = this.runtime.createProcess()
      this.process = process
      await process.start(this.options.executablePath, buildLlamaServerArgs({ ...this.options, port }))
      await Promise.race([
        this.waitForReady(controller.signal),
        process.exited.then((error) => { throw error }),
      ])
      this.ready = true
    } catch (error) {
      try {
        await this.stop()
      } catch (stopError) {
        throw new AggregateError([error, stopError], 'llama-server startup and cleanup failed', { cause: stopError })
      }
      throw error
    } finally {
      controller.abort()
      if (this.startupAbort === controller) this.startupAbort = undefined
    }
  }

  private async waitForReady(signal: AbortSignal): Promise<void> {
    const timeoutMs = this.options.readinessTimeoutMs ?? 300_000
    const deadline = Date.now() + timeoutMs
    for (;;) {
      signal.throwIfAborted()
      const remaining = deadline - Date.now()
      if (remaining <= 0) throw new Error(`llama-server did not become ready within ${timeoutMs} ms`)
      let response: Response | undefined
      try {
        response = await this.runtime.fetch(`${this.baseUrl}/health`, { signal: AbortSignal.any([signal, AbortSignal.timeout(Math.min(1000, remaining))]) })
      } catch {
        signal.throwIfAborted()
        // Connection refusal is expected before the server starts listening.
      }
      if (response) {
        await response.body?.cancel()
        if (response.status === 200) return
        if (response.status !== 503) throw new Error(`llama-server health returned HTTP ${response.status}`)
      }
      await delay(Math.min(this.options.pollIntervalMs ?? 250, Math.max(1, deadline - Date.now())), undefined, { signal })
    }
  }

  async countChatTokens(request: LlamaChatRequest): Promise<number> {
    const parsed = record(await this.post('/v1/chat/completions/input_tokens', { ...request, stream: false }))
    const count = finiteNumber(parsed.input_tokens)
    if (count === null || !Number.isInteger(count) || count < 0) throw new Error('Invalid chat prompt token count')
    return count
  }

  async chat(request: LlamaChatRequest, options: { signal?: AbortSignal } = {}): Promise<LlamaChatResponse> {
    const parsed = record(await this.post('/v1/chat/completions', { ...request, stream: false }, options.signal))
    if (!Array.isArray(parsed.choices)) throw new Error('llama chat response has no choices array')
    const message = record(record(parsed.choices[0]).message)
    if (typeof message.content !== 'string') throw new Error('llama chat response has no text content')
    const timings = record(parsed.timings)
    let json: unknown
    if (request.response_format) {
      try { json = JSON.parse(message.content) as unknown } catch { /* Let callers fail closed on malformed schema output. */ }
    }
    return {
      responseText: message.content,
      finishReason: typeof record(parsed.choices[0]).finish_reason === 'string' ? record(parsed.choices[0]).finish_reason as string : null,
      reasoningChars: typeof message.reasoning_content === 'string' ? message.reasoning_content.length : 0,
      promptTokens: finiteNumber(timings.prompt_n),
      promptTokensPerSecond: finiteNumber(timings.prompt_per_second),
      predictedTokens: finiteNumber(timings.predicted_n),
      generationTokensPerSecond: finiteNumber(timings.predicted_per_second),
      ...(json === undefined ? {} : { json }),
    }
  }

  async embed(texts: string[], kind: 'query' | 'document'): Promise<number[][]> {
    const prefix = kind === 'query' ? 'task: search result | query: ' : 'title: none | text: '
    const parsed = record(await this.post('/v1/embeddings', {
      input: texts.map((text) => prefix + text), encoding_format: 'float',
    }))
    if (!Array.isArray(parsed.data)) throw new Error('Embedding response has no data array')
    const ordered = parsed.data.map(record).sort((a, b) => Number(a.index) - Number(b.index))
    const dimensions = Array.isArray(ordered[0]?.embedding) ? ordered[0].embedding.length : 0
    if (ordered.length !== texts.length || ordered.some((item, index) =>
      item.index !== index || !Array.isArray(item.embedding) || item.embedding.length === 0 ||
      item.embedding.length !== dimensions || item.embedding.some((value) => finiteNumber(value) === null),
    )) throw new Error('Invalid embedding response: expected one finite vector per input, with ordered indices and equal dimensions')
    return ordered.map((item) => item.embedding as number[])
  }

  private async post(path: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
    signal?.throwIfAborted()
    const process = this.process
    if (!process || !this.isRunning()) throw new Error('llama-server is not ready')
    const controller = new AbortController()
    try {
      return await Promise.race([
        (async () => {
          const response = await this.runtime.fetch(`${this.baseUrl}${path}`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(300_000), ...(signal ? [signal] : [])]),
          })
          if (!response.ok) throw new Error(`llama-server request failed with HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`)
          return response.json()
        })(),
        process.exited.then((error) => { throw error }),
      ])
    } finally {
      controller.abort()
    }
  }

  async stop(): Promise<void> {
    this.startupAbort?.abort()
    this.ready = false
    await this.process?.stop()
    this.process = undefined
  }
}
