import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import type { SourceImportOutcome, SourceStateChange } from '../shared/citadex'
import { createWorkspace } from './workspace'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })
function temporaryDirectory() { const path = mkdtempSync(join(tmpdir(), 'citadex-library-')); directories.push(path); return path }

test('intake returns copy outcomes before reading finishes and events identify every linked Notebook', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  let finishReading!: () => void
  const reading = new Promise<void>(resolve => { finishReading = resolve })
  let reportReady!: () => void
  const ready = new Promise<void>(resolve => { reportReady = resolve })
  try {
    let id = 0
    const workspace = createWorkspace(db, () => `notebook-${++id}`)
    const first = workspace.create('First')
    const second = workspace.create('Second')
    const chat = workspace.createChat(first.id)
    const file = join(root, 'paper.pdf')
    const unsupported = join(root, 'notes.txt')
    writeFileSync(file, 'paper bytes')
    writeFileSync(unsupported, 'notes')
    const events: SourceStateChange[] = []
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: () => 'source-1',
      parser: { readBatch: async (items, onResult) => {
        await reading
        onResult(items[0].id, { parserTitle: 'Methods', propertyTitle: null, passages: [] })
      } },
      onStateChange: event => {
        events.push(event)
        if (event.state === 'queued') expect(workspace.chatSourceSelection(chat.id)).toEqual(['source-1'])
        if (event.state === 'ready') reportReady()
      },
    })
    let outcomes: SourceImportOutcome[] | undefined
    void library.intake(first.id, [file, unsupported, file]).then(result => { outcomes = result })
    await expect.poll(() => outcomes).toMatchObject([
      { outcome: 'added', source: { id: 'source-1', state: 'queued' } },
      { outcome: 'skipped', reason: 'Not a supported file type' },
      { outcome: 'duplicate', source: { id: 'source-1' } },
    ])
    expect(events[0]).toMatchObject({ id: 'source-1', state: 'queued', notebookIds: [first.id] })
    expect(library.listNotebookSources(first.id)).toMatchObject([{ id: 'source-1', state: 'reading' }])
    await library.intake(second.id, [file])
    finishReading()
    await ready
    expect(events.at(-1)).toMatchObject({ id: 'source-1', state: 'ready', title: 'Methods', notebookIds: [first.id, second.id] })
  } finally { finishReading(); db.close() }
})

test('imports supported files unchanged, skips other types and deduplicates by content across Notebooks', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    let id = 0
    let activityCount = 0
    const workspace = createWorkspace(db, () => `n-${++id}`)
    const first = workspace.create('First')
    const second = workspace.create('Second')
    const chat = workspace.createChat(first.id)
    const storageRoot = join(root, 'storage')
    const library = createLibrary(db, {
      storageRoot,
      workspace: { recordActivity: notebookId => { activityCount++; workspace.recordActivity(notebookId) }, selectNewSourceInAllChats: workspace.selectNewSourceInAllChats },
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: 'Paper heading', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Exact passage text' }] }) } },
      createId: () => `s-${++id}`,
    })
    const file = join(root, 'Original.PDF')
    const ignored = join(root, 'notes.txt')
    writeFileSync(file, 'unchanged bytes')
    writeFileSync(ignored, 'ignore')

    const imported = await library.import(first.id, [ignored, file])
    expect(imported[0]).toMatchObject({ outcome: 'skipped', reason: 'Not a supported file type' })
    expect(imported[1]).toMatchObject({ outcome: 'added', source: { title: 'Paper heading', state: 'ready' } })
    const storedPath = imported[1].source!.storedPath
    expect(storedPath).toBe(join(storageRoot, 'Library', imported[1].source!.id, 'Original.PDF'))
    expect(readFileSync(storedPath, 'utf8')).toBe('unchanged bytes')
    expect(workspace.chatSourceSelection(chat.id)).toEqual([imported[1].source!.id])
    expect(activityCount).toBe(1)
    expect(db.get('SELECT text FROM passages WHERE source_id = ?', imported[1].source!.id)).toEqual({ text: 'Exact passage text' })
    expect(db.get("SELECT text FROM passages_fts WHERE passages_fts MATCH 'Exact' ")).toEqual({ text: 'Exact passage text' })

    const duplicatePath = join(root, 'same-content.docx')
    writeFileSync(duplicatePath, 'unchanged bytes')
    const duplicate = await library.import(second.id, [duplicatePath])
    expect(duplicate[0]).toMatchObject({ outcome: 'duplicate', message: 'Already in your Library · added to this Notebook' })
    expect(library.listNotebookSources(second.id)).toHaveLength(1)
    expect(activityCount).toBe(2)
  } finally { db.close() }
})

