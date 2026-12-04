import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import type { SourceImportOutcome, SourceStateChange } from '../shared/citadex'
import { createWorkspace } from './workspace'
import { createTags } from './tags'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'

vi.mock('node:fs', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, readFileSync: vi.fn(actual.readFileSync), statSync: vi.fn(actual.statSync) }
})

const directories: string[] = []
afterEach(() => { vi.restoreAllMocks(); for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })
function temporaryDirectory() { const path = mkdtempSync(join(tmpdir(), 'citadex-library-')); directories.push(path); return path }

test('Library listing returns Library Sources with active Notebook counts, sorting, title search and no-Notebook filtering', () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, (() => { let id = 0; return () => `notebook-${++id}` })())
    const first = workspace.create('First')
    const second = workspace.create('Second')
    const trashed = workspace.create('Trashed')
    db.run('UPDATE notebooks SET deleted_at = ? WHERE id = ?', '2026-01-01', trashed.id)
    const insertSource = (id: string, title: string, created: string, notebookOnly = false) => {
      db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created, notebook_only, user_title) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id, `hash-${id}`, `${id}.pdf`, `${id}.pdf`, 'pdf', title, 'ready', created, notebookOnly ? 1 : 0, null)
    }
    insertSource('shared', 'Zebra Study', '2026-01-01')
    insertSource('alpha', 'alpha Methods', '2026-03-01')
    insertSource('alone', 'Research Guide', '2026-02-01')
    insertSource('private', 'Notebook Only', '2026-04-01', true)
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', first.id, 'shared')
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', second.id, 'shared')
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', trashed.id, 'shared')
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', first.id, 'private')
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async () => {} },
    })
    const tags = createTags(db, (() => { let id = 0; return () => `source-tag-${++id}` })())
    const methods = tags.create('source', 'Methods')
    const humanComputerInteraction = tags.create('source', 'Human Computer Interaction')
    tags.setSourceTags('shared', [methods.id, humanComputerInteraction.id])

    expect(library.listLibrary({})).toMatchObject([
      { id: 'alpha', notebookCount: 0 },
      { id: 'alone', notebookCount: 0 },
      { id: 'shared', notebookCount: 2 },
    ])
    expect(library.listLibrary({ sort: 'title' }).map(source => source.id)).toEqual(['alpha', 'alone', 'shared'])
    expect(library.listLibrary({ sort: 'added' }).map(source => source.id)).toEqual(['alpha', 'alone', 'shared'])
    expect(library.listLibrary({ query: 'zebra' }).map(source => source.id)).toEqual(['shared'])
    expect(library.listLibrary({ query: 'study' }).map(source => source.id)).toEqual(['shared'])
    expect(library.listLibrary({ tagId: methods.id }).map(source => source.id)).toEqual(['shared'])
    expect(library.listLibrary({ query: 'computer' }).map(source => source.id)).toEqual(['shared'])
    expect(library.listLibrary({})[2].tags).toEqual(['Human Computer Interaction', 'Methods'])
    expect(library.listLibrary({ inNoNotebook: true }).map(source => source.id)).toEqual(['alpha', 'alone'])
  } finally { db.close() }
})

test('Library search matches title words, bibliographic details and Source tags anywhere, with newest eligible Sources and tags', () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const insert = (id: string, title: string, created: string, notebookOnly = false) => db.run(
      'INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created, notebook_only) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, `hash-${id}`, `${id}.pdf`, `${id}.pdf`, 'pdf', title, 'ready', created, notebookOnly ? 1 : 0,
    )
    insert('old', 'The old Source', '2026-01-01')
    insert('middle', 'Neuroplasticity findings', '2026-03-01')
    insert('tagged', 'Completely different title', '2026-04-01')
    insert('linked', 'Linked title', '2026-05-01')
    insert('private', 'Private title', '2026-06-01', true)
    insert('trashed', 'Trashed title', '2026-07-01')
    db.run("INSERT INTO trash_items (id, kind, title, deleted_at) VALUES (?, 'Source', ?, ?)", 'trashed', 'Trashed title', '2026-08-01')
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'linked')
    const tags = createTags(db, (() => { let id = 0; return () => `tag-${++id}` })())
    const tag = tags.create('source', 'DeepLearning')
    tags.setSourceTags('tagged', [tag.id])
    tags.setSourceTags('old', [tag.id])
    const library = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })

    expect(library.searchLibrary(notebook.id, 'LEARN').map(source => source.id)).toEqual(['tagged', 'old'])
    expect(library.searchLibrary(notebook.id, 'LEARN')[0].tags).toEqual(['DeepLearning'])
    expect(library.searchLibrary(notebook.id, 'plastic')).toMatchObject([{ id: 'middle' }])
    expect(library.searchLibrary(notebook.id, 'deep')).toHaveLength(2)
    expect(library.searchLibrary(notebook.id, 'PRIVATE')).toEqual([])
    expect(library.searchLibrary(notebook.id, 'LINKED')).toEqual([])
    expect(library.searchLibrary(notebook.id, 'TRASHED')).toEqual([])
    expect(library.recentLibrarySources(notebook.id, 2).map(source => source.id)).toEqual(['tagged', 'middle'])
    expect(library.recentLibrarySources(notebook.id, 10)).toMatchObject([
      { id: 'tagged', tags: ['DeepLearning'] }, { id: 'middle', tags: [] }, { id: 'old', tags: ['DeepLearning'] },
    ])
  } finally { db.close() }
})

test('indexes Sources returned before a parser batch failure and fails only Sources without results', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const files = ['first.pdf', 'second.pdf', 'third.pdf'].map(name => join(root, name))
    for (const file of files) writeFileSync(file, file)
    const parser = {
      readBatch: async (items: { id: string }[], onResult: (id: string, result: { parserTitle: string | null; propertyTitle: null; passages: { locationType: 'page'; locationNumber: number; text: string }[] }) => void) => {
        for (const item of items.slice(0, 2)) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: `Text for ${item.id}` }] })
        throw new Error('Docling exited with code 1')
      },
    }
    const indexed: string[] = []
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, parser,
      createId: (() => { let id = 0; return () => `source-${++id}` })(),
      retriever: { indexSource: async id => { indexed.push(id) } },
    })

    const outcomes = await library.import(notebook.id, files)

    expect(indexed).toEqual(['source-1', 'source-2'])
    expect(outcomes).toMatchObject([
      { outcome: 'added', source: { id: 'source-1', state: 'ready' } },
      { outcome: 'added', source: { id: 'source-2', state: 'ready' } },
      { outcome: 'failed', source: { id: 'source-3', state: 'failed', error: 'Docling exited with code 1' } },
    ])
  } finally { db.close() }
})

