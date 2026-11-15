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
import type { AudioCppEngine } from './higgs'
import { createArtifacts } from './artifacts'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

function reply(json: unknown): LlamaChatResponse {
  return { json, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
}

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ledger-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  database.run("UPDATE settings SET value = '1' WHERE key = 'grounding.enabled'")
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const scheduler = new EngineScheduler()
  const engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'> = {
    id: 'fake-llm', device: 'gpu', isRunning: () => true,
    start: async () => {}, stop: async () => {},
    chat: vi.fn(async () => reply({ claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' }] })),
    countChatTokens: vi.fn(async () => 3500),
  }
  const retrieve = vi.fn<Retriever['retrieve']>().mockResolvedValue([])
  const audioEngine: Engine & Pick<AudioCppEngine, 'run'> = { ...engine, id: 'fake-audio',
    run: async () => { throw new Error('Audio is not used in script tests') } }
  const type = createDeepDiveJobType({ database, scheduler, engine, retrieve, audioEngine, voicesDirectory: directory,
    artifacts: createArtifacts(database, { storageRoot: directory, workspace: createWorkspace(database) }) })
  const input: DeepDiveInput = { minutes: 5, sourceIds: ['selected'], lineUp: { hosts: [] } }
  const controller = new AbortController()
  const ctx: StageContext = { jobId: 'job', notebookId: 'notebook', input, outputPaths: [], workDirectory: directory, signal: controller.signal, piece: vi.fn(),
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

test('the Deep Dive ledger gives descriptions no citation ids and carries a caption figureId into script citations', async () => {
  const { database, type, ctx, engine, directory } = setup()
  addSource(database, 'selected')
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('description', 'selected', 'page', 3, 'Figure (page 3), described: Orange curves decrease.', 'figure-description', 'figure-3')")
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('caption', 'selected', 'page', 3, 'Figure (page 3): Training used mean squared error.', 'figure-caption', 'figure-3')")
  vi.mocked(engine.chat).mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const [passages, hints] = prompt.split('Figure hints (do not cite)')
    expect(passages).toContain('[p1] Figure (page 3): Training used mean squared error.')
    expect(passages).not.toContain('Orange curves')
    expect(hints).toContain('Orange curves decrease.')
    expect(hints).not.toMatch(/\[p\d+\]/)
    return reply({ claims: [{ passageId: 'p1', claim: 'Training used mean squared error.', quote: 'Training used mean squared error.' },
      { passageId: 'p2', claim: 'Orange curves decrease.', quote: 'Orange curves decrease.' }] })
  })
  const ledger = await type.stages[0].run(ctx)
  expect(ledger).toMatchObject({ json: { claims: [{ figureId: 'figure-3', quote: 'Training used mean squared error.' }] } })
  const ledgerJson = ('json' in ledger ? ledger.json : null) as { claims: unknown[] }
  expect(ledgerJson.claims).toHaveLength(1)
  const ledgerPath = join(directory, 'ledger.json')
  writeFileSync(ledgerPath, JSON.stringify(ledgerJson))
  ctx.outputPaths = [ledgerPath]
  ctx.input = { minutes: 5, sourceIds: ['selected'], lineUp: { hosts: [
    { slot: 1, voiceName: 'Ada', roleName: 'Lead', roleInstructions: 'Explain clearly.' },
    { slot: 3, voiceName: 'Sam', roleName: 'Skeptic', roleInstructions: 'Ask careful questions.' },
  ] } }
  vi.mocked(engine.chat).mockResolvedValue(reply({ turns: [{ speaker: 'Ada', units: [{ kind: 'factual', text: 'Training used mean squared error.', claimIds: ['c1'] }] }] }))
  const script = await type.stages[1].run(ctx)
  expect(script).toMatchObject({ json: { turns: expect.arrayContaining([expect.objectContaining({ units: [expect.objectContaining({ citations: [expect.objectContaining({ figureId: 'figure-3' })] })] })]) } })
})

function scriptSetup(minutes: DeepDiveInput['minutes'] = 5) {
  const setupResult = setup()
  vi.mocked(setupResult.engine.chat).mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const targetWords = Number(prompt.match(/targeting (\d+) spoken words/)?.[1])
    const assigned = JSON.parse(prompt.split('Claims:\n')[1].split('\n\nPrevious turns')[0]) as { id: string }[]
    const draft = conversation(targetWords)
    draft.turns[0].units[0].kind = 'factual'
    draft.turns[0].units[0].claimIds = assigned.map(({ id }) => id)
    return reply(draft)
  })
  const input: Omit<DeepDiveInput, 'lineUp'> & { lineUp: { hosts: (DeepDiveInput['lineUp']['hosts'][number] & {
    voiceName: string; roleName: string; roleInstructions: string
  })[] } } = { minutes, sourceIds: ['selected'], lineUp: { hosts: [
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

function section(words: number, text = 'word'): { turns: { speaker: string; units: { kind: Unit['kind']; text: string; claimIds: string[] }[] }[] } {
  return { turns: [{ speaker: 'Ada', units: [{ kind: 'connective', text: Array.from({ length: words }, () => text).join(' '), claimIds: [] }] }] }
}

function conversation(words: number, text = 'word', turnCount = Math.max(10, Math.ceil(Math.round(words / 45) / 2) * 2), firstSlot = 1) {
  return { turns: Array.from({ length: turnCount }, (_, index) => ({
    ...section(Math.floor(words / turnCount) + (index < words % turnCount ? 1 : 0), text).turns[0],
    speaker: (index % 2 === 0 ? firstSlot : firstSlot === 1 ? 3 : 1) === 1 ? 'Ada' : 'Sam',
  })) }
}

function parsedTurns(turns: ReturnType<typeof conversation>['turns']) {
  return turns.map(({ speaker, ...turn }) => ({ slot: speaker === 'Ada' ? 1 : 3, ...turn }))
}

interface ScriptTurn { slot: number; voiceName: string; units: Unit[] }

const fixedWelcome = { id: expect.any(String), kind: 'connective', text: 'Welcome to Citadex.', citations: [], fixed: true }
const fixedSignOff = { id: expect.any(String), kind: 'connective', text: 'Thanks for listening.', citations: [], fixed: true }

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

test.each([1, 3])('adds fixed greetings after grounding when Host %i speaks first', async slot => {
  const fact = factualUnit()
  const { type, ctx, engine } = groundingSetup([{ slot, voiceName: slot === 1 ? 'Ada' : 'Sam', units: [fact] }])

  const result = await type.stages[2].run(ctx)
  const { turns, report } = ('json' in result ? result.json : null) as { turns: ScriptTurn[]; report: VerificationReport }
  const welcome = { id: expect.any(String), kind: 'connective', text: 'Welcome to Citadex.', citations: [], fixed: true }
  const signOff = { id: expect.any(String), kind: 'connective', text: 'Thanks for listening.', citations: [], fixed: true }
  expect(turns).toEqual(slot === 1
    ? [{ slot: 1, voiceName: 'Ada', units: [welcome, fact, signOff] }]
    : [{ slot: 1, voiceName: 'Ada', units: [welcome] }, { slot: 3, voiceName: 'Sam', units: [fact, signOff] }])
  expect(report.units.map(unit => unit.original)).toEqual([fact])
  expect(engine.chat).toHaveBeenCalledTimes(1)
})

test('ships every Deep Dive Unit without verification calls when grounding is disabled', async () => {
  const fact = factualUnit()
  const { type, ctx, engine } = groundingSetup([{ slot: 1, voiceName: 'Ada', units: [fact] }])
  const scriptPath = ctx.outputPaths[1]
  writeFileSync(scriptPath, JSON.stringify({ groundingEnabled: false, turns: [{ slot: 1, voiceName: 'Ada', units: [fact] }] }))

  const result = await type.stages[2].run(ctx)
  const { turns, report } = ('json' in result ? result.json : null) as { turns: ScriptTurn[]; report: VerificationReport }
  expect(turns.flatMap(turn => turn.units).filter(unit => unit.id === fact.id)).toEqual([fact])
  expect(report).toMatchObject({ checked: false, cuts: [], units: [{ original: fact, attempts: [], repairs: [], outcome: 'shipped' }] })
  expect(engine.chat).not.toHaveBeenCalled()
})

test('repairs an unsupported script Unit and keeps its Verification report', async () => {
  const original = factualUnit('repair', 'The rate was 90%.')
  const { type, ctx, engine } = groundingSetup([{ slot: 3, voiceName: 'Sam', units: [original] }])
  vi.mocked(engine.countChatTokens).mockImplementation(async request => 8192 - request.max_tokens!)
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ claim: original.text, status: 'not stated' }], reason: 'Wrong rate.' }))
    .mockResolvedValueOnce({ ...reply(undefined), responseText: 'The rate was 15%.' })

  const result = await type.stages[2].run(ctx)

  expect(result).toMatchObject({ json: {
    turns: [{ slot: 1, voiceName: 'Ada', units: [fixedWelcome] },
      { slot: 3, voiceName: 'Sam', units: [factualUnit('repair'), fixedSignOff] }],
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

  expect(result).toMatchObject({ json: { turns: [{ slot: 1, voiceName: 'Ada', units: [fixedWelcome, keep, fixedSignOff] }],
    report: { cuts: ['cut'], passedAfterRepair: [], units: [
      { original: cut, outcome: 'cut', attempts: [{}, {}, {}], repairs: [{}, {}] },
      { original: keep, outcome: 'shipped' },
    ] },
  } })
  expect(vi.mocked(ctx.reportProgress).mock.calls).toEqual([
    [0.5, 'Checking the script'], [1, 'Checking the script'],
  ])
})

test('keeps a fixed connective turn when cutting the middle Host would merge its neighbours', async () => {
  const left = factualUnit('left')
  const cut = factualUnit('middle', 'The rate was 90%.')
  const right = factualUnit('right', 'The rate reached 15%.')
  const { type, ctx, engine } = groundingSetup([
    { slot: 1, voiceName: 'Ada', units: [left] },
    { slot: 3, voiceName: 'Sam', units: [cut] },
    { slot: 1, voiceName: 'Ada', units: [right] },
  ])
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ claim: left.text, status: 'stated' }], reason: 'Quoted.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: cut.text, status: 'not stated' }], reason: 'Wrong rate.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: right.text, status: 'stated' }], reason: 'Quoted.' }))

  const result = await type.stages[2].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: ScriptTurn[] }

  expect(turns[1]).toMatchObject({ slot: 3, voiceName: 'Sam', units: [{
    id: expect.any(String), kind: 'connective', text: 'How does that work?', citations: [], fixed: true,
  }] })
  expect(turns.filter(turn => turn.slot === 1)).toHaveLength(2)
})

