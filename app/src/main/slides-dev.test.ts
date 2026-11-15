import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { parseSlidesDevArgs, runDevSlides } from './slides-dev'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { LlamaServer } from './llama-server'
import { createArtifacts } from './artifacts'

test('Slides dev arguments require a Notebook and Sources and apply or override the defaults', () => {
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first,second'])).toEqual({
    list: false, notebookId: 'notebook', sourceIds: ['first', 'second'], slideCount: 12,
    focus: '', slideInstructions: '', themeId: 'paper',
  })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first, second', '--slides', '20',
    '--focus', 'Compare the methods', '--instructions', 'Use short bullets', '--theme', 'academic'])).toEqual({
    list: false, notebookId: 'notebook', sourceIds: ['first', 'second'], slideCount: 20,
    focus: 'Compare the methods', slideInstructions: 'Use short bullets', themeId: 'academic',
  })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first', '--grounding', 'on'])).toMatchObject({ grounding: true })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first', '--grounding', 'off'])).toMatchObject({ grounding: false })
  for (const args of [[], ['--notebook', 'notebook'], ['--notebook', 'notebook', '--sources', 'first,'],
    ['--notebook', 'notebook', '--sources', 'first', '--slides', '0'], ['--notebook', 'notebook', '--sources', 'first', '--grounding', 'sometimes'], ['--unknown']]) {
    expect(() => parseSlidesDevArgs(args)).toThrow('Usage: npm run slides:dev')
  }
})

test('--list prints Notebooks and their Source ids and titles without loading models', async () => {
  expect(parseSlidesDevArgs(['--list'])).toEqual({ list: true })
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-dev-'))
  const path = join(directory, 'test.db')
  const database = openDatabase(path)
  const notebook = createWorkspace(database).create('Golden Sources')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('golden', 'golden', 'study.pdf', 'study.pdf', 'pdf', 'Golden study', 'ready', 'now')")
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'golden')
  database.close()
  vi.stubEnv('CITADEX_DATABASE_PATH', path)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  try {
    await runDevSlides(['--list'])
    const output = log.mock.calls.map(args => args.join(' ')).join('\n')
    expect(output).toContain(`Notebook ${notebook.id} · Golden Sources`)
    expect(output).toContain('Source golden · Golden study')
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('the dev command runs the real stages with a fake LLM and prints timings and deck totals', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-dev-'))
  const path = join(directory, 'test.db')
  const database = openDatabase(path)
  const notebook = createWorkspace(database).create('Review')
  const facts = ['Training helped.', 'The rate was 15%.', 'The trial lasted 7 days.']
  database.run("INSERT INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('golden', 'golden', 'study.pdf', 'study.pdf', 'pdf', 'Golden study', 'ready', 'now')")
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'golden')
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('passage', 'golden', 'page', 2, ?)", facts.join(' '))
  database.close()
  vi.stubEnv('CITADEX_DATABASE_PATH', path)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(LlamaServer.prototype, 'start').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'isRunning').mockReturnValue(true)
  const stop = vi.spyOn(LlamaServer.prototype, 'stop').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'countChatTokens').mockResolvedValue(100)
  vi.spyOn(LlamaServer.prototype, 'chat').mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const name = request.response_format?.json_schema.name
    const points = facts.map((fact, index) => ({ kind: 'factual', text: fact, claimIds: [`c${index + 1}`] }))
    const json = name === 'claim_ledger' ? { claims: facts.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) }
      : name === 'slides_script' ? { title: { kind: 'connective', text: 'Overview', claimIds: [] },
          bullets: prompt.includes('Slide kind: title') ? [] : points.map(point => ({ ...point, subBullets: [] })), talkingPoints: points.slice(0, 2) }
        : name === 'heading_verdict' ? { unsupportedFacts: [], reason: 'A topic label.' }
          : { claims: prompt.includes('Unit kind: connective') ? [] : [{ claim: 'Supported.', status: 'stated' }], reason: 'Quoted.' }
    return { json, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
  })
  try {
    await runDevSlides(['--notebook', notebook.id, '--sources', 'golden', '--grounding', 'off'])
    const output = log.mock.calls.map(args => args.join(' ')).join('\n')
    for (const stage of ['ledger', 'script', 'grounding', 'save']) expect(output).toMatch(new RegExp(`${stage}: \\d+\\.\\d+s`))
    expect(output).toContain('Slides: 12')
    expect(output).toContain('2. Bullets · Overview · bullets: 3 · citation markers: 3')
    expect(output).toContain('Verification report: not checked')
    expect(stop).toHaveBeenCalled()
    const reopened = openDatabase(path)
    try {
      const artifacts = createArtifacts(reopened, { storageRoot: directory, workspace: createWorkspace(reopened) })
      expect(artifacts.listArtifacts(notebook.id)).toHaveLength(1)
      expect(artifacts.getSlides(artifacts.listArtifacts(notebook.id)[0].id).deck.slides).toHaveLength(12)
    } finally { reopened.close() }
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true, force: true })
  }
})