test('startup recovery reads interrupted Sources and reindexes Sources left indexing', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const files = ['reading.pdf', 'indexing.pdf'].map(name => join(root, name))
    for (const file of files) writeFileSync(file, file)
    const parser = {
      readBatch: async (items: { id: string }[], onResult: (id: string, result: { parserTitle: null; propertyTitle: null; passages: { locationType: 'page'; locationNumber: number; text: string }[] }) => void) => {
        for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: `Text for ${item.id}` }] })
      },
    }
    const initialLibrary = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser, createId: (() => { let id = 0; return () => `source-${++id}` })() })
    await initialLibrary.import(notebook.id, files)
    db.run("UPDATE sources SET state = 'reading' WHERE id = ?", 'source-1')
    db.run("UPDATE sources SET state = 'indexing' WHERE id = ?", 'source-2')
    const reread: string[] = []
    const reindexed: string[] = []
    const startupLibrary = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => { reread.push(...items.map(item => item.id)); await parser.readBatch(items, onResult) } },
      retriever: { indexSource: async id => { reindexed.push(id) } },
    })

    await startupLibrary.recover()

    expect(reread).toEqual(['source-1'])
    expect(reindexed).toEqual(['source-1', 'source-2'])
    expect(startupLibrary.listNotebookSources(notebook.id).map(source => source.state)).toEqual(['ready', 'ready'])
  } finally { db.close() }
})

test('Copy to Notebooks links one Library Source once and moves selection to the destination Notebook', () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const from = workspace.create('From')
    const to = workspace.create('To')
    const another = workspace.create('Another')
    const trashed = workspace.create('Trashed')
    db.run('UPDATE notebooks SET deleted_at = ? WHERE id = ?', '2026-01-01', trashed.id)
    const chatFrom = workspace.createChat(from.id)
    const chatTo = workspace.createChat(to.id)
    const chatAnother = workspace.createChat(another.id)
    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'shared-source', 'hash-shared', 'shared.pdf', 'shared.pdf', 'pdf', 'Shared', 'ready', '2026-01-01')
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', from.id, 'shared-source')
    const library = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })

    expect(library.copyToNotebooks('shared-source', [from.id, to.id, another.id, trashed.id])).toEqual({ sourceId: 'shared-source', added: [to.id, another.id] })
    expect(db.get('SELECT COUNT(*) AS count FROM sources WHERE sha256 = ?', 'hash-shared')?.count).toBe(1)
    expect(workspace.chatSourceSelection(chatTo.id)).toEqual(['shared-source'])
    expect(workspace.chatSourceSelection(chatAnother.id)).toEqual(['shared-source'])
    expect(workspace.studioSourceSelection(to.id)).toContain('shared-source')
    expect(workspace.studioSourceSelection(another.id)).toContain('shared-source')

    expect(library.moveToNotebook('shared-source', from.id, to.id)).toEqual({ sourceId: 'shared-source', orphaned: false })
    expect(library.listNotebookSources(from.id)).toEqual([])
    expect(library.listNotebookSources(to.id).map(source => source.id)).toEqual(['shared-source'])
    expect(workspace.chatSourceSelection(chatFrom.id)).toEqual([])
    expect(workspace.chatSourceSelection(chatTo.id)).toEqual(['shared-source'])
  } finally { db.close() }
})

test('Copying or moving a Notebook-only Source throws a coded error', () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const first = workspace.create('First')
    const second = workspace.create('Second')
    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created, notebook_only) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)', 'private-source', 'private-hash', 'private.pdf', 'private.pdf', 'pdf', 'Private', 'ready', '2026-01-01')
    db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', first.id, 'private-source')
    const library = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })
    expect(() => library.copyToNotebooks('private-source', [second.id])).toThrow(expect.objectContaining({ code: 'notebook-only' }))
    expect(() => library.moveToNotebook('private-source', first.id, second.id)).toThrow(expect.objectContaining({ code: 'notebook-only' }))
  } finally { db.close() }
})

test('Adding a Notebook-only Source to the Library and copying or moving uses the resulting Library Source id', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const from = workspace.create('From')
    const to = workspace.create('To')
    const library = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })
    const file = join(root, 'same.pdf')
    writeFileSync(file, 'same bytes')
    const imported = await library.import(from.id, [file], { notebookOnly: true })
    const privateId = imported[0].source!.id
    const stored = join(root, 'library-copy.pdf')
    writeFileSync(stored, 'same bytes')
    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'existing-library-id', imported[0].source!.sha256, 'same.pdf', stored, 'pdf', 'Same', 'ready', '2026-01-01')

    const copied = library.addToLibraryAndCopy(privateId, [to.id])
    expect(copied).toEqual({ sourceId: 'existing-library-id', added: [to.id] })
    expect(db.get('SELECT id FROM sources WHERE id = ?', privateId)).toBeUndefined()
    expect(library.listNotebookSources(to.id).map(source => source.id)).toEqual(['existing-library-id'])
    expect(library.listNotebookSources(from.id).map(source => source.id)).toEqual(['existing-library-id'])

    const secondFile = join(root, 'another.pdf')
    writeFileSync(secondFile, 'other bytes')
    const second = (await library.import(from.id, [secondFile], { notebookOnly: true }))[0].source!
    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'move-duplicate-id', second.sha256, 'another.pdf', secondFile, 'pdf', 'Another', 'ready', '2026-01-01')
    const moved = library.addToLibraryAndMove(second.id, from.id, to.id)
    expect(moved).toEqual({ sourceId: 'move-duplicate-id', orphaned: false })
    expect(library.listNotebookSources(from.id).map(source => source.id)).toEqual(['existing-library-id'])
    expect(library.listNotebookSources(to.id).map(source => source.id)).toEqual(['existing-library-id', 'move-duplicate-id'])
    expect(db.get('SELECT id FROM sources WHERE id = ?', second.id)).toBeUndefined()
    expect(library.listLibrary({}).map(source => source.id)).toContain('move-duplicate-id')
  } finally { db.close() }
})

