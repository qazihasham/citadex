import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createDeepDiveJobType } from './deep-dive-job'
import { EngineScheduler, type Engine } from './engine-scheduler'
import type { LlamaChatResponse, LlamaServer } from './llama-server'
import { createJobs, type StageContext } from './jobs'
import { createWorkspace } from './workspace'
import type { DeepDiveInput } from '../shared/deep-dive'
import type { Retriever } from './retrieval'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

function reply(json: unknown): LlamaChatResponse {
  return { json, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
}

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ledger-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const scheduler = new EngineScheduler()
  const engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'> = {
    id: 'fake-llm', device: 'gpu', isRunning: () => true,
    start: async () => {}, stop: async () => {},
    chat: vi.fn(async () => reply({ claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' }] })),
    countChatTokens: vi.fn(async () => 3500),
  }
  const retrieve = vi.fn<Retriever['retrieve']>().mockResolvedValue([])
  const type = createDeepDiveJobType({ database, scheduler, engine, retrieve })
  const input: DeepDiveInput = { minutes: 5, sourceIds: ['selected'], lineUp: { hosts: [] } }
  const controller = new AbortController()
  const ctx: StageContext = { input, outputPaths: [], signal: controller.signal,
    reportProgress: vi.fn(), runEngine: work => scheduler.run(work) }
  return { directory, database, scheduler, engine, retrieve, type, input, controller, ctx }
}

function addSource(database: AppDatabase, id: string) {
  database.run(`INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created)
    VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', '2026-11-10')`, id, id, `${id}.pdf`, `${id}.pdf`, `Source ${id}`)
}

function addPassage(database: AppDatabase, sourceId: string, id: string, text: string, number = 1) {
  database.run(`INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, 'page', ?, ?)`, id, sourceId, number, text)
}

test('the ledger returns self-contained claims with Source details and the original matched quote', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'Results: The inter-\nvention helped 15%.', 3)
  vi.mocked(engine.chat).mockResolvedValue(reply({ claims: [
    { passageId: 'p1', claim: 'The intervention helped 15%.', quote: 'the intervention helped 15%' },
  ] }))

  expect(type.type).toBe('deep-dive')
  expect(type.stages.map(({ name, step }) => ({ name, step }))).toEqual([
    { name: 'ledger', step: 'Reading your Sources' }, { name: 'script', step: 'Writing the script' },
  ])
  expect(await type.stages[0].run(ctx)).toEqual({ json: { claims: [{
    id: 'c1', sourceId: 'selected', sourceTitle: 'Source selected', location: { type: 'page', number: 3 },
    passageText: 'Results: The inter-\nvention helped 15%.', quote: 'The inter-\nvention helped 15%', claim: 'The intervention helped 15%.',
  }] } })
  expect(ctx.reportProgress).toHaveBeenLastCalledWith(1, 'Reading your Sources')
})

test('batches whole passages within 14,000 characters in Source and document order', async () => {
  const { database, type, ctx, engine, input } = setup()
  addSource(database, 'selected')
  addSource(database, 'first')
  addSource(database, 'unselected')
  addPassage(database, 'selected', 'z', 'A'.repeat(6000))
  addPassage(database, 'selected', 'a', 'B'.repeat(8000), 2)
  addPassage(database, 'selected', 'm', 'C'.repeat(14000), 3)
  addPassage(database, 'first', 'first', 'First Source.')
  addPassage(database, 'unselected', 'hidden', 'Never use this Source.')
  input.sourceIds = ['first', 'selected']
  const batches: string[][] = []
  vi.mocked(engine.chat).mockImplementation(async request => {
    const passages = request.messages[0].content.split('\n\nPassages:\n')[1].split('\n\n')
    batches.push(passages)
    expect(request).toMatchObject({ temperature: 0, max_tokens: 2048,
      response_format: { type: 'json_schema', json_schema: { strict: true, schema: {
        properties: { claims: { maxItems: 12, items: { required: ['passageId', 'claim', 'quote'] } } },
      } } },
    })
    expect(request.messages[0].content).toContain('every name and number')
    return reply({ claims: [{ passageId: 'p1', claim: 'A finding.', quote: passages[0].slice(5, 15) }] })
  })

  await type.stages[0].run(ctx)

  expect(batches).toEqual([
    ['[p1] First Source.'], ['[p1] ' + 'A'.repeat(6000), '[p2] ' + 'B'.repeat(8000)], ['[p1] ' + 'C'.repeat(14000)],
  ])
  expect(vi.mocked(ctx.reportProgress).mock.calls).toEqual([
    [1 / 3, 'Reading your Sources'], [2 / 3, 'Reading your Sources'], [1, 'Reading your Sources'],
  ])
})

