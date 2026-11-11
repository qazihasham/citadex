import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { buildDoclingCommand, createDoclingParser, parseDoclingResult } from './docling'

const fixtures = join(import.meta.dirname, 'fixtures')

test.each([
  ['pdf', 'page', 1],
  ['docx', 'document', 1],
  ['pptx', 'slide', 1],
  ['xlsx', 'sheet', 1],
] as const)('maps recorded %s output to passages with its original location', (extension, type, number) => {
  const result = parseDoclingResult(readFileSync(join(fixtures, `sample.${extension}.json`), 'utf8'))
  expect(result.passages.length).toBeGreaterThan(0)
  expect(result.passages[0]).toMatchObject({ locationType: type, locationNumber: number })
  expect(result.passages[0].text).toBeTruthy()
})

test('builds the offline uv parse command with configured artifacts path', () => {
  expect(buildDoclingCommand('C:/parse', 'C:/in', 'C:/out', 'C:/Citadex/docling-models')).toEqual({
    command: 'uv',
    args: ['run', '--project', 'C:/parse', 'parse', 'C:/in', 'C:/out', '--artifacts-path', 'C:/Citadex/docling-models'],
    env: { HF_HUB_OFFLINE: '1', DOCLING_ARTIFACTS_PATH: 'C:/Citadex/docling-models' },
  })
})

test('uses a first-page title block and retains parser properties as the next title fallback', () => {
  const result = parseDoclingResult(JSON.stringify({
    metadata: { title: 'File properties title' },
    blocks: [
      { type: 'section_header', text: 'Later heading', location: { type: 'page', number: 2 } },
      { type: 'text', text: 'Body', location: { type: 'page', number: 1 } },
    ],
  }))
  expect(result.parserTitle).toBeNull()
  expect(result.propertyTitle).toBe('File properties title')
})

test('a locked temporary folder does not reject a successful Docling batch', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-docling-test-'))
  try {
    const input = join(root, 'source.pdf')
    writeFileSync(input, 'pdf')
    const removeDirectory = vi.fn(() => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }) })
    const spawnProcess = (_command: string, args: string[]) => {
      const child = new EventEmitter()
      writeFileSync(join(args[5], 'source.pdf.json'), JSON.stringify({ blocks: [{ type: 'text', text: 'Parsed text', location: { type: 'page', number: 1 } }] }))
      queueMicrotask(() => child.emit('close', 0))
      return child as never
    }
    const parser = createDoclingParser('C:/parse', 'C:/artifacts', { removeDirectory, spawnProcess })

    await expect(parser.readBatch([{ id: 'source', path: input, filename: 'source.pdf' }], () => {})).resolves.toBeUndefined()

    expect(removeDirectory).toHaveBeenCalledTimes(3)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('retries an output file while the Docling child is still writing it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-docling-test-'))
  try {
    const input = join(root, 'source.pdf')
    writeFileSync(input, 'pdf')
    const fullOutput = JSON.stringify({ blocks: [{ type: 'text', text: 'Complete parsed text', location: { type: 'page', number: 1 } }] })
    const spawnProcess = (_command: string, args: string[]) => {
      const child = new EventEmitter()
      const outputPath = join(args[5], 'source.pdf.json')
      writeFileSync(outputPath, '{"blocks":[')
      setTimeout(() => {
        writeFileSync(outputPath, fullOutput)
        child.emit('close', 0)
      }, 120)
      return child as never
    }
    const parser = createDoclingParser('C:/parse', 'C:/artifacts', { spawnProcess })
    const results: unknown[] = []

    await parser.readBatch([{ id: 'source', path: input, filename: 'source.pdf' }], (_id, result) => results.push(result))

    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ passages: [{ text: 'Complete parsed text' }] })
  } finally { rmSync(root, { recursive: true, force: true }) }
})