test('Bibliographic details preserve owner edits and only fill PDF metadata printed on the first two pages', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'paper.pdf')
    writeFileSync(file, 'pdf bytes')
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [
        { locationType: 'page', locationNumber: 1, text: 'Printed article title. Jane Ng. 2024. doi:10.1234/example.' },
        { locationType: 'page', locationNumber: 2, text: 'Journal of Tests, volume 8, issue 2, pages 10-20.' },
      ] })) },
      pdfMetadataReader: async () => ({ info: { Title: 'Printed article title', Author: 'Jane Ng' }, metadata: { doi: '10.1234/example)', publicationName: 'Journal of Tests', volume: '8', number: '2', startingPage: '10', endingPage: '20', coverDate: '2024' }, pageTexts: [] }),
    })

    const source = (await library.import(notebook.id, [file]))[0].source!
    library.setDetails(source.id, { venue: 'Owner venue' } as never)
    await library.fillFromPdfMetadata(source.id)

    expect(library.details(source.id)).toMatchObject({
      fields: { authors: [{ given: 'Jane', family: 'Ng' }], year: '2024', venue: 'Owner venue', volume: '8', issue: '2', pages: '10-20', doi: '10.1234/example' },
      origins: { authors: 'pdf', year: 'pdf', venue: 'user', volume: 'pdf', issue: 'pdf', pages: 'pdf', doi: 'pdf' },
    })
    expect(library.details(source.id).fields.url).toBe('')
    expect(library.listLibrary({})[0]).toMatchObject({ authorsShort: 'Ng', year: '2024' })
    expect(library.listLibrary({ query: 'Ng' })).toHaveLength(1)
    expect(library.listLibrary({ query: '2024' })).toHaveLength(1)
    expect(library.listLibrary({ query: '10.1234/example' })).toHaveLength(1)
    library.setDetails(source.id, { authors: [{ given: 'Jane', family: 'Ng' }, { given: 'Raj', family: 'Patel' }, { given: 'Mira', family: 'Shah' }] })
    expect(library.listLibrary({})[0].authorsShort).toBe('Ng, Patel et al.')

    library.setDetails(source.id, { authors: [], venue: '' })
    await library.fillFromPdfMetadata(source.id)
    expect(library.details(source.id)).toMatchObject({ fields: { authors: [], venue: '' }, origins: { authors: 'user', venue: 'user' } })

    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'sheet', 'hash-sheet', 'sheet.xlsx', 'sheet.xlsx', 'xlsx', 'sheet', 'ready', '2026-01-01')
    expect(library.details('sheet')).toMatchObject({ fields: { type: 'other', authors: [], year: '', venue: '' }, origins: {} })
  } finally { db.close() }
})

test.each([
  {
    creator: 'Tad T. Brunyé, Mitchell V. Petrimoulx and Cantelon, Julie A.',
    printed: 'Tad T. Brunyé Mitchell V. Petrimoulx Cantelon Julie A.',
    authors: [
      { given: 'Tad T.', family: 'Brunyé' },
      { given: 'Mitchell V.', family: 'Petrimoulx' },
      { given: 'Julie A.', family: 'Cantelon' },
    ],
  },
  {
    creator: 'Philip Schmidt, Attila Reiss Robert Duerichen Claus Marberger and Laerhoven, Kristof Van',
    printed: 'Philip Schmidt Attila Reiss Robert Duerichen Claus Marberger Laerhoven Kristof Van',
    authors: [
      { given: 'Philip', family: 'Schmidt' },
      { given: 'Attila Reiss Robert Duerichen Claus', family: 'Marberger' },
      { given: 'Kristof Van', family: 'Laerhoven' },
    ],
  },
  {
    creator: 'Liangyue Yu, Yao Ge Shuja Ansari Muhammad Imran and Ahmad, Wasim',
    printed: 'Liangyue Yu Yao Ge Shuja Ansari Muhammad Imran Ahmad Wasim',
    authors: [
      { given: 'Liangyue', family: 'Yu' },
      { given: 'Yao Ge Shuja Ansari Muhammad', family: 'Imran' },
      { given: 'Wasim', family: 'Ahmad' },
    ],
  },
  {
    creator: 'Smith, John',
    printed: 'Smith John',
    authors: [{ given: 'John', family: 'Smith' }],
  },
  {
    creator: 'Smith, John; Doe, Jane',
    printed: 'Smith John Doe Jane',
    authors: [{ given: 'John', family: 'Smith' }, { given: 'Jane', family: 'Doe' }],
  },
])('PDF metadata author parsing preserves author names in "$creator"', async ({ creator, printed, authors }) => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const file = join(root, 'paper.pdf')
    writeFileSync(file, 'pdf bytes')
    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'author-source', 'hash-author-source', 'paper.pdf', file, 'pdf', 'paper', 'ready', '2026-01-01')
    const workspace = createWorkspace(db)
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async () => {} },
      pdfMetadataReader: async () => ({ info: {}, metadata: { creator }, pageTexts: [printed] }),
    })

    await library.fillFromPdfMetadata('author-source')

    expect(library.details('author-source').fields.authors).toEqual(authors)
  } finally { db.close() }
})

test('PDF metadata absent from the first two pages is discarded while printed DOI punctuation is trimmed', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const file = join(root, 'metadata.pdf')
    writeFileSync(file, 'metadata pdf bytes')
    db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'metadata', 'hash-metadata', 'metadata.pdf', file, 'pdf', 'metadata', 'ready', '2026-01-01')
    db.run('INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, ?, ?, ?)', 'p1', 'metadata', 'page', 1, 'A printed citation DOI 10.4444/printed.)')
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} },
      pdfMetadataReader: async () => ({ info: { Author: 'Unprinted Author' }, metadata: { publicationName: 'Unprinted Venue', coverDate: '2025', volume: '99', number: '4', startingPage: '10' }, pageTexts: [] }),
    })

    await library.fillFromPdfMetadata('metadata')

    expect(library.details('metadata')).toMatchObject({
      fields: { authors: [], year: '', venue: '', volume: '', issue: '', pages: '', doi: '10.4444/printed' },
      origins: { doi: 'pdf' },
    })
  } finally { db.close() }
})

