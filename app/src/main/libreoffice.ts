import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { createEngineEnvironment, killWindowsTree } from './engine-process'
import { deferred } from './engine-deferred'

const defaultRuntimeRoot = 'C:/Citadex/runtimes/libreoffice/26.8.3'

/** MSI admin installs can add intermediate directories above program/soffice.exe. */
export function resolveLibreOfficeExecutable(runtimeRoot = defaultRuntimeRoot): string {
  const search = (directory: string): string | undefined => {
    const entries = readdirSync(directory, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.isFile() && entry.name.toLowerCase() === 'soffice.exe') return join(directory, entry.name).replaceAll('\\', '/')
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const found = search(join(directory, entry.name))
      if (found) return found
    }
    return undefined
  }
  const executable = search(runtimeRoot)
  if (!executable) throw new Error(`LibreOffice runtime has no soffice.exe under ${runtimeRoot}`)
  return executable
}

interface LibreOfficeOptions {
  runtimeRoot?: string
  spawnProcess?: (command: string, args: string[], options: SpawnOptions) => ChildProcess
  timeoutMs?: number
  killTree?: (pid: number) => Promise<void>
  platform?: NodeJS.Platform
  stopTimeoutMs?: number
  signal?: AbortSignal
}

/** Reuses a non-empty PDF at least as new as the PPTX in the caller's Job work folder. */
export async function convertPptxToPdf(pptxPath: string, workDir: string, options: LibreOfficeOptions = {}): Promise<string> {
  if (options.signal?.aborted) throw Object.assign(new Error('LibreOffice conversion aborted'), { name: 'AbortError' })
  if (extname(pptxPath).toLowerCase() !== '.pptx') throw new Error('LibreOffice conversion requires a PPTX deck')
  const outputDirectory = resolve(workDir).replaceAll('\\', '/')
  const inputPath = resolve(pptxPath).replaceAll('\\', '/')
  const pdfPath = join(outputDirectory, `${basename(inputPath, extname(inputPath))}.pdf`).replaceAll('\\', '/')
  const cachedPdf = statSync(pdfPath, { throwIfNoEntry: false })
  if (cachedPdf?.isFile() && cachedPdf.size > 0) {
    const pptx = statSync(inputPath, { throwIfNoEntry: false })
    if (pptx?.isFile() && cachedPdf.mtimeMs >= pptx.mtimeMs) return pdfPath
  }
  const executable = resolveLibreOfficeExecutable(options.runtimeRoot)
  mkdirSync(outputDirectory, { recursive: true })
  rmSync(pdfPath, { force: true })
  const profile = mkdtempSync(join(outputDirectory, 'libreoffice-profile-'))
  let profileInUse = false
  try {
    await new Promise<void>((done, fail) => {
      const child = (options.spawnProcess ?? spawn)(executable, [
        '--headless', '--norestore', '--nolockcheck', `-env:UserInstallation=${pathToFileURL(profile).href}`,
        '--convert-to', 'pdf', '--outdir', outputDirectory, inputPath,
      ], { cwd: dirname(executable), env: createEngineEnvironment(executable), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      profileInUse = Boolean(child.pid)
      let closed = false
      let settled = false
      let terminating = false
      let stderr = ''
      const exit = deferred<void>()
      const finish = (error?: unknown) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        options.signal?.removeEventListener('abort', abort)
        if (error) fail(error)
        else done()
      }
      const terminate = (reason: Error) => {
        if (settled || terminating) return
        terminating = true
        clearTimeout(timer)
        void (async () => {
          try {
            if (child.pid && (options.platform ?? process.platform) === 'win32') {
              await (options.killTree ?? killWindowsTree)(child.pid)
            } else if (!child.kill('SIGKILL')) throw new Error('Could not kill LibreOffice')
            if (!closed) await new Promise<void>((resolveExit, rejectExit) => {
              const stopTimer = setTimeout(() => rejectExit(new Error('LibreOffice did not exit after stop')), options.stopTimeoutMs ?? 10_000)
              void exit.promise.then(() => { clearTimeout(stopTimer); resolveExit() })
            })
            finish(reason)
          } catch (stopError) {
            finish(new AggregateError([reason, stopError], 'Could not stop LibreOffice conversion'))
          }
        })()
      }
      const abort = () => terminate(Object.assign(new Error('LibreOffice conversion aborted'), { name: 'AbortError' }))
      child.stdout?.resume()
      child.stderr?.setEncoding('utf8')
      child.stderr?.on('data', (chunk: string) => { stderr = (stderr + chunk).slice(-16_384) })
      child.once('error', error => {
        if (child.pid && !closed) terminate(error)
        else finish(error)
      })
      child.once('close', (code, signal) => {
        closed = true
        profileInUse = false
        exit.resolve()
        if (settled || terminating) return
        if (code !== 0) { finish(new Error(`LibreOffice exited (${signal ?? code}): ${stderr.trim()}`)); return }
        try {
          const pdf = statSync(pdfPath, { throwIfNoEntry: false })
          if (!pdf?.isFile() || pdf.size === 0) throw new Error(`LibreOffice produced no PDF at ${pdfPath}`)
          finish()
        } catch (error) { finish(error) }
      })
      const timeoutMs = options.timeoutMs ?? 120_000
      const timer = setTimeout(() => terminate(new Error(`LibreOffice conversion timed out after ${timeoutMs} ms`)), timeoutMs)
      options.signal?.addEventListener('abort', abort, { once: true })
      if (options.signal?.aborted) abort()
    })
    return pdfPath
  } finally {
    if (!profileInUse) rmSync(profile, { recursive: true, force: true })
  }
}
