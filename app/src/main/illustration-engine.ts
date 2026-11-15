import { createServer } from 'node:net'
import { existsSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import type { Engine } from './engine-scheduler'
import { EngineScheduler } from './engine-scheduler'
import { EngineProcess, type EngineProcessHandle } from './engine-process'

export const sdServerRelativePath = 'stable-diffusion.cpp/master-1056-9234ad8/sd-server.exe'

export interface IllustrationRequest { subject: string; styleSheet: string; palette: string; seed: number }
export interface IllustrationPaths { executablePath: string; diffusionModel: string; vae: string; llm: string; steps?: number; cfgScale?: number }
export type IllustrationModelChoice = Pick<IllustrationPaths, 'diffusionModel' | 'vae' | 'steps' | 'cfgScale'>
export interface IllustrationRuntime {
  createProcess(): EngineProcessHandle
  freePort(): Promise<number>
  fetch: typeof fetch
  timeoutMs: number
  pollIntervalMs: number
}

const ending = 'clean composition, plain background, no charts, no graphs, no axes, no trend arrows, no numbers, no letters, no words'
export function buildIllustrationPrompt(subject: string, styleSheet: string, palette: string): string {
  const exclusions = 'no charts, no graphs, no axes, no trend arrows, no numbers, no letters, no words'
  return [`subject concept: ${subject}; ${exclusions}`, `style: ${styleSheet}; ${exclusions}`, `colours: ${palette}`, ending]
    .map(value => value.trim()).filter(Boolean).join(', ')
}

export function buildSdServerArgs(paths: IllustrationPaths, port: number): string[] {
  return ['--diffusion-model', paths.diffusionModel, '--vae', paths.vae, '--llm', paths.llm, '--backend', 'te=cpu', '--cfg-scale', (paths.cfgScale ?? 1.0).toFixed(1), '--steps', String(paths.steps ?? 4), '--listen-ip', '127.0.0.1', '--listen-port', String(port)]
}

async function freeLoopbackPort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  const address = server.address()
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  if (!address || typeof address === 'string') throw new Error('Could not allocate a loopback port')
  return address.port
}

export class IllustrationEngine implements Engine {
  readonly id = 'illustration'
  readonly device = 'gpu' as const
  private process?: EngineProcessHandle
  private ready = false
  private starting?: Promise<void>
  private baseUrl = ''
  private readonly runtime: IllustrationRuntime

  private paths: IllustrationPaths

  constructor(paths: IllustrationPaths, runtime: Partial<IllustrationRuntime> = {}) {
    this.paths = { ...paths }
    this.runtime = { createProcess: () => new EngineProcess(), freePort: freeLoopbackPort, fetch, timeoutMs: 180_000, pollIntervalMs: 100, ...runtime }
  }

  async setModel(model: IllustrationModelChoice): Promise<void> {
    if (this.paths.diffusionModel === model.diffusionModel && this.paths.vae === model.vae && (this.paths.steps ?? 4) === (model.steps ?? 4) && (this.paths.cfgScale ?? 1.0) === (model.cfgScale ?? 1.0)) return
    const wasRunning = this.isRunning()
    await this.stop()
    this.paths = { ...this.paths, ...model }
    if (wasRunning) await this.start()
  }

  getModel(): IllustrationModelChoice {
    return { diffusionModel: this.paths.diffusionModel, vae: this.paths.vae, steps: this.paths.steps ?? 4, cfgScale: this.paths.cfgScale ?? 1.0 }
  }

  isAvailable(): boolean {
    return [this.paths.executablePath, this.paths.diffusionModel, this.paths.vae, this.paths.llm].every(existsSync)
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
    await this.process?.stop()
    const port = await this.runtime.freePort()
    const child = this.runtime.createProcess()
    this.process = child
    this.baseUrl = `http://127.0.0.1:${port}`
    try {
      await child.start(this.paths.executablePath, buildSdServerArgs(this.paths, port))
      const deadline = Date.now() + 300_000
      while (Date.now() < deadline) {
        const response = await Promise.race([
          this.runtime.fetch(`${this.baseUrl}/`, { signal: AbortSignal.timeout(1000) }).catch(() => undefined),
          child.exited.then(error => { throw error }),
        ])
        if (response?.ok) { this.ready = true; return }
        if (response && response.status !== 503) throw new Error(`sd-server readiness returned HTTP ${response.status}`)
        await delay(100)
      }
      throw new Error('sd-server did not become ready before the startup timeout')
    } catch (error) {
      await this.stop()
      throw error
    }
  }

  async generate(request: IllustrationRequest, signal?: AbortSignal): Promise<Buffer> {
    signal?.throwIfAborted()
    const controller = new AbortController()
    const abort = () => controller.abort(signal?.reason)
    signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(() => controller.abort(new Error('image generation timed out')), this.runtime.timeoutMs)
    try {
      const response = await this.runtime.fetch(`${this.baseUrl}/sdcpp/v1/img_gen`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: buildIllustrationPrompt(request.subject, request.styleSheet, request.palette), width: 1024, height: 1024, sample_steps: this.paths.steps ?? 4, cfg_scale: this.paths.cfgScale ?? 1.0, seed: request.seed }),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`image generation returned HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`)
      const job = await response.json() as { poll_url?: string }
      if (!job.poll_url) throw new Error('sd-server response omitted the image generation poll URL')
      const deadline = Date.now() + this.runtime.timeoutMs
      while (Date.now() < deadline) {
        controller.signal.throwIfAborted()
        const poll = await this.runtime.fetch(new URL(job.poll_url, this.baseUrl), { signal: controller.signal })
        if (!poll.ok) throw new Error(`image generation polling returned HTTP ${poll.status}: ${(await poll.text()).slice(0, 500)}`)
        const result = await poll.json() as { status?: string; error?: string; result?: { images?: Array<{ b64_json?: string }> } }
        if (result.status === 'failed') throw new Error(result.error || 'sd-server image generation failed')
        if (result.status === 'completed') {
          const image = result.result?.images?.[0]?.b64_json
          if (!image) throw new Error('sd-server completed without an image')
          return Buffer.from(image, 'base64')
        }
        await delay(Math.min(this.runtime.pollIntervalMs, Math.max(0, deadline - Date.now())), undefined, { signal: controller.signal })
      }
      throw new Error(`image generation timed out after ${this.runtime.timeoutMs}ms`)
    } catch (error) {
      if (controller.signal.aborted && !signal?.aborted) throw new Error(`image generation timed out after ${this.runtime.timeoutMs}ms`, { cause: error })
      throw error
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
  }

  async stop(): Promise<void> { this.ready = false; await this.process?.stop(); this.process = undefined }
}

export function drawIllustration(request: IllustrationRequest, scheduler: EngineScheduler, engine: IllustrationEngine, signal?: AbortSignal): Promise<Buffer> {
  return scheduler.run({ engine, label: 'Draw Illustration', signal, execute: runningEngine => runningEngine.generate(request, signal) })
}
