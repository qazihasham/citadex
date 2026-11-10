import { mkdtempSync, rmSync } from 'node:fs'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { initSync, parse } from '@retorquere/bibtex-parser'
import { openDatabase } from './database'
import { createBibliography } from './bibliography'

const directories: string[] = []
initSync({ module: readFileSync(new URL(import.meta.resolve('@retorquere/bibtex-parser/bibtex_parser_bg.wasm'))) })
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

test('Bibliographic detail origins rank user above BibTeX, PDF, AI and none', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'source', 'hash', 'paper.pdf', 'paper.pdf', 'pdf', 'paper', 'ready', 'now')
    const bibliography = createBibliography(database)
    bibliography.fill('source', { year: '2021', venue: 'AI venue' }, 'ai', '', 2)
    bibliography.fill('source', { year: '2022', venue: 'PDF venue', volume: '2' }, 'pdf')
    bibliography.fill('source', { year: '2023', venue: 'BibTeX venue', issue: '3' }, 'bibtex')
    bibliography.fill('source', { year: '2024', venue: 'Late PDF venue' }, 'pdf')
    bibliography.setDetails('source', { year: '2025' })
    bibliography.fill('source', { year: '2026', venue: 'Late BibTeX venue' }, 'bibtex')
    bibliography.fill('source', { year: '2027', venue: 'Late AI venue', volume: '99', issue: '99' }, 'ai', '', 2)

    expect(bibliography.details('source')).toMatchObject({
      fields: { year: '2025', venue: 'BibTeX venue', volume: '2', issue: '3' },
      origins: { year: 'user', venue: 'bibtex', volume: 'pdf', issue: 'bibtex' },
      aiPages: {},
    })
  } finally { database.close() }
})

test('Citation keys are generated from the first author, year and significant title word', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'source', 'hash', 'paper.pdf', 'paper.pdf', 'pdf', 'The naïve study of large models', 'ready', 'now')
    const bibliography = createBibliography(database)

    const result = bibliography.fill('source', { authors: [{ given: 'Ada', family: 'van der Berg' }], year: '2024' }, 'pdf')

    expect(result.fields.citationKey).toBe('berg2024naive')
    expect(result.origins.citationKey).toBe('pdf')
  } finally { database.close() }
})

test('Citation keys handle missing pieces, title-only Sources, clashes and stable edits', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    for (const [id, title] of [['first', 'The large study'], ['second', 'The large study'], ['third', 'On the useful models']] as const) {
      database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, `hash-${id}`, `${id}.pdf`, `${id}.pdf`, 'pdf', title, 'ready', 'now')
    }
    const bibliography = createBibliography(database)

    const first = bibliography.fill('first', { authors: [{ given: 'Ada', family: 'de Ferrara' }] }, 'bibtex')
    const second = bibliography.fill('second', { authors: [{ given: 'Ada', family: 'de Ferrara' }] }, 'bibtex')
    const third = bibliography.fill('third', {}, 'ai')
    bibliography.setDetails('first', { year: '2024', citationKey: 'customKey' })

    expect(first.fields.citationKey).toBe('ferrara large'.replace(' ', ''))
    expect(second.fields.citationKey).toBe('ferraralargea')
    expect(third.fields.citationKey).toBe('usefulmodels')
    expect(third.origins.citationKey).toBe('ai')
    bibliography.setDetails('third', { year: '2024', authors: [{ given: 'Ada', family: 'Ferrara' }] })
    expect(bibliography.details('third').fields.citationKey).toBe('usefulmodels')
    expect(bibliography.details('first').fields.citationKey).toBe('customKey')
    expect(bibliography.details('first').origins.citationKey).toBe('user')
  } finally { database.close() }
})

test('Editing a Citation key rejects a case-insensitive collision and names the existing Source', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    for (const id of ['first', 'second']) database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, `hash-${id}`, `${id}.pdf`, `${id}.pdf`, 'pdf', `${id} title`, 'ready', 'now')
    const bibliography = createBibliography(database)
    bibliography.setDetails('first', { citationKey: 'Alpha' })

    expect(() => bibliography.setDetails('second', { citationKey: 'aLPHa' })).toThrow('That Citation key is already used by first title')
  } finally { database.close() }
})

test('BibTeX export creates typed entries, escapes fields, and parses back to the same values', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const types = ['', 'article', 'conference paper', 'book', 'chapter', 'thesis', 'report', 'preprint', 'other'] as const
    for (const [index, type] of types.entries()) {
      const id = `source-${index}`
      const title = index === 1 ? 'Élan {Guide} & $Cost_#50%' : `Title ${type || 'unset'}`
      database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, `hash-${id}`, `${id}.pdf`, `${id}.pdf`, 'pdf', title, 'ready', 'now')
      const fields = { type, authors: [{ given: 'Ada & Bob', family: 'O’Neil' }], year: '2024', venue: 'Journal & Venue', volume: '3', issue: '2', pages: '4-9', doi: '10.1/a_b', url: 'https://example.com/a_b', citationKey: `key${index}` }
      createBibliography(database).setDetails(id, fields)
    }
    const bibliography = createBibliography(database)

    const exported = bibliography.exportBibtex(types.map((_type, index) => `source-${index}`))
    const parsed = parse(exported, { caseProtection: 'strict' })

    expect(parsed.errors).toEqual([])
    expect(parsed.entries.map(entry => entry.type)).toEqual(['misc', 'article', 'inproceedings', 'book', 'incollection', 'phdthesis', 'techreport', 'misc', 'misc'])
    expect(parsed.entries[1].fields).toMatchObject({
      author: [{ lastName: 'O’Neil', firstName: 'Ada & Bob' }],
      title: 'Élan {guide} & $cost_#50%', year: '2024', journal: 'Journal & Venue', volume: '3', number: '2', pages: '4–9', doi: '10.1/a\\_b', url: 'https://example.com/a\\_b',
    })
    expect(parsed.entries[7].fields.note).toBe('Preprint')
    expect(exported).not.toContain('file =')
    expect(exported).toContain('title = {{Élan \\{Guide\\} \\& \\$Cost\\_\\#50\\%}}')
  } finally { database.close() }
})

test('Export assigns and stores a Citation key for a Source without prior details', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'source', 'hash', 'paper.pdf', 'paper.pdf', 'pdf', 'The Élan Study of Models', 'ready', 'now')
    const bibliography = createBibliography(database)

    const exported = bibliography.exportBibtex(['source'])

    expect(exported).toContain('@misc{elanstudy,')
    expect(bibliography.details('source')).toMatchObject({ fields: { citationKey: 'elanstudy' }, origins: { citationKey: 'pdf' } })
  } finally { database.close() }
})
