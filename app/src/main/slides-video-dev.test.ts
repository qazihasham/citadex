import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { LlamaServer, type LlamaChatRequest, type LlamaChatResponse } from './llama-server'
import { runDevVideo } from './video-dev'
import type { SlidesVideoSettings, VideoScript } from '../shared/video'

// The real reader needs a PDF and the canvas; the dev command is tested with a two-page deck of its own.
vi.mock('./source-deck', () => ({
  readSourceDeck: async (options: { id: string; title: string; workDir: string }) => {
    const { mkdirSync, writeFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    mkdirSync(options.workDir, { recursive: true })
    const page = (number: number, text: string) => {
      const image = join(options.workDir, `page-${String(number).padStart(3, '0')}.png`)
      writeFileSync(image, 'PNG')
      const spans = text ? [{ id: `page-${number}-span-1`, text, box: { x: 10, y: 10, width: 100, height: 20 } }] : []
      return { image, width: 1920, height: 1080, text, spans, imageOnly: !spans.length }
    }
    return { kind: 'source', id: options.id, title: options.title, pages: [page(1, 'Gradient descent optimizes network weights'), page(2, '')] }
  },
}))

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); vi.restoreAllMocks(); vi.unstubAllEnvs() })
const reply = (json: unknown): LlamaChatResponse => ({ json, responseText: '', reasoningChars: 0,
  promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null })

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-video-dev-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'test.db'))
  const notebook = createWorkspace(database).create('Research')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('deck', 'deck', 'lecture.pdf', ?, 'pdf', 'Lecture', 'ready', 'now')", join(directory, 'lecture.pdf'))
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('notes', 'notes', 'notes.txt', 'notes.txt', 'note', 'Notes', 'ready', 'now')")
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('p-deck', 'deck', 'page', 1, 'Gradient descent optimizes network weights.')")
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('p-notes', 'notes', 'page', 1, 'Unrelated reading list.')")
  database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, 'deck'), (?, 'notes')", notebook.id, notebook.id)
  database.run("INSERT INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  database.close()
  vi.stubEnv('CITADEX_DATABASE_PATH', join(directory, 'test.db'))
  vi.spyOn(LlamaServer.prototype, 'start').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'stop').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'isRunning').mockReturnValue(true)
  vi.spyOn(LlamaServer.prototype, 'countChatTokens').mockResolvedValue(100)
  vi.spyOn(LlamaServer.prototype, 'chat').mockImplementation(async (request: LlamaChatRequest) => {
    const prompt = String(request.messages[0].content)
    const name = request.response_format?.json_schema.name
    if (name === 'claim_ledger') return reply({ claims: [...prompt.matchAll(/\[p(\d+)\] ([^\n]*)/g)].map(([, id, text]) => ({ passageId: `p${id}`, claim: text, quote: text })) })
    const offered = JSON.parse(prompt.split('\n\nClaims:\n')[1]) as { id: string; claim: string }[]
    return reply({ sentences: offered.map(claim => ({ kind: 'factual', text: `The deck says that ${claim.claim.charAt(0).toLowerCase()}${claim.claim.slice(1)}`, claimIds: [claim.id] })) })
  })
  return { directory, notebook }
}

test('video:dev --deck runs the Slides to video Job and prints the script summary lines', async () => {
  const { directory, notebook } = setup()
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const path = await runDevVideo(['--notebook', notebook.id, '--deck', 'deck', '--sources', 'notes', '--minutes', '1', '--format', '9:16', '--teaching-style', 'Simple',
    '--grounding', 'off', '--citations', 'on', '--audio', 'off'])

  expect(path).toContain(join(directory, 'Jobs'))
  const script = JSON.parse(readFileSync(path!, 'utf8')) as VideoScript
  const settings = script.settings as SlidesVideoSettings
  expect(settings).toMatchObject({ deckSourceId: 'deck', sourceIds: ['notes'], lengthMinutes: 1, format: '9:16', teachingStyle: 'Simple', showCitations: true })
  expect(script.deck.slides.map(slide => slide.layout)).toEqual(['SourcePage', 'SourcePage', 'Sources'])
  const output = log.mock.calls.flat().join('\n')
  expect(output).toContain('deck: Reading the slides')
  expect(output).toMatch(/1\. SourcePage · Gradient descent optimizes network weights · narration words: \d+/)
  expect(output).toContain('Cues:')
  expect(output).toContain('Total estimated minutes:')
  expect(output).toContain('Verification report: Not checked')
  expect(output).toContain(`Video script: ${path}`)
})

test('video:dev --deck stops early for a deck that is not a ready PDF or PPTX Source of the Notebook', async () => {
  const { notebook } = setup()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await expect(runDevVideo(['--notebook', notebook.id, '--deck', 'notes', '--audio', 'off'])).rejects.toThrow('not a ready PDF or PPTX deck')
  await expect(runDevVideo(['--notebook', notebook.id, '--deck', 'elsewhere', '--audio', 'off'])).rejects.toThrow('is not in this Notebook')
  await expect(runDevVideo(['--notebook', notebook.id, '--deck', 'deck', '--sources', 'elsewhere', '--audio', 'off'])).rejects.toThrow('is not in this Notebook')
})