test('bibliographic PDF backfill runs once for Ready PDFs without origins and continues after a failure', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const metadataReads: string[] = []
    for (const [id, type, state, contents] of [
      ['a-failing-pdf', 'pdf', 'ready', 'old pdf'],
      ['edited-pdf', 'pdf', 'ready', 'edited pdf'],
      ['not-ready-pdf', 'pdf', 'queued', 'queued pdf'],
      ['old-docx', 'docx', 'ready', 'old docx'],
      ['z-later-pdf', 'pdf', 'ready', 'later pdf'],
    ]) {
      const path = join(root, `${id}.pdf`)
      writeFileSync(path, contents)
      db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, id, `${id}.pdf`, path, type, 'Printed title', state, '2026-01-01')
    }
    db.run('INSERT INTO source_details (source_id, data) VALUES (?, ?)', 'edited-pdf', JSON.stringify({ fields: { type: '', authors: [], year: '2022', venue: '', volume: '', issue: '', pages: '', doi: '', url: '', citationKey: '' }, origins: { year: 'user' }, aiPages: {} }))
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} },
      pdfMetadataReader: async data => {
        const contents = new TextDecoder().decode(data)
        metadataReads.push(contents)
        if (contents === 'old pdf') throw new Error('Unreadable PDF')
        return { info: {}, metadata: {}, pageTexts: ['Printed title Jane Ng 2024 doi:10.1234/example'] }
      },
    })

    await library.backfillBibliographicDetails()
    await library.backfillBibliographicDetails()

    expect(metadataReads).toEqual(['old pdf', 'later pdf'])
    expect(library.details('z-later-pdf')).toMatchObject({ fields: { authors: [], doi: '10.1234/example' }, origins: { doi: 'pdf' } })
    expect(db.get('SELECT value FROM settings WHERE key = ?', 'bibliography.backfilledAt')).toMatchObject({ value: expect.any(String) })
  } finally { db.close() }
})

test('Notebook listing hashes only after size or mtime changes and accepts unchanged content', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'study.pdf')
    writeFileSync(file, 'saved bytes')
    const library = createLibrary(db, { workspace, storageRoot: join(root, 'storage'),
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } },
    })
    const added = (await library.import(notebook.id, [file], { notebookOnly: true }))[0].source!
    const reads = vi.spyOn(fs, 'readFileSync')
    reads.mockClear()
    expect(library.listNotebookSources(notebook.id)[0].changedOnDisk).toBe(false)
    expect(reads).not.toHaveBeenCalled()

    const touchedTime = new Date('2030-01-01T12:00:00Z')
    utimesSync(file, touchedTime, touchedTime)
    const touched = statSync(file)
    expect(library.listNotebookSources(notebook.id)[0]).toMatchObject({ changedOnDisk: false, fileSize: touched.size, modifiedTime: touched.mtimeMs })
    expect(reads).toHaveBeenCalledOnce()
    reads.mockClear()
    expect(library.listNotebookSources(notebook.id)[0].changedOnDisk).toBe(false)
    expect(reads).not.toHaveBeenCalled()

    const stats = vi.spyOn(fs, 'statSync')
    stats.mockClear()
    library.rename(added.id, 'Study renamed')
    library.sourceMediaPath(added.id)
    expect(stats).not.toHaveBeenCalled()
    expect(reads).not.toHaveBeenCalled()
  } finally { db.close() }
})

test('Notebook listing distinguishes a missing file from changed content and keeps its saved Source Ready', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'missing.pdf')
    writeFileSync(file, 'saved bytes')
    const library = createLibrary(db, { workspace, storageRoot: join(root, 'storage'),
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } },
    })
    const added = (await library.import(notebook.id, [file], { notebookOnly: true }))[0].source!
    rmSync(file)

    expect(library.listNotebookSources(notebook.id)[0]).toMatchObject({ missingOnDisk: true, changedOnDisk: false, state: 'ready' })
    expect(library.rename(added.id, 'Still usable')).toMatchObject({ missingOnDisk: true, changedOnDisk: false })
    writeFileSync(file, 'different bytes')
    expect(library.listNotebookSources(notebook.id)[0]).toMatchObject({ missingOnDisk: false, changedOnDisk: true })
    writeFileSync(file, 'saved bytes')
    expect(library.listNotebookSources(notebook.id)[0]).toMatchObject({ missingOnDisk: false, changedOnDisk: false })
  } finally { db.close() }
})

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

test('splits oversized sheet passages into line-ended passages of at most 3000 characters', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'leads.xlsx')
    writeFileSync(file, 'sheet bytes')
    const longText = `${Array.from({ length: 7 }, () => 'x'.repeat(999)).join('\n')}x`
    const shortText = 'This shorter sheet passage stays unchanged.'
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      createId: (() => { let id = 0; return () => `passage-${++id}` })(),
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [
        { locationType: 'sheet', locationNumber: 4, text: longText },
        { locationType: 'sheet', locationNumber: 4, text: shortText },
      ] })) },
    })

    const source = (await library.import(notebook.id, [file]))[0].source!
    const passages = db.all('SELECT location_type, location_number, text FROM passages WHERE source_id = ? ORDER BY rowid', source.id)

    expect(longText).toHaveLength(7000)
    expect(passages).toHaveLength(4)
    expect(passages.slice(0, 3)).toMatchObject([
      { location_type: 'sheet', location_number: 4 },
      { location_type: 'sheet', location_number: 4 },
      { location_type: 'sheet', location_number: 4 },
    ])
    expect(passages.slice(0, 3).map(passage => passage.text).join('')).toBe(longText)
    expect(passages.every(passage => (passage.text as string).length <= 3000)).toBe(true)
    expect(passages.slice(0, 2).every(passage => (passage.text as string).endsWith('\n'))).toBe(true)
    expect(passages[3]).toMatchObject({ location_type: 'sheet', location_number: 4, text: shortText })
  } finally { db.close() }
})