test('fails when every quote is unmatched or cites a passage outside the batch', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  vi.mocked(engine.chat).mockResolvedValue(reply({ claims: [
    { passageId: 'p1', claim: 'The rate was 90%.', quote: 'The rate was 90%' },
    { passageId: 'p2', claim: 'The rate was 15%.', quote: 'The rate was 15%' },
    { passageId: 'p1', claim: 'An empty quote.', quote: '' },
  ] }))
  await expect(type.stages[0].run(ctx)).rejects.toThrow("Couldn't find claims to talk about in the selected Sources.")
})

test.each([5, 10] as const)('keeps at most %i minutes times eight claims round-robin, redistributing an exhausted Source', async minutes => {
  const { database, type, ctx, engine, input } = setup()
  input.minutes = minutes
  input.sourceIds = ['selected', 'other']
  addSource(database, 'selected')
  addSource(database, 'other')
  const chat = vi.mocked(engine.chat)
  for (let batch = 0; batch < 6; batch++) {
    addPassage(database, 'selected', `a-${batch}`, 'The rate was 15%. ' + 'x'.repeat(10000), batch + 1)
    chat.mockResolvedValueOnce(reply({ claims: [
      ...Array.from({ length: 12 }, (_, index) => ({ passageId: 'p1', claim: `A${batch * 12 + index + 1}`, quote: 'The rate was 15%' })),
    ] }))
  }
  addPassage(database, 'other', 'b', 'The rate was 15%.')
  chat.mockResolvedValueOnce(reply({ claims: Array.from({ length: 12 }, (_, index) => ({ passageId: 'p1', claim: `B${index + 1}`, quote: 'The rate was 15%' })) }))

  const result = await type.stages[0].run(ctx)
  expect(result).toHaveProperty('json')
  const claims = ('json' in result ? result.json : null) as { claims: { id: string; sourceId: string; claim: string }[] }
  expect(claims.claims).toHaveLength(minutes === 5 ? 40 : 80)
  expect(claims.claims.slice(0, 26).map(claim => claim.claim)).toEqual([
    'A1', 'B1', 'A2', 'B2', 'A3', 'B3', 'A4', 'B4', 'A5', 'B5', 'A6', 'B6',
    'A7', 'B7', 'A8', 'B8', 'A9', 'B9', 'A10', 'B10', 'A11', 'B11', 'A12', 'B12', 'A13', 'A14',
  ])
  expect(claims.claims.at(-1)).toEqual(minutes === 5
    ? { id: 'c40', sourceId: 'selected', sourceTitle: 'Source selected', location: { type: 'page', number: 3 }, passageText: 'The rate was 15%. ' + 'x'.repeat(10000), quote: 'The rate was 15%', claim: 'A28' }
    : { id: 'c80', sourceId: 'selected', sourceTitle: 'Source selected', location: { type: 'page', number: 6 }, passageText: 'The rate was 15%. ' + 'x'.repeat(10000), quote: 'The rate was 15%', claim: 'A68' })
})

test('an abort between batches stops the ledger before another LLM call', async () => {
  const { database, type, ctx, engine, controller } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'first', 'The rate was 15%. ' + 'x'.repeat(10000))
  addPassage(database, 'selected', 'second', 'The rate was 15%. ' + 'y'.repeat(10000), 2)
  vi.mocked(ctx.reportProgress).mockImplementation(() => { controller.abort() })

  await expect(type.stages[0].run(ctx)).rejects.toThrow(/abort/i)
  expect(engine.chat).toHaveBeenCalledTimes(1)
  expect(ctx.reportProgress).toHaveBeenCalledWith(0.5, 'Reading your Sources')
})

