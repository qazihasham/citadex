import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createLibrary, type Library, type LibraryParser } from './library'
import { createRetriever } from './retrieval'
import { createChat } from './chat'
import { EngineScheduler, type Engine } from './engine-scheduler'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-note-source-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const embed = vi.fn(async (texts: string[]) => texts.map(() => Array.from({ length: 768 }, (_, i) => i === 0 ? 1 : 0)))
  const retriever = createRetriever(database, { embed })
  const workspace = createWorkspace(database, undefined, undefined, () => library)
  const parser = { readBatch: vi.fn<LibraryParser['readBatch']>(async (items, onResult) => {
    for (const item of items) onResult(item.id, { parserTitle: 'Study', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 4, text: 'The rate was 15%.' }] })
  }) }
  const library: Library = createLibrary(database, { workspace, storageRoot: directory, parser, retriever, pdfMetadataReader: async () => ({ pageTexts: [] }) })
  const notebook = workspace.create('Research')
  return { directory, database, workspace, library, notebook, retriever, embed, parser }
}

test('turning a Note into a Source stores Markdown without Docling and marks Library and Notebook rows', async () => {
  const { directory, workspace, library, notebook, parser, embed } = setup()
  const file = join(directory, 'study.pdf')
  writeFileSync(file, 'paper bytes')
  const paper = (await library.import(notebook.id, [file]))[0].source!
  const note = workspace.createNote(notebook.id)
  workspace.renameNote(note.id, 'My synthesis')
  workspace.saveNote(note.id, '# Finding\n\nThe rate was 15%.')
  expect(workspace.noteSource(note.id)).toBeNull()
  const source = await workspace.turnNoteIntoSource(note.id)
  expect(source).toMatchObject({ type: 'note', title: 'My synthesis', notebookOnly: false, yourNote: true, state: 'ready' })
  expect(source.storedPath).toMatch(/\.md$/)
  expect(readFileSync(source.storedPath, 'utf8')).toBe('# Finding\n\nThe rate was 15%.')
  expect(workspace.noteSource(note.id)).toEqual(source)
  expect(await workspace.turnNoteIntoSource(note.id)).toEqual(source)
  expect(library.listLibrary({})).toEqual(expect.arrayContaining([expect.objectContaining({ id: source.id, yourNote: true }), expect.objectContaining({ id: paper.id, yourNote: false })]))
  expect(library.listNotebookSources(notebook.id)).toEqual(expect.arrayContaining([expect.objectContaining({ id: source.id, yourNote: true })]))
  expect(parser.readBatch).toHaveBeenCalledTimes(1)
  expect(embed).toHaveBeenCalledWith(['# Finding\n\nThe rate was 15%.'], 'document')
})