test('keeps Notebook-only Sources at their original path, checks their fingerprint, and re-reads changed files', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const original = join(root, 'outside-library.pdf')
    writeFileSync(original, 'first version')
    let parsedText = 'saved passage'
    let reads = 0
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: (() => { let n = 0; return () => `source-${++n}` })(),
      parser: { readBatch: async (items, onResult) => { reads++; for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: parsedText }] }) } },
    })

    const imported = await library.import(notebook.id, [original], { notebookOnly: true })

    expect(imported[0]).toMatchObject({ outcome: 'added', source: { notebookOnly: true, storedPath: original, changedOnDisk: false } })
    expect(db.get('SELECT sha256, file_size, modified_time FROM sources WHERE id = ?', imported[0].source!.id)).toMatchObject({ sha256: expect.any(String), file_size: 13, modified_time: expect.any(Number) })
    expect(readFileSync(original, 'utf8')).toBe('first version')
    expect(readFileSync(imported[0].source!.storedPath, 'utf8')).toBe('first version')
    expect(db.get('SELECT text FROM passages WHERE source_id = ?', imported[0].source!.id)).toEqual({ text: 'saved passage' })
    writeFileSync(original, 'changed version')
    expect(library.listNotebookSources(notebook.id)[0].changedOnDisk).toBe(true)
    parsedText = 're-read passage'
    await library.reread(imported[0].source!.id)
    expect(reads).toBe(2)
    expect(library.listNotebookSources(notebook.id)[0].changedOnDisk).toBe(false)
    expect(db.get('SELECT text FROM passages WHERE source_id = ?', imported[0].source!.id)).toEqual({ text: 're-read passage' })
    expect(readFileSync(original, 'utf8')).toBe('changed version')
  } finally { db.close() }
})

test('locates a matching file, restores Notebook-only Sources from Trash, and deletes their rows when the Notebook is purged', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const original = join(root, 'original.pdf')
    const relocated = join(root, 'relocated.pdf')
    writeFileSync(original, 'saved source bytes')
    writeFileSync(relocated, 'saved source bytes')
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: () => 'private-source',
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Saved evidence' }] }) } },
    })
    const added = (await library.import(notebook.id, [original], { notebookOnly: true }))[0].source!
    expect(() => library.locate(added.id, join(root, 'not-a-match.pdf'))).toThrow()
    expect(library.locate(added.id, relocated)).toMatchObject({ storedPath: relocated, changedOnDisk: false })

    library.removeFromNotebook(notebook.id, added.id)
    expect(workspace.trash().map(item => item.id)).toContain(added.id)
    workspace.restoreTrashItem(added.id)
    expect(library.listNotebookSources(notebook.id).map(source => source.id)).toContain(added.id)
    library.removeFromNotebook(notebook.id, added.id)
    workspace.deleteNotebook(notebook.id)
    workspace.deleteForever(notebook.id)
    expect(db.get('SELECT id FROM sources WHERE id = ?', added.id)).toBeUndefined()
    expect(db.get('SELECT id FROM passages WHERE source_id = ?', added.id)).toBeUndefined()
    expect(workspace.trash().map(item => item.id)).not.toContain(added.id)
    expect(readFileSync(original, 'utf8')).toBe('saved source bytes')
    expect(readFileSync(relocated, 'utf8')).toBe('saved source bytes')
  } finally { db.close() }
})

test('Notebook-only Sources stay out of Library search, join identical Library Sources, and move to Trash on removal', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    let id = 0
    const workspace = createWorkspace(db, () => `n-${++id}`)
    const notebook = workspace.create('Research')
    const otherNotebook = workspace.create('Other')
    const libraryFile = join(root, 'library.pdf')
    const notebookFile = join(root, 'notebook-only.pdf')
    writeFileSync(libraryFile, 'same bytes')
    writeFileSync(notebookFile, 'notebook bytes')
    const indexed: string[] = []
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: () => `s-${++id}`,
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: 'Matching title', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Notebook private passage' }] }) } },
      retriever: { indexSource: async sourceId => { indexed.push(sourceId) } },
    })
    const librarySource = (await library.import(notebook.id, [libraryFile]))[0].source!
    const privateSource = (await library.import(otherNotebook.id, [notebookFile], { notebookOnly: true }))[0].source!

    expect(library.searchLibrary(notebook.id, 'Matching')).toEqual([])
    expect(library.listNotebookSources(notebook.id).map(source => source.id)).toEqual([librarySource.id])
    expect(library.listNotebookSources(otherNotebook.id).map(source => source.id)).toEqual([privateSource.id])
    expect(indexed).toContain(privateSource.id)

    const same = join(root, 'same.pdf')
    writeFileSync(same, 'same bytes')
    const duplicate = await library.import(otherNotebook.id, [same], { notebookOnly: true })
    expect(duplicate[0]).toMatchObject({ outcome: 'duplicate', source: { id: librarySource.id, notebookOnly: false } })
    expect(readFileSync(notebookFile, 'utf8')).toBe('notebook bytes')

    const privateDuplicatePath = join(root, 'private-duplicate.pdf')
    writeFileSync(privateDuplicatePath, 'another private file')
    const convertible = (await library.import(otherNotebook.id, [privateDuplicatePath], { notebookOnly: true }))[0].source!
    const originalBytes = readFileSync(privateDuplicatePath, 'utf8')
    const converted = library.addToLibrary(convertible.id)
    expect(converted).toMatchObject({ notebookOnly: false, state: 'ready' })
    expect(readFileSync(converted.storedPath, 'utf8')).toBe(originalBytes)
    expect(readFileSync(privateDuplicatePath, 'utf8')).toBe(originalBytes)

    library.removeFromNotebook(otherNotebook.id, privateSource.id)
    expect(workspace.trash()).toContainEqual(expect.objectContaining({ id: privateSource.id, kind: 'Source', parentNotebookId: otherNotebook.id }))
    expect(readFileSync(notebookFile, 'utf8')).toBe('notebook bytes')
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