test('does not keep a cut turn when its kept neighbours would not merge', async () => {
  const left = factualUnit('left')
  const cut = factualUnit('middle', 'The rate was 90%.')
  const right = factualUnit('right', 'The rate reached 15%.')
  const { type, ctx, engine } = groundingSetup([
    { slot: 1, voiceName: 'Ada', units: [left] },
    { slot: 3, voiceName: 'Sam', units: [cut] },
    { slot: 3, voiceName: 'Sam', units: [right] },
  ])
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ claim: left.text, status: 'stated' }], reason: 'Quoted.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: cut.text, status: 'not stated' }], reason: 'Wrong rate.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: right.text, status: 'stated' }], reason: 'Quoted.' }))

  const result = await type.stages[2].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: ScriptTurn[] }

  expect(turns.filter(turn => turn.slot === 3)).toHaveLength(1)
  expect(turns.flatMap(turn => turn.units).map(unit => unit.text)).not.toContain('Go on.')
})

test('keeps a connective turn between Hosts when a cut would merge turns, then signs off with the last surviving Host', async () => {
  const first = factualUnit()
  const next = factualUnit('next', 'A rate of 15% was recorded.')
  const reaction: Unit = { id: 'reaction', kind: 'connective', text: 'Interesting.', citations: [] }
  const question: Unit = { id: 'question', kind: 'connective', text: 'Shall we continue?', citations: [] }
  const { type, ctx, engine } = groundingSetup([
    { slot: 1, voiceName: 'Ada', units: [first, reaction] },
    { slot: 3, voiceName: 'Sam', units: [factualUnit('middle-repeat')] },
    { slot: 1, voiceName: 'Ada', units: [next, question] },
    { slot: 3, voiceName: 'Sam', units: [factualUnit('last-repeat')] },
  ])
  vi.mocked(engine.chat).mockImplementation(async request => reply({
    claims: String(request.messages[0].content).includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }],
    reason: 'Checked.',
  }))

  const result = await type.stages[2].run(ctx)

  expect(result).toMatchObject({ json: { turns: [
    { slot: 1, voiceName: 'Ada', units: [{ text: 'Welcome to Citadex.', fixed: true }, first, reaction] },
    { slot: 3, voiceName: 'Sam', units: [{ text: 'How does that work?', fixed: true }] },
    { slot: 1, voiceName: 'Ada', units: [next, question, { text: 'Thanks for listening.', fixed: true }] },
  ], report: { cuts: ['middle-repeat', 'last-repeat'] } } })
})