test('opens PDF Sources by media URL, and text Sources as location-grouped passages', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook-1')
    const notebook = workspace.create('Research')
    const pdf = join(root, 'paper.pdf')
    const docx = join(root, 'notes.docx')
    writeFileSync(pdf, 'pdf bytes')
    writeFileSync(docx, 'docx bytes')
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => {
        for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [
          { locationType: item.filename.endsWith('.pdf') ? 'page' : 'document', locationNumber: 1, text: 'A stored passage.' },
        ] })
      } },
      createId: (() => { let id = 0; return () => `source-${++id}` })(),
    })
    await library.import(notebook.id, [pdf, docx])

    expect(() => library.viewerSource('missing')).toThrow('Source not found')
    expect(library.viewerSource('source-1')).toMatchObject({ kind: 'pdf', title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' })
    expect(library.viewerSource('source-2')).toMatchObject({ kind: 'text', title: 'notes', fileName: 'notes.docx', blocks: [{ location: '', text: 'A stored passage.' }] })
    const storedPdf = db.get('SELECT stored_path FROM sources WHERE id = ?', 'source-1')!.stored_path as string
    rmSync(storedPdf)
    expect(library.viewerSource('source-1')).toEqual({ kind: 'missing', title: 'paper', fileName: 'paper.pdf', message: `Can't find paper.pdf at ${storedPdf}` })
    expect(library.sourceMediaPath('source-1')).toBe(storedPdf)
  } finally { db.close() }
})

test('records Reading then Failed with the parser reason and Retry returns the Source to Ready', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const file = join(root, 'paper.pptx')
    writeFileSync(file, 'deck')
    const states: string[] = []
    let fail = true
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => { states.push('parser-started'); for (const item of items) { if (fail) throw new Error('Docling failed'); onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } } },
      createId: () => 'source', onStateChange: source => states.push(source.state),
    })
    const initial = await library.import(notebook.id, [file])
    expect(initial[0]).toMatchObject({ outcome: 'failed', source: { state: 'failed', error: 'Docling failed', title: 'paper' } })
    expect(states).toEqual(['queued', 'reading', 'parser-started', 'failed'])
    fail = false
    expect(await library.retry('source')).toMatchObject({ state: 'ready', title: 'paper', error: null })
  } finally { db.close() }
})

test('records Indexing between Reading and Ready, fails embedding, and Retry indexes the Source', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const file = join(root, 'paper.pdf')
    writeFileSync(file, 'paper')
    const states: string[] = []
    let fail = true
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 4, text: 'Evidence passage' }] }) } },
      retriever: { indexSource: async () => { if (fail) throw new Error('Embedding failed') } },
      createId: () => 'source', onStateChange: source => states.push(source.state),
    })

    const imported = await library.import(notebook.id, [file])
    expect(imported[0]).toMatchObject({ outcome: 'failed', source: { state: 'failed', error: 'Embedding failed' } })
    fail = false
    expect(await library.retry('source')).toMatchObject({ state: 'ready', error: null })
    expect(states).toEqual(['queued', 'reading', 'indexing', 'failed', 'reading', 'indexing', 'ready'])
  } finally { db.close() }
})

