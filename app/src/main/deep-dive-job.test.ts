import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
import type { Unit, VerificationReport } from './grounding'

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

function scriptSetup(minutes: DeepDiveInput['minutes'] = 5) {
  const setupResult = setup()
  const input = { minutes, sourceIds: ['selected'], lineUp: { hosts: [
    { slot: 1 as const, voiceId: 'v1', voiceName: 'Ada', roleId: 'r1', roleName: 'Lead', roleInstructions: 'Explain clearly.' },
    { slot: 3 as const, voiceId: 'v3', voiceName: 'Sam', roleId: 'r3', roleName: 'Skeptic', roleInstructions: 'Ask careful questions.' },
  ] } }
  const claims = Array.from({ length: 15 }, (_, index) => ({
    id: `c${index + 1}`, sourceId: 'selected', sourceTitle: 'Source selected',
    location: { type: 'page', number: index + 1 }, passageText: `Finding ${index + 1} is supported.`,
    quote: `Finding ${index + 1}`, claim: `Finding ${index + 1} is supported.`,
  }))
  const ledgerPath = join(setupResult.directory, 'ledger.json')
  writeFileSync(ledgerPath, JSON.stringify({ claims }))
  setupResult.ctx.input = input
  setupResult.ctx.outputPaths = [ledgerPath]
  return { ...setupResult, input, claims }
}

function section(words: number, text = 'word') {
  return { turns: [{ slot: 1, units: [{ kind: 'connective', text: Array.from({ length: words }, () => text).join(' '), claimIds: [] }] }] }
}

interface ScriptTurn { slot: number; voiceName: string; units: Unit[] }

function factualUnit(id = 'fact', text = 'The rate was 15%.'): Unit {
  return { id, kind: 'factual', text, citations: [{ sourceId: 'selected',
    passage: { page: 1, text: 'The rate was 15%.' }, quote: 'The rate was 15%' }] }
}

function groundingSetup(turns: ScriptTurn[]) {
  const result = scriptSetup()
  const scriptPath = join(result.directory, 'script.json')
  writeFileSync(scriptPath, JSON.stringify({ turns }))
  result.ctx.outputPaths.push(scriptPath)
  vi.mocked(result.engine.chat).mockResolvedValue(reply({ claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Quoted.' }))
  return result
}

test('repairs an unsupported script Unit and keeps its Verification report', async () => {
  const original = factualUnit('repair', 'The rate was 90%.')
  const { type, ctx, engine } = groundingSetup([{ slot: 3, voiceName: 'Sam', units: [original] }])
  vi.mocked(engine.countChatTokens).mockImplementation(async request => 8192 - request.max_tokens!)
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ claim: original.text, status: 'not stated' }], reason: 'Wrong rate.' }))
    .mockResolvedValueOnce({ ...reply(undefined), responseText: 'The rate was 15%.' })

  const result = await type.stages[2].run(ctx)

  expect(result).toMatchObject({ json: {
    turns: [{ slot: 3, voiceName: 'Sam', units: [factualUnit('repair')] }],
    report: { cuts: [], passedAfterRepair: ['repair'], units: [{ original,
      outcome: 'shipped', repairs: [{ from: 'The rate was 90%.', to: 'The rate was 15%.' }],
      attempts: [
        { text: 'The rate was 90%.', checks: expect.arrayContaining([{ check: 'semantic', passed: false, verdict: 'unsupported', reason: 'Wrong rate.' }]) },
        { text: 'The rate was 15%.', checks: expect.arrayContaining([{ check: 'semantic', passed: true, verdict: 'supported', reason: 'Quoted.' }]) },
      ],
    }] },
  } })
})

test('cuts unsupported Units, drops an emptied turn and reports progress in script order', async () => {
  const cut = factualUnit('cut', 'The rate was 90%.')
  const keep = factualUnit()
  const { type, ctx, engine } = groundingSetup([
    { slot: 3, voiceName: 'Sam', units: [cut] },
    { slot: 1, voiceName: 'Ada', units: [keep] },
  ])
  const unsupported = reply({ claims: [{ claim: cut.text, status: 'not stated' }], reason: 'Wrong rate.' })
  const unchanged = { ...reply(undefined), responseText: cut.text }
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(unsupported).mockResolvedValueOnce(unchanged)
    .mockResolvedValueOnce(unsupported).mockResolvedValueOnce(unchanged)
    .mockResolvedValueOnce(unsupported)

  const result = await type.stages[2].run(ctx)

  expect(result).toMatchObject({ json: { turns: [{ slot: 1, voiceName: 'Ada', units: [keep] }],
    report: { cuts: ['cut'], passedAfterRepair: [], units: [
      { original: cut, outcome: 'cut', attempts: [{}, {}, {}], repairs: [{}, {}] },
      { original: keep, outcome: 'shipped' },
    ] },
  } })
  expect(vi.mocked(ctx.reportProgress).mock.calls).toEqual([
    [0.5, 'Checking the script'], [1, 'Checking the script'],
  ])
})