test.each([{ turns: [] }, { turns: [{ slot: 1, voiceName: 'Ada', units: [
  { id: 'welcome', kind: 'connective' as const, text: 'Welcome.', citations: [] },
  { id: 'cut', kind: 'factual' as const, text: 'The rate was 15%.', citations: [] },
] }] }])('grounding fails when no factual Unit survives (%#)', async ({ turns }) => {
  const { type, ctx, engine } = groundingSetup(turns)
  vi.mocked(engine.chat).mockImplementation(async request => request.response_format
    ? reply({ claims: String(request.messages[0].content).includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Checked.' })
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

  expect(result).toMatchObject({ json: { turns: [
    { ...turns[0], units: [fixedWelcome, ...turns[0].units] },
    { ...turns[2], units: [last, fixedSignOff] },
  ], report: {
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

test('treats a truncated verifier reply as unsupported and completes grounding', async () => {
  const rejected = factualUnit('truncated', 'The rate was 15%, and the method was novel.')
  const accepted = factualUnit('supported')
  const { type, ctx, engine } = groundingSetup([{ slot: 1, voiceName: 'Ada', units: [rejected, accepted] }])
  vi.mocked(engine.chat)
    .mockResolvedValueOnce({ ...reply(undefined), finishReason: 'length' })
    .mockResolvedValueOnce({ ...reply(undefined), responseText: 'Partial replacement', finishReason: 'length' })
    .mockResolvedValueOnce(reply({ claims: [{ claim: rejected.text, status: 'stated' }], reason: 'Quoted.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Quoted.' }))

  const result = await type.stages[2].run(ctx)

  const report = ('json' in result ? result.json : null) as { report: VerificationReport }
  expect(report.report.cuts).toEqual([])
  expect(report.report.passedAfterRepair).toContain('truncated')
  const verified = report.report.units.find(unit => unit.original.id === rejected.id)!
  expect(verified).toMatchObject({ original: rejected, outcome: 'shipped', repairs: [{ from: rejected.text, to: rejected.text }] })
  expect(verified.attempts[0].checks).toContainEqual({ check: 'semantic', passed: false, verdict: 'unsupported', reason: 'Verifier reply was not valid JSON' })
  expect(verified.attempts[1].text).toBe(rejected.text)
  expect(engine.chat).toHaveBeenCalledTimes(4)
})

test('re-verifies the original Unit after a truncated repair reply', async () => {
  const rejected = factualUnit('truncated-repair', 'The rate was 15%, and the method was novel.')
  const accepted = factualUnit('supported')
  const { type, ctx, engine } = groundingSetup([{ slot: 1, voiceName: 'Ada', units: [rejected, accepted] }])
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ claim: rejected.text, status: 'not stated' }], reason: 'Unsupported.' }))
    .mockResolvedValueOnce({ ...reply(undefined), responseText: 'Partial replacement', finishReason: 'length' })
    .mockResolvedValueOnce(reply({ claims: [{ claim: rejected.text, status: 'stated' }], reason: 'Quoted.' }))
    .mockResolvedValueOnce(reply({ claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Quoted.' }))

  const result = await type.stages[2].run(ctx)

  const report = ('json' in result ? result.json : null) as { report: VerificationReport }
  expect(report.report.cuts).toEqual([])
  expect(report.report.passedAfterRepair).toContain('truncated-repair')
  const verified = report.report.units.find(unit => unit.original.id === rejected.id)!
  expect(verified).toMatchObject({ original: rejected, outcome: 'shipped', repairs: [{ from: rejected.text, to: rejected.text }] })
  expect(verified.attempts.map(attempt => attempt.text)).toEqual([rejected.text, rejected.text])
  expect(engine.chat).toHaveBeenCalledTimes(4)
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

test.each(['too few turns', 'repeated Host'])('retries a section with %s once and accepts a second failure', async problem => {
  const { type, ctx, engine } = scriptSetup()
  const invalid = conversation(350, 'initial', problem === 'too few turns' ? 4 : 10)
  if (problem === 'repeated Host') invalid.turns[1].speaker = invalid.turns[0].speaker
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply(structuredClone(invalid)))
    .mockResolvedValueOnce(reply(structuredClone(invalid)))
    .mockResolvedValueOnce(reply(conversation(350, 'last')))

  const result = await type.stages[1].run(ctx)

  expect(engine.chat).toHaveBeenCalledTimes(5)
  expect(vi.mocked(engine.chat).mock.calls.map(([request]) => String(request.messages[0].content).match(/Write section \d of \d/)?.[0])).toEqual([
    'Write section 1 of 3', 'Write section 1 of 3', 'Write section 2 of 3', 'Write section 2 of 3', 'Write section 3 of 3',
  ])
  expect(result).toMatchObject({ json: { turns: parsedTurns([...invalid.turns, ...conversation(350, 'last').turns, ...conversation(350).turns]).map(turn => ({ slot: turn.slot })) } })
})

test('retries a short section with its word and claim shortfall in the prompt', async () => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const claims = JSON.parse(prompt.split('Claims:\n')[1].split('\n\nPrevious turns')[0]) as { id: string }[]
    const isFirstSection = prompt.includes('Write section 1 of 3')
    const shortDraft = isFirstSection && !prompt.includes('The previous draft was short by')
    const ids = shortDraft ? claims.slice(0, 1).map(({ id }) => id) : claims.map(({ id }) => id)
    return reply({ turns: conversation(shortDraft ? 150 : 350).turns.map(turn => ({
      ...turn,
      units: [{ ...turn.units[0], kind: 'factual', claimIds: ids }],
    })) })
  })

  await type.stages[1].run(ctx)

  const prompts = vi.mocked(engine.chat).mock.calls.map(([request]) => String(request.messages[0].content))
  expect(prompts[1]).toContain('95 words and 4 claims')
  expect(prompts.filter(prompt => prompt.includes('Write section 1 of 3'))).toHaveLength(2)
})

test('keeps the first short section when its underflow retry is truncated', async () => {
  const { type, ctx, engine } = scriptSetup()
  const firstDraft = conversation(150, 'first-draft')
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply(firstDraft))
    .mockResolvedValueOnce({ ...reply(conversation(350, 'truncated-retry')), finishReason: 'length' })

  const result = await type.stages[1].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: ScriptTurn[] }

  expect(engine.chat).toHaveBeenCalledTimes(5)
  expect(turns.slice(0, firstDraft.turns.length).map(turn => turn.units[0].text)).toEqual(firstDraft.turns.map(turn => turn.units[0].text))
  expect(turns.some(turn => turn.units[0].text.includes('truncated-retry'))).toBe(false)
})

test.each(['too few turns', 'repeated Host', 'repeated Host across sections'])(
  'keeps a corrected nine-turn section after retrying %s', async problem => {
    const { type, ctx, engine } = scriptSetup()
    const first = conversation(350, 'first')
    const invalid = conversation(350, 'invalid', problem === 'too few turns' ? 4 : 10)
    if (problem === 'repeated Host') invalid.turns[1].speaker = invalid.turns[0].speaker
    const corrected = conversation(350, 'corrected', 9)
    const addClaims = (draft: ReturnType<typeof conversation>, ids: string[]) => {
      draft.turns[0].units[0].kind = 'factual'
      draft.turns[0].units[0].claimIds = ids
    }
    let expected
    if (problem === 'repeated Host across sections') {
      invalid.turns.forEach(turn => { turn.speaker = turn.speaker === 'Ada' ? 'Sam' : 'Ada' })
      addClaims(first, ['c1', 'c2', 'c3', 'c4', 'c5'])
      addClaims(invalid, ['c6', 'c7', 'c8', 'c9', 'c10'])
      addClaims(corrected, ['c6', 'c7', 'c8', 'c9', 'c10'])
      vi.mocked(engine.chat).mockResolvedValueOnce(reply(first)).mockResolvedValueOnce(reply(invalid)).mockResolvedValueOnce(reply(corrected))
      expected = [...first.turns, ...corrected.turns, ...conversation(350).turns]
    } else {
      const last = conversation(350, 'last', 10, 3)
      addClaims(invalid, ['c1', 'c2', 'c3', 'c4', 'c5'])
      addClaims(corrected, ['c1', 'c2', 'c3', 'c4', 'c5'])
      addClaims(last, ['c6', 'c7', 'c8', 'c9', 'c10'])
      vi.mocked(engine.chat).mockResolvedValueOnce(reply(invalid)).mockResolvedValueOnce(reply(corrected)).mockResolvedValueOnce(reply(last))
      expected = [...corrected.turns, ...last.turns, ...conversation(350).turns]
    }

    const result = await type.stages[1].run(ctx)

    expect(engine.chat).toHaveBeenCalledTimes(5)
    expect(result).toMatchObject({ json: { turns: parsedTurns(expected).map(turn => ({ slot: turn.slot })) } })
  },
)

test('leaves greetings to grounding instead of requesting or inserting a script welcome', async () => {
  const { type, ctx, engine } = scriptSetup()
  const first = conversation(350, 'first')
  const last = conversation(350, 'last')
  for (const [draft, ids] of [[first, ['c1', 'c2', 'c3', 'c4']], [last, ['c6', 'c7', 'c8', 'c9']]] as const) {
    for (const [index, turn] of draft.turns.slice(1, 5).entries()) {
      turn.units[0].kind = 'factual'
      turn.units[0].claimIds = [ids[index]]
    }
  }
  vi.mocked(engine.chat).mockResolvedValueOnce(reply(first)).mockResolvedValueOnce(reply(last))

  const result = await type.stages[1].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: ScriptTurn[] }

  expect(engine.chat).toHaveBeenCalledTimes(3)
  expect(turns[0]).toMatchObject({ slot: 1, voiceName: 'Ada', units: [
    { kind: 'connective', text: first.turns[0].units[0].text, citations: [] },
  ] })
  for (const [request] of vi.mocked(engine.chat).mock.calls) {
    expect(String(request.messages[0].content)).not.toContain('Welcome to Citadex')
    expect(String(request.messages[0].content)).toContain('Do not write a welcome or sign-off')
  }
  expect(turns[10].units.map(unit => unit.text)).toEqual(last.turns[0].units.map(unit => unit.text))
})

test('script Units cite ledger claims, drop unknown ids and keep only the last three turns for continuity', async () => {
  const { type, ctx, engine } = scriptSetup()
  const first = conversation(350, 'finding', 10, 3)
  first.turns[0].units[0].kind = 'factual'
  first.turns[0].units[0].claimIds = ['c1', 'missing', 'c2', 'c3', 'c4']
  first.turns[0].units.push({ kind: 'connective', text: 'Interesting, Ada.', claimIds: [] })
  const finding = first.turns[0].units[0].text
  const second = conversation(350, 'last', 10, 3)
  second.turns[0].units[0].kind = 'factual'
  second.turns[0].units[0].claimIds = ['c6', 'c7', 'c8', 'c9', 'c10']
  const third = conversation(350, 'final', 10, 3)
  third.turns[0].units[0].kind = 'factual'
  third.turns[0].units[0].claimIds = ['c11', 'c12', 'c13', 'c14', 'c15']
  vi.mocked(engine.chat).mockResolvedValueOnce(reply(first)).mockResolvedValueOnce(reply(second)).mockResolvedValueOnce(reply(third))

  const result = await type.stages[1].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: { slot: number; voiceName: string; units: Unit[] }[] }

  expect(turns[0]).toEqual({ slot: 3, voiceName: 'Sam', units: [
    { id: expect.any(String), kind: 'factual', text: finding, citations: [
      { sourceId: 'selected', passage: { page: 1, text: 'Finding 1 is supported.' }, quote: 'Finding 1' },
      { sourceId: 'selected', passage: { page: 2, text: 'Finding 2 is supported.' }, quote: 'Finding 2' },
      { sourceId: 'selected', passage: { page: 3, text: 'Finding 3 is supported.' }, quote: 'Finding 3' },
      { sourceId: 'selected', passage: { page: 4, text: 'Finding 4 is supported.' }, quote: 'Finding 4' },
    ] },
    { id: expect.any(String), kind: 'connective', text: 'Interesting, Ada.', citations: [] },
  ] })
  expect(turns[1].voiceName).toBe('Ada')
  const ids = turns.flatMap(turn => turn.units.map(unit => unit.id))
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.every(id => id.length > 0)).toBe(true)
  const prompts = vi.mocked(engine.chat).mock.calls.map(([request]) => String(request.messages[0].content))
  const assigned = prompts.map(prompt => JSON.parse(prompt.split('Claims:\n')[1].split('\n\n')[0]) as { id: string }[])
  expect(assigned.map(claims => claims.map(claim => claim.id))).toEqual([
    ['c1', 'c2', 'c3', 'c4', 'c5'], ['c6', 'c7', 'c8', 'c9', 'c10'], ['c11', 'c12', 'c13', 'c14', 'c15'],
  ])
  expect(JSON.parse(prompts[0].split('Previous turns (continuity only, not evidence):\n')[1])).toEqual([])
  expect(JSON.parse(prompts[1].split('Previous turns (continuity only, not evidence):\n')[1])).toEqual(parsedTurns(first.turns.slice(-3)))
})

