import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'
import { createSettings } from './settings'
import { createRetriever } from './retrieval'
import { createChat } from './chat'
import { EngineScheduler } from './engine-scheduler'

let directory: string
let database: ReturnType<typeof openDatabase>
let workspace: ReturnType<typeof createWorkspace>
let library: ReturnType<typeof createLibrary>
let currentTime: Date

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-library-trash-'))
  database = openDatabase(join(directory, 'citadex.db'))
  createSettings(database).set('storage.root', join(directory, 'storage'))
  let id = 0
  currentTime = new Date('2026-11-01T00:00:00Z')
  workspace = createWorkspace(database, () => `item-${++id}`, () => currentTime)
  library = createLibrary(database, {
    workspace, storageRoot: join(directory, 'storage'), now: () => currentTime,
    parser: { async readBatch(items, onResult) {
      for (const item of items) onResult(item.id, {
        parserTitle: 'Research', propertyTitle: null,
        passages: [{ locationType: 'document', locationNumber: 1, text: 'Evidence from research.' }],
      })
    } },
  })
})

afterEach(() => {
  database.close()
  rmSync(directory, { recursive: true, force: true })
})

async function importSource(notebookId: string, notebookOnly = false) {
  const path = join(directory, 'research.docx')
  writeFileSync(path, 'research')
  const [outcome] = await library.import(notebookId, [path], { notebookOnly })
  return outcome.source!
}

test('deleting and restoring a Library Source preserves its Notebook links and exact Source selections', async () => {
  const first = workspace.create('Alpha')
  const second = workspace.create('Beta')
  const source = await importSource(first.id)
  library.addToNotebook(second.id, source.id)
  const ticked = workspace.createChat(first.id)
  const unticked = workspace.createChat(first.id)
  const other = workspace.createChat(second.id)
  workspace.setChatSourceSelection(unticked.id, [])
  workspace.setStudioSourceSelection(first.id, [])

  library.deleteFromLibrary(source.id)

  expect(workspace.trash()).toMatchObject([{ id: source.id, kind: 'Source', title: 'Research', parentNotebookId: null }])
  expect(library.listNotebookSources(first.id)).toEqual([])
  expect(library.listNotebookSources(second.id)).toEqual([])
  expect(workspace.chatSourceSelection(ticked.id)).toEqual([])
  expect(existsSync(source.storedPath)).toBe(true)
  const createdWhileTrashed = workspace.createChat(first.id)

  expect(workspace.restoreTrashItem(source.id)?.id).toBe(first.id)
  expect(library.listNotebookSources(first.id).map(item => item.id)).toEqual([source.id])
  expect(library.listNotebookSources(second.id).map(item => item.id)).toEqual([source.id])
  expect(workspace.chatSourceSelection(ticked.id)).toEqual([source.id])
  expect(workspace.chatSourceSelection(unticked.id)).toEqual([])
  expect(workspace.chatSourceSelection(other.id)).toEqual([source.id])
  expect(workspace.chatSourceSelection(createdWhileTrashed.id)).toEqual([])
  expect(workspace.studioSourceSelection(first.id)).toEqual([])
  expect(workspace.studioSourceSelection(second.id)).toEqual([source.id])
  expect(workspace.trash()).toEqual([])
})

test('bulk Library actions copy and delete Sources atomically while preserving individual Trash entries', async () => {
  const alpha = workspace.create('Alpha')
  const beta = workspace.create('Beta')
  const first = await importSource(alpha.id)
  writeFileSync(join(directory, 'second.docx'), 'second')
  const [secondOutcome] = await library.import(alpha.id, [join(directory, 'second.docx')])
  const second = secondOutcome.source!
  const alphaChat = workspace.createChat(alpha.id)
  const betaChat = workspace.createChat(beta.id)

  library.copyManyToNotebooks([first.id, second.id], [alpha.id, beta.id, beta.id])
  expect(library.listNotebookSources(beta.id).map(source => source.id).sort()).toEqual([first.id, second.id].sort())
  expect(workspace.chatSourceSelection(alphaChat.id).sort()).toEqual([first.id, second.id].sort())
  expect(workspace.chatSourceSelection(betaChat.id).sort()).toEqual([first.id, second.id].sort())
  library.copyManyToNotebooks([first.id], [beta.id])

  expect(library.usageOfMany([first.id, second.id])).toEqual({
    sourceCount: 2,
    notebooks: [{ id: alpha.id, title: 'Alpha' }, { id: beta.id, title: 'Beta' }],
  })
  library.deleteManyFromLibrary([first.id, second.id])
  expect(workspace.trash().filter(item => item.kind === 'Source').map(item => item.id).sort()).toEqual([first.id, second.id].sort())
  expect(library.listNotebookSources(alpha.id)).toEqual([])
  workspace.restoreTrashItem(first.id)
  expect(library.listNotebookSources(alpha.id).map(source => source.id)).toEqual([first.id])
  expect(library.listNotebookSources(beta.id).map(source => source.id)).toEqual([first.id])
  expect(workspace.trash().map(item => item.id)).toContain(second.id)

  writeFileSync(join(directory, 'private.pdf'), 'private source')
  const [privateOutcome] = await library.import(alpha.id, [join(directory, 'private.pdf')], { notebookOnly: true })
  expect(() => library.copyManyToNotebooks([privateOutcome.source!.id], [beta.id])).toThrow('Notebook-only Sources')
})

