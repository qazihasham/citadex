import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { buildDoclingCommand, parseDoclingResult } from './docling'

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