test('backfill finds Sources with passages missing vectors with one scan of the vectors, not one per passage', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    workspace.create('Research')
    const vector = JSON.stringify([1, ...Array<number>(767).fill(0)])
    const sourceCount = 40
    const passagesPerSource = 50
    db.transaction(() => {
      for (let s = 0; s < sourceCount; s++) {
        const sourceId = `source-${String(s).padStart(2, '0')}`
        db.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', ?)",
          sourceId, sourceId, `${sourceId}.pdf`, `${sourceId}.pdf`, sourceId, `2026-01-${String(sourceCount - s).padStart(2, '0')}`)
        for (let p = 0; p < passagesPerSource; p++) {
          const passageId = `${sourceId}-p${p}`
          db.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, 'page', ?, 'text')", passageId, sourceId, p + 1)
          // Sources 05 and 20 miss one vector; source 30 is not Ready and also misses all of them.
          const missing = (s === 5 && p === 7) || (s === 20 && p === 49) || s === 30
          if (!missing) db.run('INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)', vector, passageId, sourceId)
        }
      }
    })
    db.run("UPDATE sources SET state = 'failed' WHERE id = 'source-30'")
    const indexed: string[] = []
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} },
      retriever: { indexSource: async id => { indexed.push(id) } },
    })

    await library.backfill()
    expect(indexed).toEqual(['source-20', 'source-05'])

    indexed.length = 0
    db.run('INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)', vector, 'source-05-p7', 'source-05')
    db.run('INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)', vector, 'source-20-p49', 'source-20')
    const started = performance.now()
    await library.backfill()
    const elapsed = performance.now() - started
    console.info(`backfill over ${sourceCount * passagesPerSource} passages with nothing missing: ${elapsed.toFixed(1)} ms`)
    expect(indexed).toEqual([])
    expect(elapsed).toBeLessThan(1000)
  } finally { db.close() }
}, 60_000)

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

test('AI Source titles require a verbatim match in the first two pages and run once per read batch', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const searchNotebook = workspace.create('Search target')
    const files = ['accepted.pdf', 'paraphrase.pdf', 'case.pdf', 'later.pdf', 'user.pdf'].map(name => join(root, name))
    for (const file of files) writeFileSync(file, file)
    const pageText = ['Multi-\nmodal   Retrieval', 'Exact Case Title', 'Third Page Title', 'No title on these pages', 'User Chosen Title']
    const proposals = ['Multimodal Retrieval', 'A paraphrase title', 'exact case title', 'Later Page Title', 'User Chosen Title']
    let titleCall = 0
    const fakeChat = vi.fn(async (request: LlamaChatRequest) => typeof request.messages[0].content === 'string' && request.messages[0].content.startsWith('Copy the document title')
      ? { json: { title: proposals[titleCall++] }, responseText: request.messages.map(message => message.content).join('\n') }
      : { json: { authors: [], year: null, venue: null, volume: null, issue: null, pages: null } })
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: fakeChat } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: vi.fn(async (work: { engine: typeof fakeEngine; execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine)) } as unknown as Pick<EngineScheduler, 'run'>
    const events: SourceStateChange[] = []
    let number = 0
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: () => `source-${++number}`,
      parser: { readBatch: async (items, onResult) => items.forEach((item, index) => onResult(item.id, { parserTitle: `Parser ${index + 1}`, propertyTitle: null, passages: [
        { locationType: 'page', locationNumber: 1, text: pageText[index] },
        { locationType: 'page', locationNumber: 2, text: 'Second page content' },
        { locationType: 'page', locationNumber: 3, text: 'Third Page Title' },
      ] })) },
      titler: { scheduler: fakeScheduler, engine: fakeEngine }, onStateChange: event => events.push(event),
    })
    const imported = await library.import(notebook.id, files)

    expect(fakeScheduler.run).toHaveBeenCalledOnce()
    expect(fakeChat).toHaveBeenCalledTimes(files.length * 2)
    expect(imported.map(item => item.source?.title)).toEqual(['Multimodal Retrieval', 'Parser 2', 'Parser 3', 'Parser 4', 'User Chosen Title'])
    expect(imported[0].source?.aiTitle).toBe('Multimodal Retrieval')
    expect(imported[1].source?.aiTitle).toBeNull()
    expect(imported[2].source?.aiTitle).toBeNull()
    expect(imported[3].source?.aiTitle).toBeNull()
    expect(imported[4].source?.aiTitle).toBe('User Chosen Title')
    expect(db.get('SELECT title FROM sources WHERE id = ?', imported[0].source!.id)).toEqual({ title: 'Multimodal Retrieval' })
    expect(library.searchLibrary(searchNotebook.id, 'Multimodal')).toMatchObject([{ id: imported[0].source!.id, title: 'Multimodal Retrieval' }])
    expect(events.some(event => event.id === imported[0].source!.id && event.aiTitle === 'Multimodal Retrieval')).toBe(true)
    expect(fakeChat.mock.calls[0][0]).toMatchObject({ temperature: 0, max_tokens: 128, response_format: { type: 'json_schema' } })
  } finally { db.close() }
})