test('bulk Library actions roll back when a later Source id is unknown', async () => {
  const notebook = workspace.create('Alpha')
  const source = await importSource(notebook.id)
  expect(() => library.copyManyToNotebooks([source.id, 'missing'], [workspace.create('Beta').id])).toThrow('Source not found')
  expect(library.listNotebookSources('item-2')).toEqual([])
  expect(() => library.deleteManyFromLibrary([source.id, 'missing'])).toThrow('Source not found')
  expect(library.listNotebookSources(notebook.id).map(item => item.id)).toEqual([source.id])
  expect(workspace.trash()).toEqual([])
})

test('Source usage lists only active Notebooks sorted by title', async () => {
  const beta = workspace.create('Beta')
  const alpha = workspace.create('Alpha')
  const trashed = workspace.create('Trashed')
  const source = await importSource(beta.id)
  library.addToNotebook(alpha.id, source.id)
  library.addToNotebook(trashed.id, source.id)
  workspace.deleteNotebook(trashed.id)

  expect(library.sourceUsage(source.id)).toEqual({ notebooks: [
    { id: alpha.id, title: 'Alpha' }, { id: beta.id, title: 'Beta' },
  ] })
  expect(() => library.sourceUsage('missing')).toThrow('Source not found')
})

test.each(['Trash', 'deleted forever'])('restoring skips a Notebook in %s and keeps the remaining link', async state => {
  const removed = workspace.create('Removed')
  const remaining = workspace.create('Remaining')
  const source = await importSource(removed.id)
  library.addToNotebook(remaining.id, source.id)
  library.deleteFromLibrary(source.id)
  workspace.deleteNotebook(removed.id)
  if (state === 'deleted forever') workspace.deleteForever(removed.id)

  expect(workspace.restoreTrashItem(source.id)?.id).toBe(remaining.id)
  expect(library.listNotebookSources(removed.id)).toEqual([])
  expect(library.listNotebookSources(remaining.id).map(item => item.id)).toEqual([source.id])
  if (state === 'Trash') {
    workspace.restoreTrashItem(removed.id)
    library.deleteFromLibrary(source.id)
    workspace.restoreTrashItem(source.id)
    expect(library.listNotebookSources(removed.id)).toEqual([])
  }
})

test('restoring with no Notebooks left returns null and keeps the Source in the Library', async () => {
  const notebook = workspace.create('Removed')
  const source = await importSource(notebook.id)
  library.deleteFromLibrary(source.id)
  workspace.deleteNotebook(notebook.id)
  workspace.deleteForever(notebook.id)

  expect(workspace.restoreTrashItem(source.id)).toBeNull()
  expect(library.listLibrary({ inNoNotebook: true }).map(item => item.id)).toEqual([source.id])
})

test('trashed Sources are absent from Library listings and searches', async () => {
  const notebook = workspace.create('Research')
  const source = await importSource(notebook.id)
  library.deleteFromLibrary(source.id)

  expect(library.listLibrary({})).toEqual([])
  expect(library.listLibrary({ query: 'Research', inNoNotebook: true })).toEqual([])
  expect(library.searchLibrary(notebook.id, 'Research')).toEqual([])
})

test('Remove from Notebook reports an orphan only when no active Notebook links remain', async () => {
  const first = workspace.create('First')
  const second = workspace.create('Second')
  const trashed = workspace.create('Trashed')
  const source = await importSource(first.id)
  library.addToNotebook(second.id, source.id)
  library.addToNotebook(trashed.id, source.id)
  workspace.deleteNotebook(trashed.id)

  expect(library.removeFromNotebook(first.id, source.id)).toEqual({ orphaned: false })
  expect(library.removeFromNotebook(second.id, source.id)).toEqual({ orphaned: true })
  expect(library.listLibrary({ inNoNotebook: true }).map(item => item.id)).toEqual([source.id])
  expect(workspace.trash().map(item => item.kind)).toEqual(['Notebook'])
})