test.each([{ turns: [] }, { turns: [{ slot: 1, voiceName: 'Ada', units: [
  { id: 'welcome', kind: 'connective' as const, text: 'Welcome.', citations: [] },
  { id: 'cut', kind: 'factual' as const, text: 'The rate was 15%.', citations: [] },
] }] }])('grounding fails when no factual Unit survives (%#)', async ({ turns }) => {
  const { type, ctx, engine } = groundingSetup(turns)
  vi.mocked(engine.chat).mockImplementation(async request => request.response_format
    ? reply({ claims: request.messages[0].content.includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Checked.' })
    : { ...reply(undefined), responseText: 'The rate was 15%.' })

  await expect(type.stages[2].run(ctx)).rejects.toThrow('Every line was cut by the checks. Try more Sources or a shorter length.')
})

test('allows Line-up Voice names in connective Units and checks repetitions across turns', async () => {
  const first: Unit = { id: 'first', kind: 'connective', text: 'Interesting, Sam.', citations: [] }
  const last: Unit = { id: 'last', kind: 'connective', text: 'Thank you, Ada.', citations: [] }
  const turns: ScriptTurn[] = [
    { slot: 1, voiceName: 'Ada', units: [first, factualUnit()] },
    { slot: 3, voiceName: 'Sam', units: [factualUnit('repeat')] },
    { slot: 3, voiceName: 'Sam', units: [last] },
  ]
  const { type, ctx, engine } = groundingSetup(turns)
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [], reason: 'A reaction.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Quoted.' }))
    .mockResolvedValueOnce(reply({ claims: [], reason: 'A closing.' }))

  const result = await type.stages[2].run(ctx)

  expect(result).toMatchObject({ json: { turns: [turns[0], turns[2]], report: {
    cuts: ['repeat'], passedAfterRepair: [], units: [
      { original: first, outcome: 'shipped', repairs: [] },
      { original: factualUnit(), outcome: 'shipped' },
      { original: factualUnit('repeat'), outcome: 'cut', attempts: [] },
      { original: last, outcome: 'shipped', repairs: [] },
    ],
  } } })
  expect(vi.mocked(ctx.reportProgress).mock.calls).toEqual([
    [0.25, 'Checking the script'], [0.5, 'Checking the script'],
    [0.75, 'Checking the script'], [1, 'Checking the script'],
  ])
})

test.each(['verification', 'repair'])('rejects grounding %s calls that exceed the context', async phase => {
  const { type, ctx, engine } = groundingSetup([{ slot: 1, voiceName: 'Ada', units: [factualUnit()] }])
  vi.mocked(engine.countChatTokens).mockImplementation(async request =>
    phase === 'verification' || !request.response_format ? 8193 - request.max_tokens! : 1000)
  vi.mocked(engine.chat).mockResolvedValue(reply({ claims: [{ claim: 'The rate was 15%.', status: 'not stated' }], reason: 'Unsupported.' }))

  await expect(type.stages[2].run(ctx)).rejects.toThrow('Deep Dive grounding call exceeds the 8192-token context')
  expect(engine.chat).toHaveBeenCalledTimes(phase === 'verification' ? 0 : 1)
})

