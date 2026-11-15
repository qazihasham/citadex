import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createWorkspace } from './workspace'
import { EngineScheduler, type Engine } from './engine-scheduler'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'
import { createChat } from './chat'
import { createLibrary } from './library'
import type { RetrievalRequest, RetrievedPassage } from './retrieval'
import { createRetriever } from './retrieval'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-chat-'))
  const path = join(directory, 'chat.db')
  const database = openDatabase(path)
  database.run("UPDATE settings SET value = '1' WHERE key = 'grounding.enabled'")
  cleanups.push(() => rmSync(directory, { recursive: true }), () => database.close())
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const conversation = workspace.createChat(notebook.id)
  const scheduler = new EngineScheduler()
  const engine: Engine & { chat(request: LlamaChatRequest): Promise<LlamaChatResponse> } = {
    id: 'fake-llm', device: 'gpu', isRunning: () => true,
    start: async () => {}, stop: async () => {},
    chat: vi.fn(async () => { throw new Error('Unexpected LLM call') }),
  }
  const retrieve = vi.fn<(request: RetrievalRequest) => Promise<RetrievedPassage[]>>().mockResolvedValue([])
  const events: unknown[] = []
  const chat = createChat(database, { workspace, scheduler, engine, retrieve, onProgress: event => events.push(event) })
  return { database, path, workspace, notebook, conversation, scheduler, engine, retrieve, events, chat }
}

test('a Chat with no selected Sources stores a connective answer without retrieval or an LLM call', async () => {
  const { chat, conversation, workspace, notebook, retrieve, engine, events } = setup()
  const answer = await chat.ask(conversation.id, '  What can we discuss?  ')
  expect(answer).toMatchObject({ role: 'assistant', text: 'No Sources are selected.', units: [
    { kind: 'connective', text: 'No Sources are selected.', citations: [] },
  ], cutUnits: [], report: { cuts: [], passedAfterRepair: [] } })
  expect(chat.messages(conversation.id)).toMatchObject([
    { role: 'user', text: 'What can we discuss?' }, answer,
  ])
  expect(workspace.listChats(notebook.id)[0].title).toBe('What can we discuss?')
  expect(retrieve).not.toHaveBeenCalled()
  expect(engine.chat).not.toHaveBeenCalled()
  expect(events).toEqual([{ chatId: conversation.id, type: 'finding' }, { chatId: conversation.id, type: 'done' }])
})

function addSource(database: AppDatabase, notebookId: string, id: string, state = 'ready') {
  database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id, id, `${id}.pdf`, `${id}.pdf`, 'pdf', `Source ${id}`, state, '2026-11-09')
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebookId, id)
}

function reply(json: unknown, responseText = ''): LlamaChatResponse {
  return { json, responseText, reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
}

test('a question matching a Figure description cites its caption and preserves figureId in answers and Notes', async () => {
  const app = setup()
  addSource(app.database, app.notebook.id, 'selected')
  app.workspace.setChatSourceSelection(app.conversation.id, ['selected'])
  app.database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('caption', 'selected', 'page', 7, 'Figure (page 7): Training used mean squared error.', 'figure-caption', 'figure-7')")
  app.database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('description', 'selected', 'page', 7, 'Figure (page 7), described: Orange loss curves decrease.', 'figure-description', 'figure-7')")
  const retriever = createRetriever(app.database, { embed: async texts => texts.map(text => [text.includes('Orange') || text.includes('orange') ? 1 : -1, ...Array<number>(767).fill(0)]) })
  await retriever.indexSource('selected')
  const retrieved = await retriever.retrieve({ notebookId: app.notebook.id, sourceIds: ['selected'], query: 'orange loss curves', limit: 1 })
  expect(retrieved).toMatchObject([{ kind: 'figure-description', figureId: 'figure-7' }])
  vi.mocked(app.engine.chat).mockImplementation(async request => {
    if (request.response_format?.json_schema.name === 'cited_answer') {
      const prompt = String(request.messages[0].content)
      const [passages, hints] = prompt.split('Figure hints (do not cite)')
      expect(passages).toContain('[p1] Figure (page 7): Training used mean squared error.')
      expect(passages).not.toContain('Orange loss curves')
      expect(hints).toContain('Orange loss curves decrease.')
      expect(hints).not.toMatch(/\[p\d+\]/)
      return reply({ units: [{ kind: 'factual', text: 'Training used mean squared error.', citations: [{ passageId: 'p1', quote: 'Training used mean squared error.' }] }] })
    }
    return reply({ claims: [{ claim: 'Training used mean squared error.', status: 'stated' }], reason: 'Checked' })
  })
  const chat = createChat(app.database, { ...app, retrieve: request => retriever.retrieve({ ...request, limit: 1 }) })
  const answer = await chat.ask(app.conversation.id, 'What objective produced the orange loss curves?')
  expect(answer.units[0].citations).toMatchObject([{ figureId: 'figure-7', quote: 'Training used mean squared error.' }])
  expect(chat.messages(app.conversation.id)[1]).toEqual(answer)
  const note = app.workspace.saveAnswerToNewNote(answer.id)
  const citationId = note.markdown.match(/\[\[cite:([^\]]+)\]\]/)![1]
  expect(app.workspace.noteCitation(citationId)).toMatchObject({ figureId: 'figure-7', quote: 'Training used mean squared error.' })
  const otherNote = app.workspace.createNote(app.notebook.id)
  app.workspace.appendAnswerToNote(answer.id, otherNote.id)
  const appendedId = app.workspace.getNote(otherNote.id)!.markdown.match(/\[\[cite:([^\]]+)\]\]/)![1]
  expect(app.workspace.noteCitation(appendedId)?.figureId).toBe('figure-7')
})

