import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { createSlidesIllustrationEngine, parseSlidesDevArgs, runDevSlides } from './slides-dev'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { LlamaServer } from './llama-server'
import { createArtifacts } from './artifacts'
import { createSettings } from './settings'

test('Slides dev arguments require a Notebook and Sources and apply or override the defaults', () => {
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first,second'])).toEqual({
    list: false, notebookId: 'notebook', sourceIds: ['first', 'second'], slideCount: 12,
    focus: '', slideInstructions: '', themeId: 'paper', illustrations: true,
  })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first, second', '--slides', '20',
    '--focus', 'Compare the methods', '--instructions', 'Use short bullets', '--theme', 'academic'])).toEqual({
    list: false, notebookId: 'notebook', sourceIds: ['first', 'second'], slideCount: 20,
    focus: 'Compare the methods', slideInstructions: 'Use short bullets', themeId: 'academic', illustrations: true,
  })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first', '--illustrations', 'on'])).toMatchObject({ illustrations: true })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first', '--illustrations', 'off'])).toMatchObject({ illustrations: false })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first', '--grounding', 'on'])).toMatchObject({ grounding: true })
  expect(parseSlidesDevArgs(['--notebook', 'notebook', '--sources', 'first', '--grounding', 'off'])).toMatchObject({ grounding: false })
  for (const args of [[], ['--notebook', 'notebook'], ['--notebook', 'notebook', '--sources', 'first,'],
    ['--notebook', 'notebook', '--sources', 'first', '--slides', '0'], ['--notebook', 'notebook', '--sources', 'first', '--grounding', 'sometimes'],
    ['--notebook', 'notebook', '--sources', 'first', '--illustrations', 'sometimes'], ['--unknown']]) {
    expect(() => parseSlidesDevArgs(args)).toThrow('Usage: npm run slides:dev')
  }
})

