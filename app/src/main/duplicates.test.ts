import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'
import { createDuplicates } from './duplicates'
import { createBibliography } from './bibliography'
import { createChat } from './chat'
import { EngineScheduler } from './engine-scheduler'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0)) cleanup() })

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'citadex-duplicates-'))
  const database = openDatabase(join(root, 'citadex.db'))
  database.run("INSERT INTO settings (key, value) VALUES ('storage.root', ?)", root)
  cleanups.push(() => { database.close(); rmSync(root, { recursive: true, force: true }) })
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const library = createLibrary(database, { storageRoot: root, workspace,
    parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } },
    pdfMetadataReader: async () => ({ pageTexts: [] }),
  })
  const duplicates = createDuplicates(database)
  function source(id: string, created: string, title = id, notebookOnly = false) {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created, notebook_only) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, `hash-${id}`, `${id}.pdf`, join(root, `${id}.pdf`), 'pdf', title, 'ready', created, notebookOnly ? 1 : 0)
    library.addToNotebook(notebook.id, id)
    return id
  }
  return { database, root, workspace, notebook, library, duplicates, source }
}

test('DOI matches ignore case and expose the newer Source comparison and row flags', () => {
  const { library, notebook, duplicates, source } = setup()
  source('older', '2026-01-01', 'Earlier work')
  source('newer', '2026-02-01', 'Published work')
  library.setDetails('older', { doi: '10.1234/Work' })
  library.setDetails('newer', { doi: '10.1234/wORK' })
  duplicates.check('newer')

  expect(duplicates.forSource('newer')).toMatchObject({
    older: { id: 'older', title: 'Earlier work', details: { fields: { doi: '10.1234/Work' } }, notebooks: ['Research'], added: '2026-01-01' },
    newer: { id: 'newer', title: 'Published work', details: { fields: { doi: '10.1234/wORK' } }, notebooks: ['Research'], added: '2026-02-01' },
  })
  expect(duplicates.forSource('older')).toBeNull()
  expect(library.listLibrary({}).map(row => [row.id, row.possibleDuplicate])).toEqual([['newer', true], ['older', false]])
  expect(library.listNotebookSources(notebook.id).map(row => [row.id, row.possibleDuplicate])).toEqual([['older', false], ['newer', true]])
})

test('details changes detect titles after folding accents, case, punctuation and line-break hyphens', () => {
  const { library, duplicates, source } = setup()
  source('older', '2026-01-01', '  CAFÉ: predic-\r\ntion,  Models! ')
  source('newer', '2026-02-01', 'cafe prediction models')
  library.setDetails('newer', { authors: [{ given: 'A', family: 'Smith' }], year: '2024' })
  expect(duplicates.forSource('newer')).toBeNull()
  // Enriching the older Source must also find the newer Source.
  library.setDetails('older', { authors: [{ given: 'Alice', family: 'Smith' }], year: '2024' })
  expect(duplicates.forSource('newer')?.older.id).toBe('older')
})

test('a Source becoming Ready checks its Bibliographic details for Possible duplicates', async () => {
  const { root, library, duplicates, database, source } = setup()
  source('older', '2026-01-01')
  source('newer', '2026-02-01')
  for (const id of ['older', 'newer']) {
    writeFileSync(join(root, `${id}.pdf`), id)
    createBibliography(database).fill(id, { doi: '10.1234/work' }, 'bibtex')
  }
  expect(duplicates.forSource('newer')).toBeNull()
  expect((await library.retry('newer')).state).toBe('ready')
  expect(duplicates.forSource('newer')?.older.id).toBe('older')
})

test('PDF fill checks newly found details for Possible duplicates', async () => {
  const { root, database, workspace, library, duplicates, source } = setup()
  source('older', '2026-01-01')
  source('newer', '2026-02-01')
  library.setDetails('older', { doi: '10.1234/work' })
  writeFileSync(join(root, 'newer.pdf'), 'fake PDF')
  const pdfLibrary = createLibrary(database, { storageRoot: root, workspace, parser: { readBatch: async () => {} },
    pdfMetadataReader: async () => ({ pageTexts: ['DOI: 10.1234/work'] }),
  })
  await pdfLibrary.fillFromPdfMetadata('newer')
  expect(duplicates.forSource('newer')?.older.id).toBe('older')
})

test('Keep both stays closed after either Source has later details changes', () => {
  const { library, duplicates, source } = setup()
  source('older', '2026-01-01')
  source('newer', '2026-02-01')
  library.setDetails('older', { doi: '10.1234/work' })
  library.setDetails('newer', { doi: '10.1234/work' })
  expect(duplicates.forSource('newer')).not.toBeNull()
  duplicates.keepBoth('newer', 'older')
  library.setDetails('newer', { venue: 'New venue' })
  library.setDetails('older', { year: '2024' })
  expect(duplicates.forSource('newer')).toBeNull()
  expect(library.listLibrary({}).every(row => !row.possibleDuplicate)).toBe(true)
})

test('Notebook-only and trashed Sources never flag a Library Source', () => {
  const { library, duplicates, notebook, source } = setup()
  source('private', '2026-01-01', 'Private', true)
  source('trashed', '2026-01-02')
  source('newer', '2026-02-01')
  library.deleteFromLibrary('trashed')
  for (const id of ['private', 'trashed', 'newer']) library.setDetails(id, { doi: '10.1234/work' })
  for (const id of ['private', 'trashed', 'newer']) duplicates.check(id)
  expect(duplicates.forSource('newer')).toBeNull()
  expect(library.listNotebookSources(notebook.id).every(row => !row.possibleDuplicate)).toBe(true)

  source('older', '2025-01-01')
  library.setDetails('older', { doi: '10.1234/work' })
  expect(duplicates.forSource('newer')?.older.id).toBe('older')
  library.deleteFromLibrary('older')
  expect(duplicates.forSource('newer')).toBeNull()
  expect(library.listLibrary({})[0].possibleDuplicate).toBe(false)
})