test('Chat keeps unsupported draft Units and Citations without verification calls when grounding is off', async () => {
  const { database, notebook, conversation, workspace, retrieve, engine, chat } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  addSource(database, notebook.id, 'selected')
  workspace.setChatSourceSelection(conversation.id, ['selected'])
  retrieve.mockResolvedValue([{ sourceId: 'selected', location: { type: 'page', number: 1 }, text: 'The study enrolled 15 people.' }])
  vi.mocked(engine.chat).mockResolvedValue(reply({ units: [
    { kind: 'factual', text: 'The study enrolled 150 people.', citations: [{ passageId: 'p1', quote: 'The study enrolled 15 people.' }] },
    { kind: 'connective', text: 'That result supports the intervention.', citations: [] },
  ] }))

  const answer = await chat.ask(conversation.id, 'How many people enrolled?')
  expect(answer.units.map(unit => unit.text)).toEqual(['The study enrolled 150 people.', 'That result supports the intervention.'])
  expect(answer.units[0].citations).toMatchObject([{ quote: 'The study enrolled 15 people.' }])
  expect(answer.report).toMatchObject({ checked: false, cuts: [], units: [
    { outcome: 'shipped', attempts: [], repairs: [] }, { outcome: 'shipped', attempts: [], repairs: [] },
  ] })
  expect(engine.chat).toHaveBeenCalledTimes(1)
})