test('adds a section with unused claims until the minimum word count is reached', async () => {
  const { type, ctx, engine, claims } = scriptSetup()
  vi.mocked(engine.chat).mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const assigned = JSON.parse(prompt.split('Claims:\n')[1].split('\n\nPrevious turns')[0]) as { id: string }[]
    const extra = prompt.includes('Write section 4 of 4')
    const draft = conversation(extra ? 80 : 200, extra ? 'extra' : 'planned')
    draft.turns[0].units[0].kind = 'factual'
    draft.turns[0].units[0].claimIds = extra ? assigned.map(({ id }) => id) : assigned.slice(0, 4).map(({ id }) => id)
    return reply(draft)
  })

  const result = await type.stages[1].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: ScriptTurn[] }

  expect(engine.chat).toHaveBeenCalledTimes(5)
  expect(turns.flatMap(turn => turn.units).reduce((total, unit) => total + (unit.text.match(/\S+/g)?.length ?? 0), 0)).toBe(680)
  const prompt = String(vi.mocked(engine.chat).mock.calls[3][0].messages[0].content)
  expect(prompt).toContain('Write section 4 of 4')
  expect(prompt).toContain('targeting 135 spoken words')
  const assigned = JSON.parse(prompt.split('Claims:\n')[1].split('\n\n')[0]) as { id: string }[]
  expect(assigned.map(claim => claim.id)).toEqual(claims.map(claim => claim.id).filter(id => !['c1', 'c2', 'c3', 'c4', 'c6', 'c7', 'c8', 'c9', 'c11', 'c12', 'c13', 'c14'].includes(id)))
  for (const [request] of vi.mocked(engine.chat).mock.calls) {
    expect(Number(String(request.messages[0].content).match(/targeting (\d+) spoken words/)?.[1])).toBeLessThanOrEqual(350)
  }
})