test('backfills passages for existing Ready Sources and emits their indexing state', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    workspace.create('Research')
    db.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('old', 'old', 'old.pdf', 'old.pdf', 'pdf', 'old', 'ready', 'now')")
    db.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('old-p1', 'old', 'page', 1, 'old passage')")
    const states: string[] = []
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} },
      retriever: { indexSource: async () => {} }, onStateChange: source => states.push(source.state),
    })

    await library.backfill()

    expect(states).toEqual(['indexing', 'ready'])
  } finally { db.close() }
})

test('Source title uses the user title first and clearing it falls back to the parser title', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const file = join(root, 'paper.pdf')
    const propertyFile = join(root, 'property.pdf')
    const filenameFile = join(root, 'filename-only.pdf')
    writeFileSync(file, 'paper')
    writeFileSync(propertyFile, 'property')
    writeFileSync(filenameFile, 'filename')
    let sourceNumber = 0
    const activity: string[] = []
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace: { recordActivity: id => { activity.push(id); workspace.recordActivity(id) }, selectNewSourceInAllChats: workspace.selectNewSourceInAllChats },
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, {
        parserTitle: item.filename === 'paper.pdf' ? 'Parser title' : null,
        propertyTitle: item.filename === 'property.pdf' ? 'File property title' : null,
        passages: [],
      }) } },
      createId: () => `source-${++sourceNumber}`,
    })
    await library.import(notebook.id, [file, propertyFile, filenameFile])

    expect(library.listNotebookSources(notebook.id)[0].title).toBe('Parser title')
    expect(library.listNotebookSources(notebook.id)[1].title).toBe('File property title')
    expect(library.listNotebookSources(notebook.id)[2].title).toBe('filename-only')
    activity.length = 0
    expect(library.rename('source-1', 'My title').title).toBe('My title')
    expect(library.rename('source-1', '').title).toBe('Parser title')
    expect(activity).toEqual([notebook.id, notebook.id])
    expect(db.get('SELECT original_filename FROM sources WHERE id = ?', 'source-1')).toEqual({ original_filename: 'paper.pdf' })
  } finally { db.close() }
})

test('Search your Library excludes linked Sources and removing one keeps it in the Library and other Notebooks', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    let id = 0
    const workspace = createWorkspace(db, () => `notebook-${++id}`)
    const first = workspace.create('First')
    const second = workspace.create('Second')
    const chat = workspace.createChat(first.id)
    const activity: string[] = []
    const firstFile = join(root, 'methods-paper.pdf')
    const secondFile = join(root, 'other-paper.pdf')
    writeFileSync(firstFile, 'methods bytes')
    writeFileSync(secondFile, 'other bytes')
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace: { recordActivity: notebookId => { activity.push(notebookId); workspace.recordActivity(notebookId) }, selectNewSourceInAllChats: workspace.selectNewSourceInAllChats },
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: item.filename.startsWith('methods') ? 'Methods for learning' : 'Methods in another study', propertyTitle: null, passages: [] }) } },
      createId: () => `source-${++id}`,
    })
    const existingId = (await library.import(first.id, [firstFile]))[0].source!.id
    const candidateId = (await library.import(second.id, [secondFile]))[0].source!.id

    expect(library.searchLibrary(first.id, 'meth')).toMatchObject([{ id: candidateId, title: 'Methods in another study' }])
    expect(library.searchLibrary(first.id, 'thod')).toEqual([])
    expect(library.searchLibrary(first.id, 'learning')).toEqual([])
    await library.addToNotebook(first.id, candidateId)
    expect(activity.at(-1)).toBe(first.id)
    expect(workspace.chatSourceSelection(chat.id)).toContain(candidateId)
    library.removeFromNotebook(first.id, candidateId)

    expect(library.listNotebookSources(first.id).map(source => source.id)).toEqual([existingId])
    expect(library.listNotebookSources(second.id).map(source => source.id)).toContain(candidateId)
    expect(db.get('SELECT id FROM sources WHERE id = ?', candidateId)).toEqual({ id: candidateId })
  } finally { db.close() }
})
