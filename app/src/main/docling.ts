import { basename, extname } from 'node:path'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import type { LibraryParser } from './library'

export type PassageLocationType = 'page' | 'slide' | 'sheet' | 'document'
export interface ParsedPassage { locationType: PassageLocationType; locationNumber: number; text: string }
export interface DoclingResult { parserTitle: string | null; propertyTitle: string | null; passages: ParsedPassage[] }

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

export function createDoclingParser(projectDirectory: string, artifactsPath: string): LibraryParser {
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
        const child = spawn(spec.command, spec.args, { env: { ...process.env, ...spec.env }, windowsHide: true, stdio: 'ignore' })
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
            onResult(id, parseDoclingResult(readFileSync(outputPath, 'utf8')))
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
        rmSync(directory, { recursive: true, force: true })
      }
    },
  }
}