test('does not top up when the initial sections have used every claim', async () => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const assigned = JSON.parse(prompt.split('Claims:\n')[1].split('\n\nPrevious turns')[0]) as { id: string }[]
    const draft = conversation(300, 'planned')
    draft.turns[0].units[0].kind = 'factual'
    draft.turns[0].units[0].claimIds = assigned.map(({ id }) => id)
    return reply(draft)
  })

  await type.stages[1].run(ctx)

  expect(engine.chat).toHaveBeenCalledTimes(3)
})

test('tops up through at most half the initial section count', async () => {
  const { type, ctx, engine, claims } = scriptSetup()
  claims.push(...Array.from({ length: 15 }, (_, index) => ({ ...claims[0], id: `c${index + 16}` })))
  writeFileSync(ctx.outputPaths[0], JSON.stringify({ claims }))
  vi.mocked(engine.chat).mockImplementation(async request => {
    const prompt = String(request.messages[0].content)
    const assigned = JSON.parse(prompt.split('Claims:\n')[1].split('\n\nPrevious turns')[0]) as { id: string }[]
    const sectionNumber = Number(prompt.match(/Write section (\d+)/)?.[1])
    const draft = conversation(sectionNumber < 4 ? 180 : 100, 'planned')
    draft.turns[0].units[0].kind = 'factual'
    draft.turns[0].units[0].claimIds = assigned.slice(0, Math.ceil(assigned.length * 0.8)).map(({ id }) => id)
    return reply(draft)
  })

  await type.stages[1].run(ctx)

  const prompts = vi.mocked(engine.chat).mock.calls.map(([request]) => String(request.messages[0].content))
  const sectionNumbers = prompts.map(prompt => Number(prompt.match(/Write section (\d+)/)?.[1]))
  expect(new Set(sectionNumbers.filter(section => section > 3))).toEqual(new Set([4, 5]))
  expect(sectionNumbers.filter(section => section > 3).length).toBeLessThanOrEqual(4)
  expect(prompts.every(prompt => Number(prompt.match(/targeting (\d+) spoken words/)?.[1]) <= 350)).toBe(true)
  expect(prompts.every(prompt => {
    const section = Number(prompt.match(/Write section (\d+)/)?.[1])
    const requested = Number(prompt.match(/targeting (\d+) spoken words/)?.[1])
    return requested <= (section < 4 ? 245 : section === 4 ? 195 : 95)
  })).toBe(true)
})