test('AI Bibliographic details keep only first-two-page evidence, respect existing origins, and share one scheduler run', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const files = ['evidence.pdf', 'failed.pdf'].map(name => join(root, name))
    for (const file of files) writeFileSync(file, file)
    let bibliographyCall = 0
    const fakeChat = vi.fn(async (request: LlamaChatRequest) => {
      if (request.messages.some(message => typeof message.content === 'string' && message.content.startsWith('Copy the document title'))) return { json: { title: null } }
      if (bibliographyCall++ === 1) throw new Error('Model unavailable')
      return { json: {
        authors: [
          { family: 'Doe', given: 'Jane' },
          { family: 'Invented', given: 'Nobody' },
          { family: 'Doe', given: 'Unprinted' },
        ],
        year: '2024', venue: 'Journal of Exact Results', volume: '99', issue: '2', pages: '31-44',
      } }
    })
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: fakeChat } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: vi.fn(async (work: { engine: typeof fakeEngine; execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine)) } as unknown as Pick<EngineScheduler, 'run'>
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: (() => { let id = 0; return () => `source-${++id}` })(),
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: 'Parser title', propertyTitle: null, passages: [
        { locationType: 'page', locationNumber: 1, text: 'Printed title. A useful introduction.' },
        { locationType: 'page', locationNumber: 2, text: 'Jane Doe. 2024. Jour-\nnal of Exact Results, Volume 8, Issue 2, pages 31-44.' },
        { locationType: 'page', locationNumber: 3, text: 'Invented year 1999. Volume 99, pages 900-999.' },
      ] })) },
      titler: { scheduler: fakeScheduler, engine: fakeEngine },
    })

    const imported = await library.import(notebook.id, files)

    expect(fakeScheduler.run).toHaveBeenCalledOnce()
    expect(fakeChat).toHaveBeenCalledTimes(4)
    expect(fakeChat.mock.calls[1][0]).toMatchObject({ temperature: 0, max_tokens: 384, response_format: { type: 'json_schema' } })
    const details = library.details(imported[0].source!.id)
    expect(details.fields).toMatchObject({
      authors: [{ family: 'Doe', given: 'Jane' }], year: '2024', venue: 'Journal of Exact Results', volume: '', issue: '2', pages: '31-44',
    })
    expect(details.aiPages).toMatchObject({ authors: 2, year: 2, venue: 2, issue: 2, pages: 2 })
    expect(details.aiPages.volume).toBeUndefined()
    expect(details.origins).toMatchObject({ authors: 'ai', year: 'ai', venue: 'ai', issue: 'ai', pages: 'ai' })
    expect(details.origins.volume).toBeUndefined()
    expect(imported.map(item => item.source?.state)).toEqual(['ready', 'ready'])
    expect(library.details(imported[1].source!.id).origins).toEqual({})
  } finally { db.close() }
})

test.each([
  { title: 'Wellness Prediction from Wearable Sensors with Contextual Self-Reports', aiTitle: true, venue: 'sensors', otherText: 'No journal printed here.', expected: '' },
  { title: 'Wellness Prediction from Wearable Sensors with Contextual Self-Reports', aiTitle: false, venue: 'Sensors', otherText: 'No journal printed here.', expected: '' },
  { title: 'Wellness Prediction from Wearable Sensors with Contextual Self-Reports', aiTitle: true, venue: 'Sensors', otherText: 'Sensors', expected: '' },
  { title: 'Sensor Systems', aiTitle: true, venue: 'Sensor Systems Research', otherText: 'No journal printed here.', expected: '' },
  { title: 'Contextual Self-Reports', aiTitle: true, venue: 'Sensors', otherText: 'Published in Sensors', expected: 'Sensors' },
])('AI venues require evidence outside the Source title: $title / $venue / $aiTitle / $otherText', async ({ title, aiTitle, venue, otherText, expected }) => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'venue.pdf')
    writeFileSync(file, 'source bytes')
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: vi.fn(async (request: LlamaChatRequest) => ({ json: request.max_tokens === 128
      ? { title: aiTitle ? title : null }
      : { authors: [], year: null, venue, volume: null, issue: null, pages: null } })) } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: async (work: { execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine) } as unknown as Pick<EngineScheduler, 'run'>
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: aiTitle ? 'Parser fallback' : title, propertyTitle: null, passages: [
        { locationType: 'page', locationNumber: 1, text: `${title}\nResearch` },
        { locationType: 'page', locationNumber: 2, text: otherText },
      ] })) },
      pdfMetadataReader: async () => ({ pageTexts: [] }),
      titler: { scheduler: fakeScheduler, engine: fakeEngine },
    })

    const source = (await library.import(notebook.id, [file]))[0].source!
    const details = library.details(source.id)

    expect(source.title).toBe(title)
    expect(details.fields.venue).toBe(expected)
    expect(details.origins.venue).toBe(expected ? 'ai' : undefined)
    expect(details.aiPages.venue).toBe(expected ? 2 : undefined)
  } finally { db.close() }
})

test.each([
  { pages: '9 pages', expected: '' },
  { pages: '18 pages', expected: '' },
  { pages: '123-145', expected: '123-145' },
  { pages: '5045', expected: '5045' },
  { pages: 'e1234', expected: 'e1234' },
  { pages: ' S1 – S9 ', expected: 'S1 – S9' },
])('AI pages accept printed ranges or article numbers rather than counts: $pages', async ({ pages, expected }) => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'pages.pdf')
    writeFileSync(file, 'source bytes')
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: vi.fn(async (request: LlamaChatRequest) => ({ json: request.max_tokens === 128
      ? { title: null }
      : { authors: [], year: null, venue: null, volume: null, issue: null, pages } })) } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: async (work: { execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine) } as unknown as Pick<EngineScheduler, 'run'>
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: 'Printed title', propertyTitle: null, passages: [
        { locationType: 'page', locationNumber: 1, text: 'Printed title' },
        { locationType: 'page', locationNumber: 2, text: `Publication details: ${pages.trim()}.` },
      ] })) },
      pdfMetadataReader: async () => ({ pageTexts: [] }),
      titler: { scheduler: fakeScheduler, engine: fakeEngine },
    })

    const source = (await library.import(notebook.id, [file]))[0].source!
    const details = library.details(source.id)

    expect(details.fields.pages).toBe(expected)
    expect(details.origins.pages).toBe(expected ? 'ai' : undefined)
    expect(details.aiPages.pages).toBe(expected ? 2 : undefined)
  } finally { db.close() }
})

test.each([
  { label: 'Review', printedTitle: 'Large Language Models for Wearable Sensor-Based ...', parserTitle: 'Large Language Models for Wearable Sensor-Based ...' },
  { label: 'Perspective', printedTitle: 'From Sensing to Sense-Making: ...', parserTitle: 'Perspective' },
])('AI Source titles exclude the $label label printed above the title', async ({ label, printedTitle, parserTitle }) => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const file = join(root, 'labelled.pdf')
    writeFileSync(file, label)
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: vi.fn(async () => ({ json: { title: `${label} ${printedTitle}` } })) } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: vi.fn(async (work: { engine: typeof fakeEngine; execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine)) } as unknown as Pick<EngineScheduler, 'run'>
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: `${label}\n${printedTitle}` }] })) },
      titler: { scheduler: fakeScheduler, engine: fakeEngine },
    })

    const imported = await library.import(notebook.id, [file])

    expect(imported[0]).toMatchObject({ outcome: 'added', source: { state: 'ready', title: printedTitle, aiTitle: printedTitle } })
  } finally { db.close() }
})