test('a truncated LLM response fails even if its partial claims have matching quotes', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  vi.mocked(engine.chat).mockResolvedValue({ ...reply({ claims: [
    { passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' },
  ] }), finishReason: 'length' })
  await expect(type.stages[0].run(ctx)).rejects.toThrow('Claim ledger response was truncated')
})

test.each([
  undefined, { claims: null }, { claims: [null] },
  { claims: [{ passageId: 'p1', claim: 15, quote: 'The rate was 15%' }] },
  { claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: null }] },
  { claims: Array.from({ length: 13 }, () => ({ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' })) },
])('rejects malformed claim ledger JSON (%#)', async json => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  vi.mocked(engine.chat).mockResolvedValue(reply(json))
  await expect(type.stages[0].run(ctx)).rejects.toThrow('Claim ledger returned invalid claims')
})

test('the prompt plus 2048 output tokens never exceeds the 8192-token context', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  vi.mocked(engine.countChatTokens).mockResolvedValue(6145)
  await expect(type.stages[0].run(ctx)).rejects.toThrow('Claim ledger batch exceeds the 8192-token context')
  expect(engine.chat).not.toHaveBeenCalled()

  vi.mocked(engine.countChatTokens).mockResolvedValue(6144)
  await expect(type.stages[0].run(ctx)).resolves.toMatchObject({ json: { claims: [{ id: 'c1' }] } })
  expect(engine.chat).toHaveBeenCalledTimes(1)
  expect(engine.countChatTokens).toHaveBeenLastCalledWith(vi.mocked(engine.chat).mock.calls[0][0])
})

test('rejects a passage larger than 14,000 characters rather than splitting or silently omitting it', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'too-long', 'x'.repeat(14001))
  await expect(type.stages[0].run(ctx)).rejects.toThrow('A Source passage exceeds the 14,000-character claim ledger batch limit')
  expect(engine.chat).not.toHaveBeenCalled()
})

test('retrying after the ledger is saved resumes at script without another ledger LLM call', async () => {
  const { directory, database, scheduler, type, input, engine } = setup()
  const notebook = createWorkspace(database).create('Research')
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [type] })
  cleanups.push(() => jobs.stop())
  const job = jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Deep Dive', input })
  await jobs.idle()
  const failed = jobs.list(notebook.id)[0]
  expect(failed).toMatchObject({ id: job.id, state: 'failed', currentStage: 'script', error: 'Deep Dive script writing is not built yet.', stages: [
    { name: 'ledger', state: 'done', progress: 1 }, { name: 'script', state: 'failed' },
  ] })
  const path = failed.stages[0].outputPath!
  const saved = readFileSync(path, 'utf8')
  expect(JSON.parse(saved)).toMatchObject({ claims: [{ id: 'c1', sourceId: 'selected', claim: 'The rate was 15%.' }] })

  jobs.retry(job.id)
  await jobs.idle()

  expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'failed', currentStage: 'script', stages: [
    { name: 'ledger', state: 'done', outputPath: path }, { name: 'script', state: 'failed', error: 'Deep Dive script writing is not built yet.' },
  ] })
  expect(readFileSync(path, 'utf8')).toBe(saved)
  expect(engine.chat).toHaveBeenCalledTimes(1)
})

test('keeps matching claims while dropping unmatched and unknown passage quotes', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  vi.mocked(engine.chat).mockResolvedValue(reply({ claims: [
    { passageId: 'p1', claim: 'The rate was 90%.', quote: 'The rate was 90%' },
    { passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' },
    { passageId: 'missing', claim: 'The rate was 15%.', quote: 'The rate was 15%' },
  ] }))
  await expect(type.stages[0].run(ctx)).resolves.toEqual({ json: { claims: [{
    id: 'c1', sourceId: 'selected', sourceTitle: 'Source selected', location: { type: 'page', number: 1 },
    passageText: 'The rate was 15%.', quote: 'The rate was 15%', claim: 'The rate was 15%.',
  }] } })
})

test('Sources without passages fail without calling the LLM', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  await expect(type.stages[0].run(ctx)).rejects.toThrow("Couldn't find claims to talk about in the selected Sources.")
  expect(engine.chat).not.toHaveBeenCalled()
})