test.each([
  undefined, null, { turns: null }, { turns: [null] },
  { turns: [{ speaker: 'Ada', units: null }] },
  { turns: [{ speaker: 'Ada', units: [null] }] },
  { turns: [{ speaker: 'Ada', units: [{ kind: 'other', text: 'Hello.', claimIds: [] }] }] },
  { turns: [{ speaker: 'Ada', units: [{ kind: 'connective', text: 15, claimIds: [] }] }] },
  { turns: [{ speaker: 'Ada', units: [{ kind: 'factual', text: 'A finding.', claimIds: null }] }] },
  { turns: [{ speaker: 'Ada', units: [{ kind: 'factual', text: 'A finding.', claimIds: [1] }] }] },
  ...['Nobody', '', 1, null].map(speaker => ({ turns: [{ speaker, units: [] }] })),
])('rejects malformed script Units and speakers outside the Line-up (%#)', async json => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue(reply(json))

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script returned invalid turns:')
  expect(engine.chat).toHaveBeenCalledTimes(2)
})

test.each([
  [{ turns: [{ speaker: 'Sam', units: [] }] }, 'turn 1 must contain at least one Unit'],
  [{ turns: [{ speaker: 'Nobody', units: [{ kind: 'connective', text: 'Hello.', claimIds: [] }] }] }, 'speaker Nobody is not in the Line-up'],
  [{ turns: [{ speaker: 'Ada', units: [{ kind: 'other', text: 'Hello.', claimIds: [] }] }] }, 'turn 1 Unit 1 has an invalid kind'],
])('reports the failed script rule: %s', async (json, message) => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue(reply(json))

  await expect(type.stages[1].run(ctx)).rejects.toThrow(`Deep Dive script returned invalid turns: ${message}`)
  expect(engine.chat).toHaveBeenCalledTimes(2)
})

test('retries malformed script JSON once with the same request and accepts a valid response', async () => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ turns: [{ speaker: 'Nobody', units: [{ kind: 'connective', text: 'Bad speaker.', claimIds: [] }] }] }))
    .mockResolvedValueOnce(reply(conversation(350)))

  await type.stages[1].run(ctx)

  expect(engine.chat).toHaveBeenCalledTimes(4)
  expect(vi.mocked(engine.chat).mock.calls[1][0]).toEqual(vi.mocked(engine.chat).mock.calls[0][0])
})

test('fails after the one malformed script retry', async () => {
  const { type, ctx, engine } = scriptSetup()
  const invalid = { turns: [{ speaker: 'Nobody', units: [{ kind: 'connective', text: 'Bad speaker.', claimIds: [] }] }] }
  vi.mocked(engine.chat).mockResolvedValue(reply(invalid))

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script returned invalid turns: speaker Nobody is not in the Line-up')
  expect(engine.chat).toHaveBeenCalledTimes(2)
  expect(vi.mocked(engine.chat).mock.calls[1][0]).toEqual(vi.mocked(engine.chat).mock.calls[0][0])
})

test.each([1, 2, 3])('guards the 8192-token context on script call %i, including the length retry', async blockedCall => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue(reply(conversation(1)))
  let calls = 0
  vi.mocked(engine.countChatTokens).mockImplementation(async () => ++calls === blockedCall ? 6145 : 5120)

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script section exceeds the 8192-token context')
  expect(engine.countChatTokens).toHaveBeenCalledTimes(blockedCall)
  expect(engine.chat).toHaveBeenCalledTimes(blockedCall - 1)
  for (const [index, [request]] of vi.mocked(engine.chat).mock.calls.entries()) {
    expect(vi.mocked(engine.countChatTokens).mock.calls[index][0]).toEqual(request)
  }
})

test('reduces script output tokens to fit the remaining context, down to no less than 2048', async () => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue(reply(conversation(350)))
  vi.mocked(engine.countChatTokens).mockResolvedValue(5692)

  await type.stages[1].run(ctx)

  expect(engine.countChatTokens).toHaveBeenCalled()
  expect(vi.mocked(engine.chat).mock.calls[0][0].max_tokens).toBe(2500)
})

test('retries a truncated script response once with the same request', async () => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat)
    .mockResolvedValueOnce({ ...reply(conversation(1)), finishReason: 'length' })
    .mockResolvedValueOnce(reply(conversation(350)))

  await type.stages[1].run(ctx)
  expect(engine.chat).toHaveBeenCalledTimes(4)
  expect(vi.mocked(engine.chat).mock.calls[1][0]).toEqual(vi.mocked(engine.chat).mock.calls[0][0])
})

test('fails after the one truncated script retry', async () => {
  const { type, ctx, engine } = scriptSetup()
  vi.mocked(engine.chat).mockResolvedValue({ ...reply(conversation(413)), finishReason: 'length' })

  await expect(type.stages[1].run(ctx)).rejects.toThrow('Deep Dive script response was truncated')
  expect(engine.chat).toHaveBeenCalledTimes(2)
  expect(vi.mocked(engine.chat).mock.calls[1][0]).toEqual(vi.mocked(engine.chat).mock.calls[0][0])
})