test('title matching needs a nonempty first author and year and matches neither alone', () => {
  const { library, duplicates, source } = setup()
  source('older', '2026-01-01', 'Same title')
  source('newer', '2026-02-01', 'Same title')
  duplicates.check('newer')
  expect(duplicates.forSource('newer')).toBeNull()
  library.setDetails('older', { authors: [{ given: 'A', family: 'Smith' }], year: '2024' })
  library.setDetails('newer', { authors: [{ given: 'A', family: 'Jones' }], year: '2024' })
  expect(duplicates.forSource('newer')).toBeNull()
  library.setDetails('newer', { authors: [{ given: 'A', family: 'Smith' }], year: '2023' })
  expect(duplicates.forSource('newer')).toBeNull()
})

test('Replace transfers Notebook links, Chat ticks and Studio exclusions and supports restoring the older Source', () => {
  const { library, workspace, notebook, duplicates, database, source } = setup()
  source('older', '2026-01-01')
  source('newer', '2026-02-01')
  const second = workspace.create('Other Notebook')
  library.addToNotebook(second.id, 'older')
  const selected = workspace.createChat(notebook.id)
  const unselected = workspace.createChat(second.id)
  workspace.setChatSourceSelection(selected.id, ['older'])
  workspace.setChatSourceSelection(unselected.id, [])
  workspace.setStudioSourceSelection(notebook.id, ['newer'])
  workspace.setStudioSourceSelection(second.id, ['older'])
  library.setDetails('older', { doi: '10.1234/work' })
  library.setDetails('newer', { doi: '10.1234/work' })
  database.run("INSERT INTO chat_messages (id, chat_id, role, text, created) VALUES ('answer', ?, 'assistant', 'Stored answer', '2026-01-01')", selected.id)
  database.run("INSERT INTO answer_units (id, message_id, sort_order, kind, text) VALUES ('unit', 'answer', 0, 'factual', 'Stored answer')")
  database.run(`INSERT INTO answer_citations (unit_id, sort_order, source_id, source_title, location_type, location_number, passage_text, quote)
    VALUES ('unit', 0, 'older', 'Original title', 'page', 3, 'An original stored passage.', 'original stored')`)
  const chat = createChat(database, {
    workspace, scheduler: new EngineScheduler(), retrieve: async () => [],
    engine: { id: 'unused', device: 'cpu', isRunning: () => false, start: async () => {}, stop: async () => {}, chat: async () => { throw new Error('Unexpected LLM call') } },
  })
  const originalAnswers = chat.messages(selected.id)

  duplicates.replace('newer', 'older')

  expect(library.sourceUsage('newer').notebooks.map(row => row.id).sort()).toEqual([notebook.id, second.id].sort())
  expect(library.sourceUsage('older').notebooks).toEqual([])
  expect(workspace.chatSourceSelection(selected.id)).toEqual(['newer'])
  expect(workspace.chatSourceSelection(unselected.id)).toEqual([])
  expect(workspace.studioSourceSelection(notebook.id)).toEqual([])
  expect(workspace.studioSourceSelection(second.id)).toEqual(['newer'])
  expect(workspace.trash()).toMatchObject([{ id: 'older', kind: 'Source' }])
  expect(duplicates.forSource('newer')).toBeNull()
  expect(library.listLibrary({}).map(row => row.id)).toEqual(['newer'])
  expect(chat.messages(selected.id)).toEqual(originalAnswers)

  workspace.restoreTrashItem('older')
  expect(library.listLibrary({}).map(row => [row.id, row.possibleDuplicate])).toEqual([['newer', false], ['older', false]])
  expect(library.sourceUsage('older').notebooks).toHaveLength(2)
  expect(workspace.chatSourceSelection(selected.id)).toEqual(['newer', 'older'])
  expect(workspace.studioSourceSelection(second.id)).toEqual(['newer', 'older'])
  expect(() => duplicates.keepBoth('newer', 'older')).toThrow('Possible duplicate pair not found')
  expect(chat.messages(selected.id)).toEqual(originalAnswers)
})

test('Replace rolls back transferred links and selections if trashing fails', () => {
  const { library, workspace, notebook, duplicates, database, source } = setup()
  source('older', '2026-01-01')
  source('newer', '2026-02-01')
  const other = workspace.create('Other')
  library.addToNotebook(other.id, 'older')
  const chat = workspace.createChat(other.id)
  library.setDetails('older', { doi: '10.1234/work' })
  library.setDetails('newer', { doi: '10.1234/work' })
  database.run("CREATE TRIGGER fail_trash BEFORE INSERT ON trash_items BEGIN SELECT RAISE(ABORT, 'Trash unavailable'); END")
  expect(() => duplicates.replace('newer', 'older')).toThrow('Trash unavailable')
  expect(library.sourceUsage('newer').notebooks.map(row => row.id)).toEqual([notebook.id])
  expect(workspace.chatSourceSelection(chat.id)).toEqual(['older'])
  expect(workspace.trash()).toEqual([])
  expect(duplicates.forSource('newer')?.older.id).toBe('older')
})

test('deleting a Source forever also removes its Possible duplicate pairs', () => {
  const { library, workspace, duplicates, source } = setup()
  source('older', '2026-01-01')
  source('newer', '2026-02-01')
  library.setDetails('older', { doi: '10.1234/work' })
  library.setDetails('newer', { doi: '10.1234/work' })
  library.deleteFromLibrary('older')
  workspace.deleteForever('older')
  source('older', '2026-01-01')
  expect(duplicates.forSource('newer')).toBeNull()
})