test.each(['verification', 'repair'])('fails on a truncated grounding %s response', async phase => {
  const { type, ctx, engine } = groundingSetup([{ slot: 1, voiceName: 'Ada', units: [factualUnit()] }])
  const supported = reply({ claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Quoted.' })
  vi.mocked(engine.chat).mockResolvedValue(supported)
  if (phase === 'repair') {
    vi.mocked(engine.chat).mockResolvedValueOnce(reply({ claims: [{ claim: 'The rate was 15%.', status: 'not stated' }], reason: 'Unsupported.' }))
  }
  vi.mocked(engine.chat).mockResolvedValueOnce({ ...supported, responseText: 'The rate was 15%.', finishReason: 'length' })

  await expect(type.stages[2].run(ctx)).rejects.toThrow('Deep Dive grounding response was truncated')
  expect(engine.chat).toHaveBeenCalledTimes(phase === 'verification' ? 1 : 2)
})

test.each(['token counting', 'verification', 'repair', 'progress'])('aborting during grounding %s stops further calls', async phase => {
  const { type, ctx, engine, controller } = groundingSetup([{ slot: 1, voiceName: 'Ada', units: [
    factualUnit(), factualUnit('next', 'A rate of 15% was reported.'),
  ] }])
  if (phase === 'token counting') {
    vi.mocked(engine.countChatTokens).mockImplementation(async () => { controller.abort(); return 3500 })
  }
  if (phase === 'progress') vi.mocked(ctx.reportProgress).mockImplementation(() => controller.abort())
  vi.mocked(engine.chat).mockImplementation(async request => {
    if (phase === 'verification' || (phase === 'repair' && !request.response_format)) controller.abort()
    return request.response_format
      ? reply({ claims: [{ claim: 'The rate was 15%.', status: phase === 'repair' ? 'not stated' : 'stated' }], reason: 'Checked.' })
      : { ...reply(undefined), responseText: 'The rate was 15%.' }
  })

  await expect(type.stages[2].run(ctx)).rejects.toThrow(/abort/i)
  expect(engine.chat).toHaveBeenCalledTimes(phase === 'token counting' ? 0 : phase === 'repair' ? 2 : 1)
})

test('script Units cite ledger claims, drop unknown ids and keep only the last three turns for continuity', async () => {
  const { type, ctx, engine } = scriptSetup()
  const first = { turns: [
    { slot: 3, units: [
      { kind: 'factual', text: section(93, 'finding').turns[0].units[0].text, claimIds: ['c1', 'missing', 'c2'] },
      { kind: 'connective', text: 'Interesting, Ada.', claimIds: [] },
    ] },
    section(95, 'second').turns[0], section(95, 'third').turns[0], section(90, 'fourth').turns[0],
  ] }
  vi.mocked(engine.chat).mockResolvedValueOnce(reply(first)).mockResolvedValueOnce(reply(section(375, 'last')))

  const result = await type.stages[1].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: { slot: number; voiceName: string; units: Unit[] }[] }

  expect(turns[0]).toEqual({ slot: 3, voiceName: 'Sam', units: [
    { id: expect.any(String), kind: 'factual', text: first.turns[0].units[0].text, citations: [
      { sourceId: 'selected', passage: { page: 1, text: 'Finding 1 is supported.' }, quote: 'Finding 1' },
      { sourceId: 'selected', passage: { page: 2, text: 'Finding 2 is supported.' }, quote: 'Finding 2' },
    ] },
    { id: expect.any(String), kind: 'connective', text: 'Interesting, Ada.', citations: [] },
  ] })
  expect(turns[1].voiceName).toBe('Ada')
  const ids = turns.flatMap(turn => turn.units.map(unit => unit.id))
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.every(id => id.length > 0)).toBe(true)
  const prompts = vi.mocked(engine.chat).mock.calls.map(([request]) => request.messages[0].content)
  const assigned = prompts.map(prompt => JSON.parse(prompt.split('Claims:\n')[1].split('\n\n')[0]) as { id: string }[])
  expect(assigned.map(claims => claims.map(claim => claim.id))).toEqual([
    ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], ['c8', 'c9', 'c10', 'c11', 'c12', 'c13', 'c14', 'c15'],
  ])
  expect(JSON.parse(prompts[0].split('Previous turns (continuity only, not evidence):\n')[1])).toEqual([])
  expect(JSON.parse(prompts[1].split('Previous turns (continuity only, not evidence):\n')[1])).toEqual(first.turns.slice(1))
})

test.each([
  [375, 263, 0, 375], [375, 487, 0, 375],
  [375, 262, 1, 375], [375, 488, 1, 375], [1000, 100, 1, 1],
])('checks spoken length (%i + %i words), retries the last section %i times and then accepts', async (firstWords, lastWords, retries, adjusted) => {
  const { type, ctx, engine } = scriptSetup()
  const first = section(firstWords, 'first')
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply(first))
    .mockResolvedValueOnce(reply(section(lastWords, 'last')))
    .mockResolvedValueOnce(reply(section(1, 'replacement')))

  const result = await type.stages[1].run(ctx)

  expect(engine.chat).toHaveBeenCalledTimes(2 + retries)
  const { turns } = ('json' in result ? result.json : null) as { turns: { units: Unit[] }[] }
  expect(turns).toHaveLength(2)
  expect(turns[0].units[0].text).toBe(first.turns[0].units[0].text)
  if (retries) {
    expect(turns[1].units[0].text).toBe('replacement')
    const prompt = vi.mocked(engine.chat).mock.calls[2][0].messages[0].content
    expect(prompt).toContain(`targeting ${adjusted} spoken words`)
    expect(prompt).toContain('section 2 of 2')
    expect(prompt).toContain('closes warmly')
    expect(JSON.parse(prompt.split('Previous turns (continuity only, not evidence):\n')[1])).toEqual(first.turns)
  }
})