function answerChat(context: ReturnType<typeof setup>) {
  const engine: Engine & { chat(request: LlamaChatRequest): Promise<LlamaChatResponse> } = {
    id: 'fake', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {},
    chat: async request => ({
      json: request.response_format?.json_schema.name === 'cited_answer'
        ? { units: [{ kind: 'factual', text: 'The rate was 15%.', citations: [{ passageId: 'p1', quote: 'The rate was 15%.' }] }] }
        : { claims: [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Checked' },
      responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null,
    }),
  }
  return createChat(context.database, { workspace: context.workspace, scheduler: new EngineScheduler(), engine, retrieve: context.retriever.retrieve })
}

test('snapshot numbers repeated citation markers once and appends the stored References', async () => {
  const context = setup()
  const { directory, workspace, library, notebook } = context
  const file = join(directory, 'study.pdf')
  writeFileSync(file, 'paper bytes')
  await library.import(notebook.id, [file])
  const conversation = workspace.createChat(notebook.id)
  const answer = await answerChat(context).ask(conversation.id, 'What was the rate?')
  const note = workspace.saveAnswerToNewNote(answer.id)
  const marker = note.markdown.match(/\[\[cite:[^\]]+\]\]/)![0]
  workspace.saveNote(note.id, `My finding ${marker}. Again ${marker}.`)
  const source = await workspace.turnNoteIntoSource(note.id)
  expect(readFileSync(source.storedPath, 'utf8')).toBe('My finding [1]. Again [1].\n\n## References\n\n[1] Study, p. 4: “The rate was 15%.”')
})

test('Note edits stay separate until Update Source replaces bounded passages and preserves links and ticks', async () => {
  const { workspace, library, notebook, retriever, embed } = setup()
  const note = workspace.createNote(notebook.id)
  workspace.saveNote(note.id, 'Original snapshot.')
  const conversation = workspace.createChat(notebook.id)
  const source = await workspace.turnNoteIntoSource(note.id)
  const other = workspace.create('Other')
  library.addToNotebook(other.id, source.id)
  expect(workspace.chatSourceSelection(conversation.id)).toEqual([source.id])
  workspace.setChatSourceSelection(conversation.id, [])
  workspace.setStudioSourceSelection(notebook.id, [])
  const markdown = `Updated snapshot.\n\n${Array.from({ length: 501 }, () => 'evidence').join(' ')}\n\nFinal paragraph.`
  workspace.saveNote(note.id, markdown)
  workspace.renameNote(note.id, 'Updated title')
  expect(readFileSync(source.storedPath, 'utf8')).toBe('Original snapshot.')
  expect((await retriever.retrieve({ notebookId: notebook.id, sourceIds: [source.id], query: 'Original', limit: 10 })).map(p => p.text)).toEqual(['Original snapshot.'])
  const updated = await workspace.updateNoteSource(note.id)
  expect(updated).toMatchObject({ id: source.id, storedPath: source.storedPath, title: 'Updated title', state: 'ready' })
  expect(readFileSync(source.storedPath, 'utf8')).toBe(markdown)
  expect(library.sourceUsage(source.id).notebooks.map(n => n.id).sort()).toEqual([notebook.id, other.id].sort())
  expect(workspace.chatSourceSelection(conversation.id)).toEqual([])
  expect(workspace.studioSourceSelection(notebook.id)).toEqual([])
  const passages = await retriever.retrieve({ notebookId: notebook.id, sourceIds: [source.id], query: 'evidence', limit: 10 })
  expect(passages.length).toBeGreaterThan(1)
  expect(passages.every(p => p.location.type === 'document' && p.location.number === 1 && p.text.split(/\s+/).length <= 250)).toBe(true)
  expect(passages.some(p => p.text.includes('Original'))).toBe(false)
  expect(embed).toHaveBeenLastCalledWith(['evidence'], 'query')
})

test('Your note survives grounding, stored Chat citations, the Verification report and saved Note citations', async () => {
  const context = setup()
  const { directory, workspace, notebook } = context
  const note = workspace.createNote(notebook.id)
  workspace.saveNote(note.id, 'The rate was 15%.')
  const source = await workspace.turnNoteIntoSource(note.id)
  const conversation = workspace.createChat(notebook.id)
  const chat = answerChat(context)
  const answer = await chat.ask(conversation.id, 'What was the rate?')
  expect(answer.units[0].citations[0]).toMatchObject({ sourceId: source.id, yourNote: true })
  expect(answer.report?.units[0]).toMatchObject({ outcome: 'shipped', original: { citations: [{ yourNote: true }] } })
  const saved = workspace.saveAnswerToNewNote(answer.id)
  const citationId = saved.markdown.match(/\[\[cite:([^\]]+)\]\]/)![1]
  expect(workspace.noteCitation(citationId)).toMatchObject({ sourceId: source.id, yourNote: true })
  const appended = workspace.createNote(notebook.id)
  const appendedMarkdown = workspace.appendAnswerToNote(answer.id, appended.id).markdown
  const appendedId = appendedMarkdown.match(/\[\[cite:([^\]]+)\]\]/)![1]
  expect(workspace.noteCitation(appendedId)).toMatchObject({ yourNote: true })
  workspace.deleteNote(note.id)
  workspace.deleteForever(note.id)
  const reopened = openDatabase(join(directory, 'citadex.db'))
  try {
    const reader = createWorkspace(reopened)
    const messages = createChat(reopened, { workspace: reader, scheduler: new EngineScheduler(), engine: {} as never, retrieve: async () => [] }).messages(conversation.id)
    expect(messages[1]).toEqual(answer)
    expect(reader.noteCitation(citationId)).toMatchObject({ yourNote: true })
  } finally { reopened.close() }
})