test.each([
  ['flux2-klein', 'image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf', 'image/flux2-vae/diffusion_pytorch_model.safetensors', 4],
  ['z-image-turbo', 'image/z-image-turbo/z_image_turbo-Q8_0.gguf', 'image/vae/split_files/vae/ae.safetensors', 8],
] as const)('builds the Illustration engine with the selected %s model', (model, diffusionPath, vaePath, steps) => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-dev-'))
  const database = openDatabase(join(directory, 'test.db'))
  database.run("INSERT INTO settings (key, value) VALUES ('app.dataRoot', ?)", directory)
  database.run("INSERT INTO settings (key, value) VALUES ('models.folder', ?)", join(directory, 'models'))
  database.run("INSERT INTO settings (key, value) VALUES ('illustration.model', ?)", model)
  try {
    expect(createSlidesIllustrationEngine(createSettings(database)).getModel()).toEqual({
      diffusionModel: join(directory, 'models', diffusionPath),
      vae: join(directory, 'models', vaePath), steps, cfgScale: 1,
    })
  } finally {
    database.close()
    rmSync(directory, { recursive: true, force: true })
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

test.each(['on', 'off'] as const)('the dev command runs fake-LLM stages and stills handoff with --grounding %s', async mode => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-dev-'))
  const path = join(directory, 'test.db')
  const database = openDatabase(path)
  const notebook = createWorkspace(database).create('Review')
  const facts = ['Training helped.', 'The rate was 15%.', 'The trial lasted 7 days.', 'Validation used held data.']
  database.run("INSERT INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('golden', 'golden', 'study.pdf', 'study.pdf', 'pdf', 'Golden study', 'ready', 'now')")
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'golden')
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('passage', 'golden', 'page', 2, ?)", facts.join(' '))
  database.close()
  vi.stubEnv('CITADEX_DATABASE_PATH', path)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(LlamaServer.prototype, 'start').mockResolvedValue()
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(LlamaServer.prototype, 'isRunning').mockReturnValue(true)
  const stop = vi.spyOn(LlamaServer.prototype, 'stop').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'countChatTokens').mockResolvedValue(100)
  vi.spyOn(LlamaServer.prototype, 'chat').mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const name = request.response_format?.json_schema.name
    const points = facts.map((fact, index) => ({ kind: 'factual', text: fact, claimIds: [`c${index + 1}`] }))
    const heading = (text: string) => ({ kind: 'heading', text, claimIds: [] })
    const fields = prompt.includes('Slide layout: Two columns.') ? { columns: [0, 1].map(i => ({ heading: heading(['Methods', 'Results'][i]), bullets: points.slice(i * 2, i * 2 + 2) })) }
      : prompt.includes('Slide layout: Cards.') ? { cards: points.slice(0, 3).map((point, i) => ({ heading: heading(['Training', 'Rate', 'Trial'][i]), text: point })) } : {}
    const json = name === 'claim_ledger' ? { claims: facts.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) }
      : name === 'slides_layout_plan' ? { sections: 1, layouts: ['Bullets', 'Bullets', 'Two columns', 'Bullets', 'Bullets', 'Cards', 'Bullets', 'Bullets', 'Two columns', 'Bullets'].map(layout => ({ layout, claimIds: ['c1', 'c2', 'c3', 'c4'] })) }
      : name === 'slides_script' ? { title: { kind: 'connective', text: 'Overview', claimIds: [] }, fields,
          bullets: prompt.includes('Slide kind: title') ? [] : points.slice(0, 3).map(point => ({ ...point, subBullets: [] })), talkingPoints: points.slice(0, 2) }
        : name === 'heading_verdict' ? { unsupportedFacts: [], reason: 'A topic label.' }
          : { claims: prompt.includes('Unit kind: connective') ? [] : [{ claim: 'Supported.', status: 'stated' }], reason: 'Quoted.' }
    return { json, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
  })
  try {
    const result = await runDevSlides(['--notebook', notebook.id, '--sources', 'golden', '--grounding', mode])
    expect(result).toMatchObject({ deckPath: expect.stringContaining('05-illustrations.json'), stillsDirectory: expect.stringContaining('stills') })
    if (!result) throw new Error('Missing deck for stills')
    expect(result.stillsDirectory).toBe(join(dirname(result.deckPath), 'stills'))
    expect(JSON.parse(readFileSync(result.deckPath, 'utf8')).deck.slides[0]).toMatchObject({ layout: 'Title', title: 'Overview' })
    expect(JSON.parse(readFileSync(result.deckPath, 'utf8')).report.checked).toBe(mode === 'on')
    const output = log.mock.calls.map(args => args.join(' ')).join('\n')
    expect(info.mock.calls.flat().join(' ')).toContain('Layout plan fallback: repairing layout variety')
    expect(readFileSync(join(dirname(result.deckPath), 'job.log'), 'utf8')).toContain('Reason: Never use the same layout two slides in a row')
    for (const stage of ['ledger', 'script', 'grounding', 'save']) expect(output).toMatch(new RegExp(`${stage}: \\d+\\.\\d+s`))
    expect(output).toContain('Slides: 14')
    expect(output).toContain('2. Bullets · Overview · bullets: 3 · citation markers: 3')
    if (mode === 'off') expect(output).toContain('Verification report: not checked')
    else expect(output).toMatch(/Verification report: \d+ kept \/ 0 cut/)
    expect(output).toContain(`Stills: ${result.stillsDirectory}`)
    expect(stop).toHaveBeenCalled()
    const reopened = openDatabase(path)
    try {
      const artifacts = createArtifacts(reopened, { storageRoot: directory, workspace: createWorkspace(reopened) })
      expect(artifacts.listArtifacts(notebook.id)).toHaveLength(1)
      expect(artifacts.getSlides(artifacts.listArtifacts(notebook.id)[0].id).deck.slides).toHaveLength(14)
    } finally { reopened.close() }
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true, force: true })
  }
})