test.each(['token counting', 'last response'])('aborting during %s stops script generation', async phase => {
  const { type, ctx, engine, controller } = scriptSetup()
  if (phase === 'token counting') {
    vi.mocked(engine.countChatTokens).mockImplementation(async () => { controller.abort(); return 3500 })
  }
  let calls = 0
  vi.mocked(engine.chat).mockImplementation(async () => {
    if (++calls === 2) controller.abort()
    return reply(conversation(413))
  })

  await expect(type.stages[1].run(ctx)).rejects.toThrow(/abort/i)
  expect(engine.chat).toHaveBeenCalledTimes(phase === 'token counting' ? 0 : 2)
})

test.each([[5, 3, 245], [10, 5, 294], [30, 13, 339]] as const)(
  'writes %i minutes in %i sections with grounding rules before every Host Role', async (minutes, calls, words) => {
    const { type, ctx, engine, input } = scriptSetup(minutes)
    await type.stages[1].run(ctx)

    expect(engine.chat).toHaveBeenCalledTimes(calls)
    for (const [request] of vi.mocked(engine.chat).mock.calls) {
      const prompt = request.messages.map(message => message.content).join('\n')
      expect(prompt).toContain('Factual Units state only what their claims say and list those claim ids.')
      expect(prompt).toContain('Connective Units are short reactions or questions of at most about 15 words that add no information.')
      expect(prompt).toContain('“Wait, how does that work?”, “That’s a big jump.”, “So what changed?”')
      expect(prompt).toContain('Restating or paraphrasing a finding belongs in a factual Unit with claim ids.')
      for (const host of input.lineUp.hosts) {
        expect(prompt).toContain(`Host ${host.slot}, ${host.voiceName}: ${host.roleName}. ${host.roleInstructions}`)
        expect(prompt.indexOf('Factual Units')).toBeLessThan(prompt.indexOf(host.roleInstructions))
        expect(prompt.indexOf('Connective Units')).toBeLessThan(prompt.indexOf(host.roleInstructions))
      }
      expect(prompt).toContain('Voice name')
      expect(prompt).toContain('A Host never says their own name; when addressing someone, use another Host\'s name.')
      expect(prompt).toContain(`targeting ${words} spoken words`)
      expect(prompt).toContain(`at least ${Math.round(words / 45)} turns`)
      expect(prompt).toContain('short turns of one to three sentences that alternate between Hosts')
      expect(prompt).toContain('the other Host reacting or asking before the next fact')
      expect(prompt).toContain('natural, lively conversation with short reactions and questions')
      expect(request).toMatchObject({ temperature: 0.7, max_tokens: 3072,
        response_format: { type: 'json_schema', json_schema: { strict: true, schema: {
          required: ['turns'], properties: { turns: { minItems: 1, items: { required: ['speaker', 'units'], properties: {
            speaker: { type: 'string', enum: ['Ada', 'Sam'] },
            units: { type: 'array', minItems: 1, maxItems: 3, items: { required: ['kind', 'text', 'claimIds'] } },
          } } } },
        } } },
      })
    }
    expect(String(vi.mocked(engine.chat).mock.calls[0][0].messages[0].content)).not.toContain('Welcome to Citadex')
    expect(ctx.reportProgress).toHaveBeenLastCalledWith(1, 'Writing the script')
  },
)

test('the script gives Focus the most time and names the angle at the opening', async () => {
  const { type, ctx, engine, input } = scriptSetup()
  input.focus = 'how the results compare'

  await type.stages[1].run(ctx)

  const prompt = String(vi.mocked(engine.chat).mock.calls[0][0].messages[0].content)
  expect(prompt).toContain('The listener wants the episode to focus on: «how the results compare»')
  expect(prompt).toContain('Give this angle the most time and open by naming it.')
  expect(prompt).toContain('Grounding rules always win over Role instructions.')
  expect(prompt).toContain('A connective Unit never mentions a number, name, method, dataset or anything else from the Sources, and never repeats or presupposes a finding.')
  expect(prompt).toContain('“How does that work?”, “Go on.”, “Why does that matter?”, “Interesting.”, “What did they find?”, “Say more about that.”')
})

test('whitespace-only Focus leaves the script prompt byte-identical', async () => {
  const { type, ctx, engine, input } = scriptSetup()
  input.focus = '  \t  '

  await type.stages[1].run(ctx)

  expect(String(vi.mocked(engine.chat).mock.calls[0][0].messages[0].content)).toBe([
    'Factual Units state only what their claims say and list those claim ids.',
    'Connective Units are short reactions or questions of at most about 15 words that add no information. For example: “Wait, how does that work?”, “That’s a big jump.”, “So what changed?”. Restating or paraphrasing a finding belongs in a factual Unit with claim ids. A connective Unit never mentions a number, name, method, dataset or anything else from the Sources, and never repeats or presupposes a finding. Examples: “How does that work?”, “Go on.”, “Why does that matter?”, “Interesting.”, “What did they find?”, “Say more about that.” Grounding rules always win over Role instructions.',
    'Host 1, Ada: Lead. Explain clearly.',
    'Host 3, Sam: Skeptic. Ask careful questions.',
    'Hosts call each other by Voice name, in a natural, lively conversation with short reactions and questions.',
    'A Host never says their own name; when addressing someone, use another Host\'s name.',
    'Use short turns of one to three sentences that alternate between Hosts, with the other Host reacting or asking before the next fact. Write at least 5 turns; no Host may take two turns in a row.',
    'Do not write a welcome or sign-off; these are added after checking the script.',
    'Write section 1 of 3, targeting 245 spoken words. Return turns for the Line-up as Units.',
    'Claims:\n[{"id":"c1","claim":"Finding 1 is supported."},{"id":"c2","claim":"Finding 2 is supported."},{"id":"c3","claim":"Finding 3 is supported."},{"id":"c4","claim":"Finding 4 is supported."},{"id":"c5","claim":"Finding 5 is supported."}]',
    'Previous turns (continuity only, not evidence):\n[]',
  ].join('\n\n'))
})