test.each(['deleteForever', 'purgeExpired', 'emptyTrash'] as const)('%s removes a Library copy while preserving the original file', async method => {
  const notebook = workspace.create('Research')
  const source = await importSource(notebook.id)
  const conversation = workspace.createChat(notebook.id)
  database.run("INSERT INTO chat_messages (id, chat_id, role, text, created) VALUES ('answer', ?, 'assistant', 'Evidence', 'now')", conversation.id)
  database.run("INSERT INTO answer_units (id, message_id, sort_order, kind, text) VALUES ('unit', 'answer', 0, 'factual', 'Evidence')")
  database.run(`INSERT INTO answer_citations (unit_id, sort_order, source_id, source_title, location_type, location_number, passage_text, quote)
    VALUES ('unit', 0, ?, 'Research', 'document', 1, 'Evidence from research.', 'Evidence')`, source.id)
  const chat = createChat(database, {
    workspace, scheduler: new EngineScheduler(), retrieve: async () => [],
    engine: { id: 'fake', device: 'cpu', isRunning: () => true, start: async () => {}, stop: async () => {},
      chat: async () => { throw new Error('Unexpected LLM call') } },
  })
  const oldAnswers = chat.messages(conversation.id)
  const retriever = createRetriever(database, { embed: async texts => texts.map(() => [1, ...Array<number>(767).fill(0)]) })
  await retriever.indexSource(source.id)
  const request = { notebookId: notebook.id, sourceIds: [source.id], query: 'Evidence', limit: 5 }
  expect(await retriever.retrieve(request)).toHaveLength(1)
  library.deleteFromLibrary(source.id)
  expect(await retriever.retrieve(request)).toEqual([])
  currentTime = new Date('2026-12-02T00:00:00Z')

  if (method === 'deleteForever') workspace.deleteForever(source.id)
  else if (method === 'purgeExpired') expect(workspace.purgeExpired()).toBe(1)
  else workspace.emptyTrash()

  expect(existsSync(source.storedPath)).toBe(false)
  expect(existsSync(join(directory, 'research.docx'))).toBe(true)
  expect(() => library.viewerSource(source.id)).toThrow('Source not found')
  expect(workspace.trash()).toEqual([])
  expect(await retriever.retrieve(request)).toEqual([])
  expect(chat.messages(conversation.id)).toEqual(oldAnswers)
})

test('importing an identical file from Trash restores its links and selections without making another Source', async () => {
  const original = workspace.create('Original')
  const destination = workspace.create('Destination')
  const source = await importSource(original.id)
  const chat = workspace.createChat(original.id)
  workspace.setChatSourceSelection(chat.id, [])
  workspace.setStudioSourceSelection(original.id, [])
  library.deleteFromLibrary(source.id)

  const [outcome] = await library.import(destination.id, [join(directory, 'research.docx')])

  expect(outcome).toMatchObject({ outcome: 'duplicate', source: { id: source.id } })
  expect(workspace.trash()).toEqual([])
  expect(library.listLibrary({}).map(item => item.id)).toEqual([source.id])
  expect(library.listNotebookSources(original.id).map(item => item.id)).toEqual([source.id])
  expect(library.listNotebookSources(destination.id).map(item => item.id)).toEqual([source.id])
  expect(workspace.chatSourceSelection(chat.id)).toEqual([])
  expect(workspace.studioSourceSelection(original.id)).toEqual([])
})

test.each(['deleteForever', 'purgeExpired', 'emptyTrash'] as const)('Notebook-only Sources keep their restore behavior and original files after %s', async method => {
  const notebook = workspace.create('Research')
  const source = await importSource(notebook.id, true)
  const chat = workspace.createChat(notebook.id)
  workspace.setChatSourceSelection(chat.id, [])
  expect(() => library.deleteFromLibrary(source.id)).toThrow('only available for Library Sources')
  expect(library.removeFromNotebook(notebook.id, source.id)).toEqual({ orphaned: false })
  expect(workspace.restoreTrashItem(source.id)?.id).toBe(notebook.id)
  expect(workspace.chatSourceSelection(chat.id)).toEqual([source.id])
  library.removeFromNotebook(notebook.id, source.id)
  currentTime = new Date('2026-12-02T00:00:00Z')

  if (method === 'deleteForever') workspace.deleteForever(source.id)
  else if (method === 'purgeExpired') expect(workspace.purgeExpired()).toBe(1)
  else workspace.emptyTrash()

  expect(existsSync(source.storedPath)).toBe(true)
  expect(() => library.viewerSource(source.id)).toThrow('Source not found')
})

test('a trashed Library Source cannot be linked directly or deleted twice', async () => {
  const notebook = workspace.create('Research')
  const source = await importSource(notebook.id)
  library.deleteFromLibrary(source.id)
  expect(() => library.addToNotebook(notebook.id, source.id)).toThrow('Source is in Trash')
  expect(() => library.deleteFromLibrary(source.id)).toThrow('already in Trash')
  workspace.restoreTrashItem(source.id)
  expect(library.listNotebookSources(notebook.id).map(item => item.id)).toEqual([source.id])
})
