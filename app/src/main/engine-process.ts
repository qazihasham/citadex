import { execFile, spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { delimiter, dirname } from 'node:path'
import { deferred } from './engine-deferred'

export interface EngineProcessHandle {
  start(command: string, args: string[]): Promise<void>
  isRunning(): boolean
  /** Resolves on exit or spawn failure, including bounded stderr for diagnosis. */
  readonly exited: Promise<Error>
  stop(): Promise<void>
}

interface ProcessOptions {
  spawnProcess?: (command: string, args: string[], options: SpawnOptions) => ChildProcess
  platform?: NodeJS.Platform
  killTree?: (pid: number) => Promise<void>
  stopTimeoutMs?: number
}

export function killWindowsTree(pid: number): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('taskkill', ['/T', '/F', '/PID', String(pid)], { timeout: 30_000, windowsHide: true }, (error) => {
      // These codes can mean the process exited between the check and taskkill.
      // stop() still requires a confirmed close event before returning success.
      if (error && error.code !== 1 && error.code !== 128) reject(error)
      else resolve()
    })
  })
}

export function createEngineEnvironment(command: string): NodeJS.ProcessEnv {
  const directory = dirname(command).replaceAll('\\', '/')
  const env = { ...process.env }
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH'
  env[pathKey] = [`${directory}/cudart-runtime`, directory, env[pathKey]].filter(Boolean).join(delimiter)
  return env
}

/** Adapted from M0's process lifecycle; each instance represents one launch. */
export class EngineProcess implements EngineProcessHandle {
  private child?: ChildProcess
  private running = false
  private closed = false
  private stderr = ''
  private exit = deferred<Error>()
  private close = deferred<void>()
  readonly exited = this.exit.promise

  constructor(private readonly options: ProcessOptions = {}) {}

  isRunning(): boolean { return this.running }

  async start(command: string, args: string[]): Promise<void> {
    if (this.child) throw new Error('EngineProcess already started')
    const directory = dirname(command).replaceAll('\\', '/')
    const child = (this.options.spawnProcess ?? spawn)(command, args, {
      cwd: directory, env: createEngineEnvironment(command), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    })
    this.child = child
    child.stdout?.resume()
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => { this.stderr = (this.stderr + chunk).slice(-16_384) })
    child.on('close', (code, signal) => {
      this.running = false
      this.closed = true
      this.close.resolve()
      this.exit.resolve(new Error(`Engine exited (${signal ?? code}): ${this.stderr.trim()}`))
    })
    await new Promise<void>((resolve, reject) => {
      child.once('spawn', () => { this.running = true; resolve() })
      child.on('error', (error) => {
        this.running = false
        // A failed spawn owns no process; a runtime error still needs cleanup.
        if (!child.pid) { this.closed = true; this.close.resolve() }
        this.exit.resolve(error)
        reject(error)
      })
    })
  }

  async stop(): Promise<void> {
    if (!this.child || this.closed) return
    const pid = this.child.pid
    if (!pid) throw new Error('Engine process has no PID')
    try {
      if ((this.options.platform ?? process.platform) === 'win32') {
        await (this.options.killTree ?? killWindowsTree)(pid)
      } else if (!this.child.kill('SIGKILL')) {
        throw new Error(`Could not kill engine process ${pid}`)
      }
    } catch (error) {
      if (!this.closed) throw error
    }
    if (this.closed) return
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Engine process ${pid} did not exit after stop`)), this.options.stopTimeoutMs ?? 10_000)
      void this.close.promise.then(() => { clearTimeout(timer); resolve() })
    })
  }
}