test.each([
  undefined, null, { turns: null }, { turns: [null] },
  { turns: [{ slot: 1, units: null }] },
  { turns: [{ slot: 1, units: [null] }] },
  { turns: [{ slot: 1, units: [{ kind: 'other', text: 'Hello.', claimIds: [] }] }] },
  { turns: [{ slot: 1, units: [{ kind: 'connective', text: 15, claimIds: [] }] }] },
  { turns: [{ slot: 1, units: [{ kind: 'factual', text: 'A finding.', claimIds: null }] }] },
  { turns: [{ slot: 1, units: [{ kind: 'factual', text: 'A finding.', claimIds: [1] }] }] },
  ...[0, 2, 5, 1.5, '1'].map(slot => ({ turns: [{ slot, units: [] }] })),
])('rejects malformed script Units and slots outside the Line-up (%#)', async json => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue(reply(json))

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script returned invalid turns')
  expect(engine.chat).toHaveBeenCalledTimes(1)
})

test.each([1, 2, 3])('guards the 8192-token context on script call %i, including the length retry', async blockedCall => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue(reply(section(1)))
  let calls = 0
  vi.mocked(engine.countChatTokens).mockImplementation(async () => ++calls === blockedCall ? 6145 : 6144)

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script section exceeds the 8192-token context')
  expect(engine.countChatTokens).toHaveBeenCalledTimes(blockedCall)
  expect(engine.chat).toHaveBeenCalledTimes(blockedCall - 1)
  for (const [index, [request]] of vi.mocked(engine.chat).mock.calls.entries()) {
    expect(vi.mocked(engine.countChatTokens).mock.calls[index][0]).toEqual(request)
  }
})

test.each([1, 2, 3])('rejects a truncated script response on call %i, including the length retry', async truncatedCall => {
  const { type, ctx, engine } = scriptSetup()
  let calls = 0
  vi.mocked(engine.chat).mockImplementation(async () => ({ ...reply(section(1)), finishReason: ++calls === truncatedCall ? 'length' : 'stop' }))

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script response was truncated')
  expect(engine.chat).toHaveBeenCalledTimes(truncatedCall)
})

test.each(['token counting', 'last response'])('aborting during %s stops script generation', async phase => {
  const { type, ctx, engine, controller } = scriptSetup()
  if (phase === 'token counting') {
    vi.mocked(engine.countChatTokens).mockImplementation(async () => { controller.abort(); return 3500 })
  }
  let calls = 0
  vi.mocked(engine.chat).mockImplementation(async () => {
    if (++calls === 2) controller.abort()
    return reply(section(375))
  })

  await expect(type.stages[1].run(ctx)).rejects.toThrow(/abort/i)
  expect(engine.chat).toHaveBeenCalledTimes(phase === 'token counting' ? 0 : 2)
})

test.each([[5, 2, 375], [10, 3, 500], [30, 8, 563]] as const)(
  'writes %i minutes in %i sections with grounding rules before every Host Role', async (minutes, calls, words) => {
    const { type, ctx, engine, input } = scriptSetup(minutes)
    vi.mocked(engine.chat).mockResolvedValue(reply(section(words)))

    await type.stages[1].run(ctx)

    expect(engine.chat).toHaveBeenCalledTimes(calls)
    for (const [request] of vi.mocked(engine.chat).mock.calls) {
      const prompt = request.messages.map(message => message.content).join('\n')
      expect(prompt).toContain('Factual Units state only what their claims say and list those claim ids.')
      expect(prompt).toContain('Connective Units (reactions, questions, transitions) carry no facts and no claim ids.')
      for (const host of input.lineUp.hosts) {
        expect(prompt).toContain(`Host ${host.slot}, ${host.voiceName}: ${host.roleName}. ${host.roleInstructions}`)
        expect(prompt.indexOf('Factual Units')).toBeLessThan(prompt.indexOf(host.roleInstructions))
        expect(prompt.indexOf('Connective Units')).toBeLessThan(prompt.indexOf(host.roleInstructions))
      }
      expect(prompt).toContain('Voice name')
      expect(prompt).toContain('natural, lively conversation with short reactions and questions')
      expect(request).toMatchObject({ temperature: 0.7, max_tokens: 2048,
        response_format: { type: 'json_schema', json_schema: { strict: true, schema: {
          required: ['turns'], properties: { turns: { items: { required: ['slot', 'units'], properties: {
            units: { items: { required: ['kind', 'text', 'claimIds'] } },
          } } } },
        } } },
      })
    }
    expect(vi.mocked(engine.chat).mock.calls[0][0].messages[0].content).toContain('Welcome to Citadex')
    expect(vi.mocked(engine.chat).mock.calls.at(-1)![0].messages[0].content).toContain('closes warmly')
    expect(ctx.reportProgress).toHaveBeenLastCalledWith(1, 'Writing the script')
  },
)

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
    { name: 'grounding', step: 'Checking the script' },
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

