import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createBibliography } from './bibliography'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

test('Bibliographic detail origins rank user above BibTeX, PDF, AI and none', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibliography-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'source', 'hash', 'paper.pdf', 'paper.pdf', 'pdf', 'paper', 'ready', 'now')
    const bibliography = createBibliography(database)
    bibliography.fill('source', { year: '2021', venue: 'AI venue' }, 'ai', '', 2)
    bibliography.fill('source', { year: '2022', venue: 'PDF venue' }, 'pdf')
    bibliography.fill('source', { year: '2023', venue: 'BibTeX venue' }, 'bibtex')
    bibliography.fill('source', { year: '2024', venue: 'Late PDF venue' }, 'pdf')
    bibliography.setDetails('source', { year: '2025' })
    bibliography.fill('source', { year: '2026', venue: 'Late BibTeX venue' }, 'bibtex')

    expect(bibliography.details('source')).toMatchObject({
      fields: { year: '2025', venue: 'BibTeX venue' },
      origins: { year: 'user', venue: 'bibtex' },
      aiPages: {},
    })
  } finally { database.close() }
})
