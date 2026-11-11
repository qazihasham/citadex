import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

test('BibTeX import reports entries with no matching Source and no file', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-bibtex-import-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const bibPath = join(root, 'refs.bib')
    writeFileSync(bibPath, '@article{missing, title={A Made Up Paper}, year={2024}}\n@article{gone, title={Another Missing Paper}, file={PDF:C:\\NoSuchFolder\\paper.pdf:application/pdf}}')
    const workspace = createWorkspace(database)
    const library = createLibrary(database, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async () => {} },
    })

    const report = await library.importBibtex(bibPath)

    expect(report).toEqual({ matched: 0, imported: 0, skipped: [
      { key: 'missing', title: 'A made up paper', reason: 'No file and no matching Source' },
      { key: 'gone', title: 'Another missing paper', reason: 'File not found: C:\\NoSuchFolder\\paper.pdf' },
    ] })
  } finally { database.close() }
})

test('BibTeX import matches exported Note and XLSX Sources by Citation key', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-bibtex-import-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const insert = (id: string, type: string, title: string) => database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, `hash-${id}`, `${id}.${type}`, `${id}.${type}`, type, title, 'ready', id)
    insert('note-source', 'note', 'Lab observations')
    insert('xlsx-source', 'xlsx', 'Measurements')
    const workspace = createWorkspace(database)
    const library = createLibrary(database, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })
    library.setDetails('note-source', { citationKey: 'labNotes' })
    library.setDetails('xlsx-source', { citationKey: 'measurements' })
    const exported = library.exportBibtex(['note-source', 'xlsx-source'])
    const bibPath = join(root, 'refs.bib')
    writeFileSync(bibPath, exported.replace('labNotes', 'LABNOTES'))

    const report = await library.importBibtex(bibPath)

    expect(report).toEqual({ matched: 2, imported: 0, skipped: [] })
    expect(library.listLibrary({})).toHaveLength(2)
  } finally { database.close() }
})

test('BibTeX import matches DOI before title and year and preserves user edits', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-bibtex-import-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const insert = (id: string, title: string, created = id) => database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, `hash-${id}`, `${id}.pdf`, `${id}.pdf`, 'pdf', title, 'ready', created)
    insert('doi-source', 'A different title')
    insert('aaa-title-source', 'Café: A Study of Models!', '2025-01-01')
    insert('zzz-older-duplicate', 'Cafe: A Study of Models', '2020-01-01')
    const workspace = createWorkspace(database)
    const library = createLibrary(database, { storageRoot: join(root, 'storage'), workspace, parser: { readBatch: async () => {} } })
    library.setDetails('doi-source', { doi: '10.1234/MATCH', venue: 'User venue' })
    library.setDetails('aaa-title-source', { year: '2023' })
    library.setDetails('zzz-older-duplicate', { year: '2023', authors: [{ given: 'Ada', family: 'Lovelace' }] })
    const doiDetails = library.details('doi-source')
    doiDetails.fields.citationKey = ''
    delete doiDetails.origins.citationKey
    database.run('UPDATE source_details SET data = ? WHERE source_id = ?', JSON.stringify(doiDetails), 'doi-source')
    const bibPath = join(root, 'refs.bib')
    writeFileSync(bibPath, '@article{doiKey, title={{A Completely Different Title}}, year={2024}, doi={10.1234/match}, journal={BibTeX venue}}\n@article{titleKey, title={{Cafe: A Study of Models}}, author={Ada Lovelace}, year={2023}, journal={Matched venue}}')

    const report = await library.importBibtex(bibPath)

    expect(report).toEqual({ matched: 2, imported: 0, skipped: [] })
    expect(library.details('doi-source')).toMatchObject({ fields: { venue: 'User venue', year: '2024', citationKey: 'doiKey' }, origins: { venue: 'user', citationKey: 'bibtex' } })
    expect(library.details('aaa-title-source')).toMatchObject({ fields: { venue: 'Matched venue', citationKey: expect.not.stringContaining('titleKey') }, origins: { venue: 'bibtex', citationKey: 'user' } })
    expect(library.listLibrary({}).find(source => source.id === 'aaa-title-source')?.possibleDuplicate).toBe(true)
  } finally { database.close() }
})

test('BibTeX import reads Zotero description paths, chooses the first PDF, and unescapes Windows drive colons', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-bibtex-import-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const firstPdf = join(root, 'first.pdf')
    const secondPdf = join(root, 'second.pdf')
    const escapedPdf = join(root, 'escaped.pdf')
    writeFileSync(firstPdf, 'first PDF')
    writeFileSync(secondPdf, 'second PDF')
    writeFileSync(escapedPdf, 'escaped PDF')
    const escapedPath = escapedPdf.replace(':', '\\:')
    const bibPath = join(root, 'refs.bib')
    writeFileSync(bibPath, `@article{description, title={{Description File}}, file={Local File:${firstPdf}:application/pdf}}\n@article{several, title={{Several Files}}, file={Local:${firstPdf}:application/pdf;Local:${secondPdf}:application/pdf}}\n@article{escaped, title={{Escaped Drive}}, file={Local:${escapedPath}:application/pdf}}`)
    const workspace = createWorkspace(database)
    const library = createLibrary(database, { storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (_items, onResult) => { for (const item of _items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } },
      pdfMetadataReader: async () => ({ pageTexts: [] }),
    })

    const report = await library.importBibtex(bibPath)

    expect(report).toEqual({ matched: 0, imported: 3, skipped: [] })
    expect(library.listLibrary({}).map(source => source.originalFilename)).toEqual(['escaped.pdf', 'first.pdf'])
    expect(database.get('SELECT COUNT(*) AS count FROM sources')?.count).toBe(2)
  } finally { database.close() }
})

test('BibTeX import sends a linked PDF through Library intake without assigning a Notebook', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-bibtex-import-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const pdfPath = join(root, 'paper.pdf')
    writeFileSync(pdfPath, 'made-up PDF bytes')
    const bibPath = join(root, 'refs.bib')
    writeFileSync(bibPath, `@article{newPaper, title={{Imported Paper}}, author={Ada Lovelace}, year={2025}, file={PDF:${pdfPath}:application/pdf}}`)
    const workspace = createWorkspace(database)
    const library = createLibrary(database, { storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (_items, onResult) => { for (const item of _items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } },
      pdfMetadataReader: async () => ({ pageTexts: [] }),
    })

    const report = await library.importBibtex(bibPath)

    expect(report).toEqual({ matched: 0, imported: 1, skipped: [] })
    expect(library.listLibrary({})).toHaveLength(1)
    expect(database.get('SELECT COUNT(*) AS count FROM notebook_sources')?.count).toBe(0)
    expect(library.listLibrary({})[0]).toMatchObject({ title: 'paper', notebookCount: 0 })
    expect(library.details(library.listLibrary({})[0].id)).toMatchObject({ fields: { year: '2025' }, origins: { year: 'bibtex' } })
  } finally { database.close() }
})