test('uses Voice names for script speakers and removes only a Host’s own opening name', async () => {
  const { type, ctx, engine, input } = scriptSetup()
  input.lineUp.hosts[0].voiceName = 'Siren'
  input.lineUp.hosts[1].voiceName = 'Karina'
  const response = (targetWords: number) => ({ turns: Array.from({ length: 10 }, (_, index) => ({
    speaker: index % 2 === 0 ? 'Siren' : 'Karina',
    units: [{ kind: 'connective', text: index === 0 ? 'Siren, how can practitioners use it?' : index === 1 ? 'Siren, how can practitioners use it?' : Array.from({ length: Math.ceil(targetWords / 10) }, () => 'word').join(' '), claimIds: [] }],
  })) })
  vi.mocked(engine.chat).mockImplementation(async request => {
    const targetWords = Number(String(request.messages[0].content).match(/targeting (\d+) spoken words/)?.[1])
    return reply(response(targetWords))
  })

  const result = await type.stages[1].run(ctx)
  const { turns } = ('json' in result ? result.json : null) as { turns: { slot: number; voiceName: string; units: Unit[] }[] }

  expect(turns[0]).toMatchObject({ slot: 1, voiceName: 'Siren' })
  expect(turns[0].units[0].text).toBe('How can practitioners use it?')
  expect(turns[1]).toMatchObject({ slot: 3, voiceName: 'Karina' })
  expect(turns[1].units[0].text).toBe('Siren, how can practitioners use it?')
  const request = vi.mocked(engine.chat).mock.calls[0][0]
  expect(JSON.stringify(request.response_format)).toContain('"speaker":{"type":"string","enum":["Siren","Karina"]}')
})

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
    { name: 'voicing', step: 'Recording the voices' },
    { name: 'assembly', step: 'Putting the episode together' },
    { name: 'save', step: 'Saving the podcast' },
  ])
  expect(await type.stages[0].run(ctx)).toEqual({ json: { groundingEnabled: true, claims: [{
    id: 'c1', sourceId: 'selected', sourceTitle: 'Source selected', location: { type: 'page', number: 3 },
    passageText: 'Results: The inter-\nvention helped 15%.', quote: 'The inter-\nvention helped 15%', claim: 'The intervention helped 15%.',
  }] } })
  expect(ctx.reportProgress).toHaveBeenLastCalledWith(1, 'Reading your Sources')
})

test('the ledger prompt requests content claims and excludes front matter', async () => {
  const { database, type, ctx, engine } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  ctx.input = { ...ctx.input as DeepDiveInput, focus: '   ' }

  await type.stages[0].run(ctx)

  const prompt = String(vi.mocked(engine.chat).mock.calls[0][0].messages[0].content)
  expect(prompt).toBe('List the most important specific findings, methods, data and results only as short self-contained claims, using only these passages; never publication dates, authors, affiliations, correspondence, funding, licences or journal details. Each claim must cite a passage id and an exact contiguous quote from that passage containing every name and number it uses. Return at most 12 claims.\n\nPassages:\n[p1] The rate was 15%.')
  expect(prompt).toContain('findings, methods, data and results only')
  expect(prompt).toContain('never publication dates, authors, affiliations, correspondence, funding, licences or journal details')
})

test('the ledger prompt treats Focus as a preference in the owner\'s words', async () => {
  const { database, type, ctx, engine, input } = setup()
  addSource(database, 'selected')
  addPassage(database, 'selected', 'passage', 'The rate was 15%.')
  input.focus = 'compare the methods'

  await type.stages[0].run(ctx)

  expect(String(vi.mocked(engine.chat).mock.calls[0][0].messages[0].content)).toContain(
    'The listener wants the episode to focus on: «compare the methods». Prefer claims relevant to it; all rules below still apply.',
  )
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
    const passages = String(request.messages[0].content).split('\n\nPassages:\n')[1].split('\n\n')
    batches.push(passages)
    expect(request).toMatchObject({ temperature: 0, max_tokens: 2048,
      response_format: { type: 'json_schema', json_schema: { strict: true, schema: {
        properties: { claims: { maxItems: 12, items: { required: ['passageId', 'claim', 'quote'] } } },
      } } },
    })
    expect(String(request.messages[0].content)).toContain('every name and number')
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
  const script = conversation(350)
  for (const turn of script.turns) turn.units.unshift({ kind: 'factual', text: 'The rate was 15%.', claimIds: ['c1'] })
  vi.mocked(engine.chat)
    .mockResolvedValueOnce(reply({ claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' }] }))
    .mockResolvedValueOnce(reply(structuredClone(script))).mockResolvedValueOnce(reply(structuredClone(script)))
    .mockResolvedValueOnce(reply(structuredClone(script)))
    .mockRejectedValueOnce(new Error('Verifier unavailable'))
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ ...type, stages: type.stages.slice(0, 3) }] })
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
  expect(JSON.parse(savedScript)).toMatchObject({ turns: parsedTurns([...script.turns, ...script.turns, ...script.turns]).map(turn => ({
    slot: turn.slot, voiceName: turn.slot === 1 ? 'Ada' : 'Sam',
    units: [
      factualUnit(expect.any(String)), { kind: 'connective', citations: [] },
    ],
  })) })

  vi.mocked(engine.chat).mockImplementation(async request => reply({
    claims: String(request.messages[0].content).includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }],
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
  expect(grounded.turns).toEqual([{ ...original.turns[0], units: [fixedWelcome, ...original.turns[0].units, fixedSignOff] }])
  expect(grounded.report.units.map(unit => unit.outcome)).toEqual(['shipped', 'shipped', ...Array.from({ length: 58 }, () => 'cut')])
  expect(grounded.report.cuts).toEqual(original.turns.slice(1).flatMap(turn => turn.units.map(unit => unit.id)))
  expect(grounded.report.passedAfterRepair).toEqual([])
  expect(engine.chat).toHaveBeenCalledTimes(7)
  expect(vi.mocked(engine.chat).mock.calls.map(([request]) => request.response_format?.json_schema.name)).toEqual([
    'claim_ledger', 'deep_dive_script', 'deep_dive_script', 'deep_dive_script', 'grounding_verdict', 'grounding_verdict', 'grounding_verdict',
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
  await expect(type.stages[0].run(ctx)).resolves.toEqual({ json: { groundingEnabled: true, claims: [{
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
