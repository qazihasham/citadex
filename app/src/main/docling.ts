import { basename, extname } from 'node:path'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { StringDecoder } from 'node:string_decoder'
import type { LibraryParser } from './library'
import { killWindowsTree } from './engine-process'
import { deferred } from './engine-deferred'

export type PassageLocationType = 'page' | 'slide' | 'sheet' | 'document'
export interface ParsedPassage { locationType: PassageLocationType; locationNumber: number; text: string }
export interface DoclingResult { parserTitle: string | null; propertyTitle: string | null; passages: ParsedPassage[] }

export interface EnrichmentResult {
  equations: { page: number; latex: string; text: string }[]
  tableRows: { page: number; table: number; row: number; header: string[]; cells: string[]; text: string }[]
  codeListings?: { page: number; text: string; language: string; lineNumbers: (number | null)[] }[]
  figures: { page: number; bbox: [number, number, number, number]; caption: string; image: string }[]
}
export interface EnrichmentProgress { step: 'equations' | 'tables' | 'code' | 'figures' | 'done'; done?: number; total?: number }
interface EnrichOptions {
  onProgress?: (progress: EnrichmentProgress) => void
  signal?: AbortSignal
  projectDirectory?: string
  artifactsPath?: string
  spawnProcess?: (command: string, args: string[], options: SpawnOptions) => ChildProcess
  killTree?: (pid: number) => Promise<void>
}

export function enrichPdf(pdfPath: string, outDir: string, options: EnrichOptions = {}): Promise<EnrichmentResult> {
  const spec = buildDoclingCommand(options.projectDirectory ?? join(import.meta.dirname, '../../../spikes/parse'), pdfPath, outDir, options.artifactsPath ?? 'C:/Citadex/docling-models')
  spec.args.splice(4, 0, 'enrich')
  return new Promise((resolve, reject) => {
    const abortError = () => Object.assign(new Error('Docling enrichment aborted'), { name: 'AbortError' })
    if (options.signal?.aborted) { reject(abortError()); return }
    const child = (options.spawnProcess ?? spawn)(spec.command, spec.args, {
      env: { ...process.env, ...spec.env }, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
    })
    const decoder = new StringDecoder('utf8')
    let buffer = ''
    let settled = false
    let terminating = false
    let closed = false
    const exit = deferred<void>()
    const finish = (error?: unknown, result?: EnrichmentResult) => {
      if (settled) return
      settled = true
      options.signal?.removeEventListener('abort', abort)
      child.stdout?.off('data', onData)
      if (error) reject(error)
      else resolve(result!)
    }
    const terminate = (error: unknown) => {
      if (settled || terminating) return
      terminating = true
      child.stdout?.off('data', onData)
      void (async () => {
        try {
          if (child.pid && process.platform === 'win32') await (options.killTree ?? killWindowsTree)(child.pid)
          else if (!child.kill('SIGKILL')) throw new Error('Could not kill Docling enrichment')
          if (!closed) await new Promise<void>((done, fail) => {
            const timer = setTimeout(() => fail(new Error('Docling enrichment did not exit after stop')), 10_000)
            void exit.promise.then(() => { clearTimeout(timer); done() })
          })
          finish(error)
        } catch (stopError) { finish(new AggregateError([error, stopError], 'Could not stop Docling enrichment')) }
      })()
    }
    const abort = () => terminate(abortError())
    const progress = (line: string) => {
      if (!line.trim()) return
      let parsed: unknown
      try { parsed = JSON.parse(line) } catch { return }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed) || !('step' in parsed)) return
      const event = parsed as EnrichmentProgress
      options.onProgress?.(event)
    }
    const onData = (chunk: Buffer) => {
      try {
        buffer += decoder.write(chunk)
        let newline: number
        while (!settled && !terminating && (newline = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newline)
          buffer = buffer.slice(newline + 1)
          progress(line)
        }
      } catch (error) { terminate(error) }
    }
    child.stdout?.on('data', onData)
    child.once('error', error => finish(error))
    child.once('close', code => {
      closed = true
      exit.resolve()
      if (settled || terminating) return
      try {
        progress(buffer + decoder.end())
        if (code !== 0) throw new Error(`Docling enrichment exited with code ${String(code)}`)
        finish(undefined, JSON.parse(readFileSync(join(outDir, 'enrichment.json'), 'utf8')) as EnrichmentResult)
      } catch (error) { finish(error) }
    })
    options.signal?.addEventListener('abort', abort, { once: true })
    if (options.signal?.aborted) abort()
  })
}

interface DoclingBlock { type?: unknown; text?: unknown; location?: { type?: unknown; number?: unknown } }
interface DoclingDocument { source?: unknown; title?: unknown; metadata?: { title?: unknown }; blocks?: unknown }