test('retrying after the script is saved resumes at grounding and finishes with a Verification report', async () => {
  const { directory, database, scheduler, type, input, engine } = scriptSetup()
  const notebook = createWorkspace(database).create('Research')
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  const script = { turns: [{ slot: 1, units: [
    { kind: 'factual', text: 'The rate was 15%.', claimIds: ['c1'] },
    { kind: 'connective', text: section(370).turns[0].units[0].text, claimIds: [] },
  ] }] }
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' }] }))
    .mockResolvedValueOnce(reply(script)).mockResolvedValueOnce(reply(script))
    .mockRejectedValueOnce(new Error('Verifier unavailable'))
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [type] })
  cleanups.push(() => jobs.stop())
  const job = jobs.enqueue({ notebookId: notebook.id, type: 'deep-dive', title: 'Deep Dive', input })
  await jobs.idle()
  const failed = jobs.list(notebook.id)[0]
  expect(failed).toMatchObject({ id: job.id, state: 'failed', currentStage: 'grounding', error: 'Verifier unavailable', stages: [
    { name: 'ledger', state: 'done', progress: 1 }, { name: 'script', state: 'done', progress: 1 }, { name: 'grounding', state: 'failed' },
  ] })
  const path = failed.stages[0].outputPath!
  const saved = readFileSync(path, 'utf8')
  expect(JSON.parse(saved)).toMatchObject({ claims: [{ id: 'c1', sourceId: 'selected', claim: 'The rate was 15%.' }] })
  const scriptPath = failed.stages[1].outputPath!
  const savedScript = readFileSync(scriptPath, 'utf8')
  expect(JSON.parse(savedScript)).toMatchObject({ turns: [
    { slot: 1, voiceName: 'Ada', units: [factualUnit(expect.any(String)), { kind: 'connective', citations: [] }] },
    { slot: 1, voiceName: 'Ada', units: [factualUnit(expect.any(String)), { kind: 'connective', citations: [] }] },
  ] })

  vi.mocked(engine.chat).mockImplementation(async request => reply({
    claims: request.messages[0].content.includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }],
    reason: 'Checked.',
  }))
  jobs.retry(job.id)
  await jobs.idle()

  const done = jobs.list(notebook.id)[0]
  expect(done).toMatchObject({ state: 'done', currentStage: 'grounding', stageCount: 3, stages: [
    { name: 'ledger', state: 'done', outputPath: path }, { name: 'script', state: 'done', outputPath: scriptPath },
    { name: 'grounding', state: 'done', progress: 1, error: null },
  ] })
  expect(readFileSync(path, 'utf8')).toBe(saved)
  expect(readFileSync(scriptPath, 'utf8')).toBe(savedScript)
  const original = JSON.parse(savedScript) as { turns: ScriptTurn[] }
  const grounded = JSON.parse(readFileSync(done.stages[2].outputPath!, 'utf8')) as { turns: ScriptTurn[]; report: VerificationReport }
  expect(grounded.turns).toEqual([original.turns[0]])
  expect(grounded.report.units.map(unit => unit.outcome)).toEqual(['shipped', 'shipped', 'cut', 'cut'])
  expect(grounded.report.cuts).toEqual(original.turns[1].units.map(unit => unit.id))
  expect(grounded.report.passedAfterRepair).toEqual([])
  expect(engine.chat).toHaveBeenCalledTimes(6)
  expect(vi.mocked(engine.chat).mock.calls.map(([request]) => request.response_format?.json_schema.name)).toEqual([
    'claim_ledger', 'deep_dive_script', 'deep_dive_script', 'grounding_verdict', 'grounding_verdict', 'grounding_verdict',
  ])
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