test('joining an identical Library Source preserves earlier Chat citation links', async () => {
  const { database, path, chat, conversation, workspace, notebook, retrieve, engine } = setup()
  const file = join(dirname(path), 'study.pdf')
  writeFileSync(file, 'identical PDF bytes')
  const library = createLibrary(database, {
    workspace, storageRoot: join(dirname(path), 'storage'),
    parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, {
      parserTitle: 'Study', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'The rate was 15%.' }],
    }) } },
  })
  const notebookOnly = (await library.import(notebook.id, [file], { notebookOnly: true }))[0].source!
  retrieve.mockResolvedValue([{ sourceId: notebookOnly.id, location: { type: 'page', number: 1 }, text: 'The rate was 15%.' }])
  vi.mocked(engine.chat).mockImplementation(async request => request.response_format?.json_schema.name === 'cited_answer'
    ? reply({ units: [{ kind: 'factual', text: 'The rate was 15%.', citations: [{ passageId: 'p1', quote: 'The rate was 15%.' }] }] })
    : reply({ claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Checked' }))
  await chat.ask(conversation.id, 'What was the rate?')
  const librarySource = (await library.import(notebook.id, [file]))[0].source!

  library.addToLibrary(notebookOnly.id)

  const citation = chat.messages(conversation.id)[1].units[0].citations[0]
  expect(citation).toMatchObject({ sourceId: librarySource.id, sourceTitle: 'Study', quote: 'The rate was 15%.' })
  expect(library.viewerSource(citation.sourceId)).toMatchObject({ kind: 'pdf', url: `citadex-media://sources/${librarySource.id}` })
})

test('selected Ready Sources produce checked Units and durable Citations with step events', async () => {
  const { database, path, chat, conversation, workspace, notebook, retrieve, engine, events } = setup()
  addSource(database, notebook.id, 'selected')
  addSource(database, notebook.id, 'unselected')
  addSource(database, notebook.id, 'reading', 'reading')
  workspace.setChatSourceSelection(conversation.id, ['selected', 'reading'])
  retrieve.mockResolvedValue([{ sourceId: 'selected', location: { type: 'slide', number: 3 }, text: 'The rate was 15% after training.' }])
  vi.mocked(engine.chat).mockImplementation(async request => {
    if (request.response_format?.json_schema.name === 'cited_answer') {
      expect(request.messages).toHaveLength(1)
      expect(String(request.messages[0].content)).toContain('[p1] The rate was 15% after training.')
      expect(String(request.messages[0].content)).toContain('Each cited quote must contain every proper name and number')
      expect(String(request.messages[0].content)).toContain('do not restate a claim in another Unit')
      return reply({ units: [
        { kind: 'factual', text: 'The rate was 15%.', citations: [{ passageId: 'p1', quote: 'The rate was 15%' }] },
        { kind: 'connective', text: 'Shall we continue?', citations: [] },
      ] })
    }
    return reply({ claims: String(request.messages[0].content).includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Checked' })
  })
  const answer = await chat.ask(conversation.id, 'What was the rate?')
  expect(retrieve).toHaveBeenCalledWith({ notebookId: notebook.id, sourceIds: ['selected'], query: 'What was the rate?', limit: 10 })
  expect(events).toEqual([
    { chatId: conversation.id, type: 'finding' }, { chatId: conversation.id, type: 'writing' },
    { chatId: conversation.id, type: 'checking', count: 2 }, { chatId: conversation.id, type: 'done' },
  ])
  expect(answer).toMatchObject({ text: 'The rate was 15%. Shall we continue?', cutUnits: [], report: { cuts: [], units: [
    { outcome: 'shipped', repairs: [] }, { outcome: 'shipped', repairs: [] },
  ] }, units: [
    { kind: 'factual', text: 'The rate was 15%.', citations: [{ sourceId: 'selected', sourceTitle: 'Source selected', location: { type: 'slide', number: 3 },
      passage: { page: 3, text: 'The rate was 15% after training.' }, quote: 'The rate was 15%' }] },
    { kind: 'connective', text: 'Shall we continue?', citations: [] },
  ] })
  database.run('DELETE FROM sources WHERE id = ?', 'selected')
  const reopened = openDatabase(path)
  try {
    const reader = createChat(reopened, { workspace, scheduler: new EngineScheduler(), engine, retrieve })
    expect(reader.messages(conversation.id)[1]).toEqual(answer)
  } finally { reopened.close() }
})

test('stores a connective when every factual Unit is cut and keeps the cut note', async () => {
  const { database, chat, conversation, workspace, notebook, retrieve, engine } = setup()
  addSource(database, notebook.id, 'selected')
  workspace.setChatSourceSelection(conversation.id, ['selected'])
  retrieve.mockResolvedValue([{ sourceId: 'selected', location: { type: 'page', number: 1 }, text: 'The study evaluated seven prompting strategies.' }])
  vi.mocked(engine.chat).mockImplementation(async request => {
    if (request.response_format?.json_schema.name === 'cited_answer') return reply({ units: [
      { kind: 'factual', text: 'HybridSense evaluated seven prompting strategies.', citations: [{ passageId: 'p1', quote: 'The study evaluated seven prompting strategies.' }] },
    ] })
    if (request.response_format?.json_schema.name === 'grounding_verdict') {
      return reply({ claims: [{ claim: 'HybridSense evaluated seven prompting strategies.', status: 'not stated' }], reason: 'HybridSense is not named in the quote.' })
    }
    return reply(undefined, 'The study evaluated seven prompting strategies.')
  })
  const answer = await chat.ask(conversation.id, 'Which LLMs did HybridSense test?')
  expect(answer.text).toBe("I couldn't find support for an answer in your selected Sources.")
  expect(answer.units).toMatchObject([{ kind: 'connective', text: "I couldn't find support for an answer in your selected Sources.", citations: [] }])
  expect(answer.cutUnits).toHaveLength(1)
  expect(answer.report).toMatchObject({ cuts: [answer.cutUnits[0].id] })
  expect(chat.messages(conversation.id)[1]).toEqual(answer)
})

test('a busy GPU emits waiting before writing starts', async () => {
  const { database, chat, conversation, workspace, notebook, retrieve, engine, scheduler, events } = setup()
  addSource(database, notebook.id, 'selected')
  workspace.setChatSourceSelection(conversation.id, ['selected'])
  retrieve.mockResolvedValue([])
  vi.mocked(engine.chat).mockResolvedValue(reply({ units: [] }))
  let release!: () => void
  const busy = scheduler.run({ engine: { ...engine, id: 'podcast' }, execute: () => new Promise<void>(resolve => { release = resolve }) })
  const pending = chat.ask(conversation.id, 'What was found?')
  await vi.waitFor(() => expect(events).toContainEqual({ chatId: conversation.id, type: 'waiting', message: 'Waiting for the podcast to finish its current step' }))
  expect(engine.chat).not.toHaveBeenCalled()
  const beforeRelease = [...events]
  release()
  await busy
  await pending
  expect(beforeRelease).toEqual([
    { chatId: conversation.id, type: 'finding' },
    { chatId: conversation.id, type: 'waiting', message: 'Waiting for the podcast to finish its current step' },
  ])
  expect(events).toEqual([...beforeRelease, { chatId: conversation.id, type: 'writing' },
    { chatId: conversation.id, type: 'checking', count: 0 }, { chatId: conversation.id, type: 'done' }])
})

test('unmatched and unknown Citations are dropped; Units are repaired at most twice then cut', async () => {
  const { database, chat, conversation, workspace, notebook, retrieve, engine } = setup()
  addSource(database, notebook.id, 'selected')
  workspace.setChatSourceSelection(conversation.id, ['selected'])
  retrieve.mockResolvedValue([{ sourceId: 'selected', location: { type: 'sheet', number: 2 }, text: 'The inter-\nvention helped 15%.' }])
  const evidence: string[] = []
  vi.mocked(engine.chat).mockImplementation(async request => {
    if (request.response_format?.json_schema.name === 'cited_answer') return reply({ units: [
      { kind: 'factual', text: 'The intervention helped 15%.', citations: [{ passageId: 'p1', quote: 'the intervention helped 15%' }, { passageId: 'p1', quote: 'made up' }] },
      { kind: 'factual', text: 'The intervention helped 90%.', citations: [{ passageId: 'p1', quote: 'helped 90%' }] },
      { kind: 'factual', text: 'The intervention helped 60%.', citations: [{ passageId: 'missing', quote: 'helped 15%' }] },
    ] })
    evidence.push(String(request.messages[0].content))
    if (!request.response_format) return reply(undefined, 'The intervention helped 15%.')
    return reply({ claims: [{ claim: 'helped', status: 'stated' }], reason: 'Supported' })
  })
  const answer = await chat.ask(conversation.id, 'Did the intervention help?')
  expect(answer.units).toMatchObject([{ citations: [{ quote: 'The inter-\nvention helped 15%', location: { type: 'sheet', number: 2 } }] }])
  expect(answer.units[0].citations).toHaveLength(1)
  expect(answer.cutUnits).toMatchObject([
    { text: 'The intervention helped 90%.', citations: [] }, { text: 'The intervention helped 60%.', citations: [] },
  ])
  expect(answer.report).toMatchObject({ cuts: answer.cutUnits.map(unit => unit.id), units: [
    { outcome: 'shipped', repairs: [] },
    { outcome: 'cut', repairs: [{ to: 'The intervention helped 15%.' }, { to: 'The intervention helped 15%.' }], attempts: [
      { checks: expect.arrayContaining([{ check: 'citations', passed: false, issues: ['Factual Units must cite at least one Source and Passage.'] }]) },
      expect.anything(), expect.anything(),
    ] },
    { outcome: 'cut', repairs: [expect.anything(), expect.anything()] },
  ] })
  expect(evidence.every(prompt => !prompt.includes('made up') && !prompt.includes('[1] helped 90%'))).toBe(true)
  expect(chat.messages(conversation.id)[1]).toEqual(answer)
})

test.each([
  ['malformed', reply({ units: [{ kind: 'factual', text: 'Uncited', citations: null }] })],
  ['truncated', { ...reply({ units: [] }), finishReason: 'length' }],
  ['not JSON', reply(undefined)],
])('a %s writer response fails without storing an unchecked answer', async (_label, response) => {
  const { database, chat, conversation, workspace, notebook, engine, events } = setup()
  addSource(database, notebook.id, 'selected')
  workspace.setChatSourceSelection(conversation.id, ['selected'])
  vi.mocked(engine.chat).mockResolvedValue(response)
  await expect(chat.ask(conversation.id, 'What happened?')).rejects.toThrow(/Writer/)
  expect(chat.messages(conversation.id)).toEqual([])
  expect(events.at(-1)).toMatchObject({ chatId: conversation.id, type: 'failed', message: expect.any(String) })
})