export function parseDoclingResult(json: string): DoclingResult {
  const data = JSON.parse(json) as DoclingDocument
  if (!Array.isArray(data.blocks)) throw new Error('Docling output has no blocks')
  const blocks = data.blocks as DoclingBlock[]
  const titleBlock = blocks.find(block => (block.type === 'title' || block.type === 'section_header') && typeof block.text === 'string' && block.text.trim() && block.location?.number === 1)
  const locatedBlocks = blocks.flatMap(block => {
    if (typeof block.text !== 'string' || !block.text.trim()) return []
    const locationType = block.location?.type
    const locationNumber = block.location?.number
    if (!['page', 'slide', 'sheet', 'document'].includes(String(locationType)) || typeof locationNumber !== 'number') return []
    return [{ locationType: locationType as PassageLocationType, locationNumber, text: block.text }]
  })
  const locations: ParsedPassage[] = []
  for (const block of locatedBlocks) {
    const previous = locations.at(-1)
    if (previous?.locationType === block.locationType && previous.locationNumber === block.locationNumber) previous.text += ` ${block.text}`
    else locations.push({ ...block })
  }
  const passages: ParsedPassage[] = []
  for (const location of locations) {
    const words = location.text.trim().split(/\s+/).filter(Boolean)
    if (!words.length) continue
    const count = Math.ceil(words.length / 250)
    const size = Math.ceil(words.length / count)
    for (let start = 0; start < words.length; start += size) {
      passages.push({ ...location, text: words.slice(start, start + size).join(' ') })
    }
  }
  return {
    parserTitle: typeof titleBlock?.text === 'string' ? titleBlock.text.trim() : null,
    propertyTitle: typeof data.metadata?.title === 'string' ? data.metadata.title.trim() : typeof data.title === 'string' ? data.title.trim() : null,
    passages,
  }
}

export function buildDoclingCommand(projectDirectory: string, inputDirectory: string, outputDirectory: string, artifactsPath: string): { command: string; args: string[]; env: Record<string, string> } {
  return {
    command: 'uv',
    args: ['run', '--project', projectDirectory, 'parse', inputDirectory, outputDirectory, '--artifacts-path', artifactsPath],
    env: { HF_HUB_OFFLINE: '1', DOCLING_ARTIFACTS_PATH: artifactsPath },
  }
}

export function outputFilename(originalFilename: string): string { return `${basename(originalFilename)}.json` }

export function createDoclingParser(projectDirectory: string, artifactsPath: string, options: {
  spawnProcess?: (command: string, args: string[], options: SpawnOptions) => ChildProcess
  removeDirectory?: typeof rmSync
} = {}): LibraryParser {
  return {
    async readBatch(items, onResult) {
      if (!items.length) return
      const directory = mkdtempSync(join(tmpdir(), 'citadex-docling-'))
      const inputDirectory = join(directory, 'in')
      const outputDirectory = join(directory, 'out')
      const staged = new Map<string, string>()
      try {
        mkdirSync(inputDirectory)
        mkdirSync(outputDirectory)
        // The parser scans one directory, so source ids make same-named selections safe.
        for (const item of items) {
          const filename = `${item.id}${extname(item.filename)}`
          copyFileSync(item.path, join(inputDirectory, filename))
          staged.set(item.id, outputFilename(filename))
        }
        const spec = buildDoclingCommand(projectDirectory, inputDirectory, outputDirectory, artifactsPath)
        const child = (options.spawnProcess ?? spawn)(spec.command, spec.args, { env: { ...process.env, ...spec.env }, windowsHide: true, stdio: 'ignore' })
        let running = true
        let spawnError: Error | null = null
        let exitCode: number | null = null
        child.once('error', error => { spawnError = error; running = false })
        child.once('close', code => { exitCode = code; running = false })
        const emitted = new Set<string>()
        while (running) {
          for (const [id, filename] of staged) {
            const outputPath = join(outputDirectory, filename)
            if (emitted.has(id) || !existsSync(outputPath)) continue
            let result: DoclingResult
            try {
              result = parseDoclingResult(readFileSync(outputPath, 'utf8'))
            } catch {
              continue
            }
            onResult(id, result)
            emitted.add(id)
          }
          if (running) await new Promise(resolve => setTimeout(resolve, 100))
        }
        if (spawnError) throw spawnError
        for (const [id, filename] of staged) {
          if (emitted.has(id)) continue
          const outputPath = join(outputDirectory, filename)
          if (existsSync(outputPath)) {
            onResult(id, parseDoclingResult(readFileSync(outputPath, 'utf8')))
            emitted.add(id)
          }
        }
        if (exitCode !== 0) throw new Error(`Docling exited with code ${String(exitCode)}`)
      } finally {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            (options.removeDirectory ?? rmSync)(directory, { recursive: true, force: true })
            break
          } catch {
            if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 50))
          }
        }
      }
    },
  }
}