test('AI title generation starts after indexing and only titles Ready Sources', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Research')
    const files = ['ready.pdf', 'failed.pdf'].map(name => join(root, name))
    for (const file of files) writeFileSync(file, file)
    const fakeChat = vi.fn(async () => ({ json: { title: 'Printed title' } }))
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: fakeChat } as unknown as Engine & Pick<LlamaServer, 'chat'>
    let statesWhenTitling: string[] = []
    const fakeScheduler = { run: vi.fn(async (work: { engine: typeof fakeEngine; execute: (engine: typeof fakeEngine) => Promise<unknown> }) => {
      statesWhenTitling = library.listNotebookSources(notebook.id).map(source => source.state)
      return work.execute(fakeEngine)
    }) } as unknown as Pick<EngineScheduler, 'run'>
    let indexed = 0
    let nextId = 0
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace, createId: () => `source-${++nextId}`,
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: 'Parser fallback', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Printed title' }] })) },
      retriever: { indexSource: async () => { if (++indexed === 2) throw new Error('Embedding failed') } },
      titler: { scheduler: fakeScheduler, engine: fakeEngine },
    })

    const imported = await library.import(notebook.id, files)

    expect(statesWhenTitling).toEqual(['ready', 'failed'])
    expect(fakeScheduler.run).toHaveBeenCalledOnce()
    expect(fakeChat).toHaveBeenCalledTimes(2)
    expect(imported).toMatchObject([
      { outcome: 'added', source: { state: 'ready', title: 'Printed title' } },
      { outcome: 'failed', source: { state: 'failed', title: 'Parser fallback', aiTitle: null } },
    ])
  } finally { db.close() }
})

test('invalid or failed AI title replies leave Sources Ready with their parser title', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const first = join(root, 'invalid.pdf')
    const second = join(root, 'failed.pdf')
    writeFileSync(first, 'invalid')
    writeFileSync(second, 'failed')
    let call = 0
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: vi.fn(async () => {
      if (call++ === 0) return { json: { title: 42 } }
      throw new Error('Model unavailable')
    }) } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: vi.fn(async (work: { engine: typeof fakeEngine; execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine)) } as unknown as Pick<EngineScheduler, 'run'>
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => items.forEach(item => onResult(item.id, { parserTitle: 'Parser fallback', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Printed title' }] })) },
      titler: { scheduler: fakeScheduler, engine: fakeEngine }, createId: (() => { let id = 0; return () => `source-${++id}` })(),
    })

    const imported = await library.import(notebook.id, [first, second])

    expect(imported.map(item => item.source)).toMatchObject([{ title: 'Parser fallback', state: 'ready', aiTitle: null }, { title: 'Parser fallback', state: 'ready', aiTitle: null }])
    expect(fakeScheduler.run).toHaveBeenCalledOnce()
  } finally { db.close() }
})

test('AI title never replaces a user title', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const file = join(root, 'user-title.pdf')
    writeFileSync(file, 'source')
    const createId = () => 'source'
    const parser = { readBatch: async (_items: { id: string }[], onResult: (id: string, result: { parserTitle: string; propertyTitle: null; passages: { locationType: 'page'; locationNumber: number; text: string }[] }) => void) => onResult('source', { parserTitle: 'Parser title', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'AI title printed here' }] }) }
    const firstLibrary = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser, createId })
    await firstLibrary.import(notebook.id, [file])
    firstLibrary.rename('source', 'My chosen title')
    const fakeEngine = { id: 'chat', device: 'cpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, chat: vi.fn(async () => ({ json: { title: 'AI title' } })) } as unknown as Engine & Pick<LlamaServer, 'chat'>
    const fakeScheduler = { run: vi.fn(async (work: { engine: typeof fakeEngine; execute: (engine: typeof fakeEngine) => Promise<unknown> }) => work.execute(fakeEngine)) } as unknown as Pick<EngineScheduler, 'run'>
    const library = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser, createId, titler: { scheduler: fakeScheduler, engine: fakeEngine } })

    await library.retry('source')

    expect(library.listNotebookSources(notebook.id)[0]).toMatchObject({ title: 'My chosen title', userTitle: 'My chosen title', aiTitle: 'AI title' })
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
    expect(library.searchLibrary(first.id, 'thod')).toMatchObject([{ id: candidateId, title: 'Methods in another study' }])
    expect(library.searchLibrary(first.id, 'learning')).toEqual([])
    await library.addToNotebook(first.id, candidateId)
    expect(activity.at(-1)).toBe(first.id)
    expect(workspace.chatSourceSelection(chat.id)).toContain(candidateId)
    workspace.setStudioSourceSelection(first.id, [existingId])
    library.removeFromNotebook(first.id, candidateId)

    expect(library.listNotebookSources(first.id).map(source => source.id)).toEqual([existingId])
    expect(library.listNotebookSources(second.id).map(source => source.id)).toContain(candidateId)
    expect(db.get('SELECT id FROM sources WHERE id = ?', candidateId)).toEqual({ id: candidateId })
    await library.addToNotebook(first.id, candidateId)
    expect(workspace.studioSourceSelection(first.id)).toContain(candidateId)
  } finally { db.close() }
})

test('a Source carries its page or slide count once read, and none before', () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db)
    const notebook = workspace.create('Notebook')
    for (const id of ['read', 'unread']) {
      db.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, `hash-${id}`, `${id}.pptx`, `${id}.pptx`, 'pptx', id, 'ready', '2026-01-01')
      db.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, id)
    }
    for (const [index, slide] of [1, 2, 5].entries()) db.run('INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, ?, ?, ?)', `p${index}`, 'read', 'slide', slide, 'text')
    const library = createLibrary(db, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })
    const sources = library.listNotebookSources(notebook.id)
    expect(sources.find(source => source.id === 'read')?.pageCount).toBe(5)
    expect(sources.find(source => source.id === 'unread')?.pageCount).toBeUndefined()
  } finally { db.close() }
})
