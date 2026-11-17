import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase, type AppDatabase } from './database'

const directories: string[] = []
const databases: AppDatabase[] = []

afterEach(() => {
  for (const database of databases.splice(0)) database.close()
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true })
})

function openTemporaryDatabase() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-database-'))
  directories.push(directory)
  const path = join(directory, 'citadex.db')
  const database = openDatabase(path)
  databases.push(database)
  return { database, path }
}

test('opening a fresh database applies the Library migration and links Chat source selection to Sources', () => {
  const { database } = openTemporaryDatabase()

  expect(database.get('PRAGMA user_version')).toEqual({ user_version: 35 })
  expect(database.get("SELECT value FROM settings WHERE key = 'grounding.enabled'")).toEqual({ value: '0' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'settings'"))
    .toEqual({ name: 'settings' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'notebooks'"))
    .toEqual({ name: 'notebooks' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'projects'"))
    .toEqual({ name: 'projects' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'trash_items'"))
    .toEqual({ name: 'trash_items' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'sources'"))
    .toEqual({ name: 'sources' })
  expect(database.all('PRAGMA table_info(sources)').map(row => row.name)).toContain('user_title')
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'passages_fts'"))
    .toEqual({ name: 'passages_fts' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'passage_vectors'"))
    .toEqual({ name: 'passage_vectors' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'studio_source_exclusions'"))
    .toEqual({ name: 'studio_source_exclusions' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'notes'"))
    .toEqual({ name: 'notes' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'note_citations'"))
    .toEqual({ name: 'note_citations' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'source_details'"))
    .toEqual({ name: 'source_details' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'trashed_source_links'"))
    .toEqual({ name: 'trashed_source_links' })
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('indexing', 'indexing', 'paper.pdf', 'paper.pdf', 'pdf', 'paper', 'indexing', 'now')")
  expect(database.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
  expect(database.all('PRAGMA foreign_key_list(chat_sources)').map(row => row.table)).toContain('sources')
})

test('opening a database enables foreign keys and WAL', () => {
  const { database } = openTemporaryDatabase()

  expect(database.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
  expect(database.get('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' })
})

test('the Slides migration preserves podcasts and allows Slides Artifacts after reopening', () => {
  const { database, path } = openTemporaryDatabase()
  database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('notebook', 'Research', 'now', 'now')")
  // Restore the previous version's podcast-only constraint before exercising the upgrade.
  const schema = String(database.get("SELECT sql FROM sqlite_schema WHERE name = 'artifacts'")!.sql)
    .replace("CHECK (kind IN ('podcast', 'slides'))", "CHECK (kind = 'podcast')")
  database.run('DROP TABLE artifacts')
  database.run(schema)
  database.run("INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids, deleted_at) VALUES ('podcast', 'notebook', 'podcast', 'Kept podcast', 'now', 'old-job', 60, '{}', '[]', 'trashed')")
  database.run('PRAGMA user_version = 31')
  database.close()
  databases.splice(databases.indexOf(database), 1)
  const upgraded = openDatabase(path)
  databases.push(upgraded)
  expect(upgraded.get('SELECT title, duration_seconds, deleted_at FROM artifacts WHERE id = ?', 'podcast'))
    .toEqual({ title: 'Kept podcast', duration_seconds: 60, deleted_at: 'trashed' })
  upgraded.run("INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids) VALUES ('slides', 'notebook', 'slides', 'Deck', 'now', 'new-job', 0, '{}', '[]')")
  expect(upgraded.get('SELECT kind FROM artifacts WHERE id = ?', 'slides')).toEqual({ kind: 'slides' })
  expect(upgraded.all('PRAGMA foreign_key_check')).toEqual([])
})

test('the video migration preserves Slides and podcasts and allows video Artifacts after reopening', () => {
  const { database, path } = openTemporaryDatabase()
  database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('notebook', 'Research', 'now', 'now')")
  // Restore the previous version's constraint before exercising the upgrade.
  const schema = String(database.get("SELECT sql FROM sqlite_schema WHERE name = 'artifacts'")!.sql)
    .replace("CHECK (kind IN ('podcast', 'slides', 'video'))", "CHECK (kind IN ('podcast', 'slides'))")
  database.run('DROP TABLE artifacts')
  database.run(schema)
  expect(() => database.run("INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids) VALUES ('x', 'notebook', 'video', 'V', 'now', 'j', 0, '{}', '[]')")).toThrow()
  database.run("INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids, deleted_at) VALUES ('slides', 'notebook', 'slides', 'Kept deck', 'now', 'old-job', 0, '{}', '[]', 'trashed')")
  database.run('PRAGMA user_version = 34')
  database.close()
  databases.splice(databases.indexOf(database), 1)
  const upgraded = openDatabase(path)
  databases.push(upgraded)
  expect(upgraded.get('SELECT title, deleted_at FROM artifacts WHERE id = ?', 'slides')).toEqual({ title: 'Kept deck', deleted_at: 'trashed' })
  upgraded.run("INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids) VALUES ('video', 'notebook', 'video', 'Film', 'now', 'new-job', 300, '{}', '[]')")
  expect(upgraded.get('SELECT kind FROM artifacts WHERE id = ?', 'video')).toEqual({ kind: 'video' })
  expect(upgraded.all("SELECT name FROM sqlite_schema WHERE type = 'index' AND tbl_name = 'artifacts' AND name = 'artifacts_notebook_id_idx'")).toHaveLength(1)
  expect(upgraded.all('PRAGMA foreign_key_check')).toEqual([])
})

test('reopening keeps settings and applies no migration again', () => {
  const { database, path } = openTemporaryDatabase()
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'example', 'kept')
  database.close()
  databases.splice(databases.indexOf(database), 1)

  const reopened = openDatabase(path)
  databases.push(reopened)

  expect(reopened.get('PRAGMA user_version')).toEqual({ user_version: 35 })
  expect(reopened.get('SELECT value FROM settings WHERE key = ?', 'example'))
    .toEqual({ value: 'kept' })
  expect(reopened.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
  expect(reopened.get('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' })
})

test('migration 27 maps old Voice ids in saved settings and preserves non-Voice settings', () => {
  const { database, path } = openTemporaryDatabase()
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'jess', 1)
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'nora', 2)
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'oliver', 3)
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'sam', 4)
  database.run('UPDATE settings SET value = ? WHERE key = ?', '4', 'defaultLineUp.hostCount')
  database.run('DROP TABLE artifacts')
  database.run('PRAGMA user_version = 26')
  database.close()
  databases.splice(databases.length - 1, 1)

  const migrated = openDatabase(path)
  databases.push(migrated)

  expect(migrated.all('SELECT slot, voice_id FROM default_line_up ORDER BY slot')).toEqual([
    { slot: 1, voice_id: 'ryan' },
    { slot: 2, voice_id: 'lauren' },
    { slot: 3, voice_id: 'siren' },
    { slot: 4, voice_id: 'jarnathan' },
  ])
  expect(migrated.get('SELECT value FROM settings WHERE key = ?', 'defaultLineUp.hostCount')).toEqual({ value: '4' })
  expect(migrated.get('PRAGMA user_version')).toEqual({ user_version: 35 })
})

test('migration 27 maps the four original default Host Voices to their replacements', () => {
  const { database, path } = openTemporaryDatabase()
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'theo', 1)
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'maya', 2)
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'ethan', 3)
  database.run('UPDATE default_line_up SET voice_id = ? WHERE slot = ?', 'isla', 4)
  database.run('DROP TABLE artifacts')
  database.run('PRAGMA user_version = 26')
  database.close()
  databases.splice(databases.length - 1, 1)

  const migrated = openDatabase(path)
  databases.push(migrated)

  expect(migrated.all('SELECT slot, voice_id FROM default_line_up ORDER BY slot')).toEqual([
    { slot: 1, voice_id: 'ryan' },
    { slot: 2, voice_id: 'lauren' },
    { slot: 3, voice_id: 'siren' },
    { slot: 4, voice_id: 'jarnathan' },
  ])
})

test('migration 29 resets the previous default Line-up Voices and keeps Roles', () => {
  const { database, path } = openTemporaryDatabase()
  database.run("UPDATE default_line_up SET voice_id = CASE slot WHEN 1 THEN 'david' WHEN 2 THEN 'siren' WHEN 3 THEN 'david' WHEN 4 THEN 'siren' END")
  database.run("UPDATE default_line_up SET role_id = CASE slot WHEN 1 THEN 'skeptic' WHEN 2 THEN 'lead' WHEN 3 THEN 'practitioner' WHEN 4 THEN 'curious-co-host' END")
  database.run('PRAGMA user_version = 28')
  database.close()
  databases.splice(databases.length - 1, 1)

  const migrated = openDatabase(path)
  databases.push(migrated)

  expect(migrated.all('SELECT slot, voice_id, role_id FROM default_line_up ORDER BY slot')).toEqual([
    { slot: 1, voice_id: 'ryan', role_id: 'skeptic' },
    { slot: 2, voice_id: 'lauren', role_id: 'lead' },
    { slot: 3, voice_id: 'siren', role_id: 'practitioner' },
    { slot: 4, voice_id: 'jarnathan', role_id: 'curious-co-host' },
  ])
})

test('migration 15 preserves existing Source passages, Notebook membership and Chat selection', () => {
  const { database, path } = openTemporaryDatabase()
  database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('notebook', 'Research', 'now', 'now')")
  database.run("INSERT INTO chats (id, notebook_id, title, created, last_activity) VALUES ('chat', 'notebook', 'Chat', 'now', 'now')")
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source', 'hash', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
  database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('notebook', 'source')")
  database.run("INSERT INTO chat_sources (chat_id, source_id) VALUES ('chat', 'source')")
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('passage', 'source', 'page', 1, 'Saved evidence')")
  // Replay migration 15 with populated Sources and their dependent rows.
  database.run('DROP TABLE artifacts')
  database.run('DROP TABLE source_enrichment')
  database.run('DROP TABLE source_figures')
  database.run('ALTER TABLE passages DROP COLUMN kind')
  database.run('ALTER TABLE passages DROP COLUMN figure_id')
  database.run('ALTER TABLE answer_citations DROP COLUMN figure_id')
  database.run("DELETE FROM settings WHERE key = 'enrichment.auto'")
  database.run('ALTER TABLE answer_citations DROP COLUMN your_note')
  database.run('DROP TABLE duplicate_pairs')
  database.run('DROP TABLE job_stages')
  database.run('DROP TABLE jobs')
  database.run('DROP TABLE studio_source_exclusions')
  database.run('DROP TABLE source_tags')
  database.run('DROP TABLE notebook_tags')
  database.run('DROP TABLE tags')
  database.run('DROP TABLE note_citations')
  database.run('DROP TABLE notes')
  database.run('DROP TABLE source_details')
  database.run('DROP TABLE trashed_source_links')
  database.run('PRAGMA user_version = 13')
  database.close()
  databases.splice(databases.indexOf(database), 1)

  const reopened = openDatabase(path)
  databases.push(reopened)

  expect(reopened.get('SELECT text FROM passages WHERE source_id = ?', 'source')).toEqual({ text: 'Saved evidence' })
  expect(reopened.get('SELECT source_id FROM notebook_sources WHERE notebook_id = ?', 'notebook')).toEqual({ source_id: 'source' })
  expect(reopened.get('SELECT source_id FROM chat_sources WHERE chat_id = ?', 'chat')).toEqual({ source_id: 'source' })
  expect(reopened.all('PRAGMA foreign_key_check')).toEqual([])
  expect(reopened.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
})

test('Sources store an AI title independently from parser titles', () => {
  const { database } = openTemporaryDatabase()
  expect(database.all('PRAGMA table_info(sources)').map(row => row.name)).toContain('ai_title')
})

test('figure storage migration preserves passage rowids, vectors and FTS triggers', () => {
  const { database, path } = openTemporaryDatabase()
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source', 'hash', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
  database.run("INSERT INTO passages (rowid, id, source_id, location_type, location_number, text) VALUES (42, 'old', 'source', 'page', 1, 'Original evidence')")
  database.run('INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)', JSON.stringify([1, ...Array<number>(767).fill(0)]), 'old', 'source')
  // Recreate the pre-CIT-151 columns, then reopen through the public database API.
  database.run('ALTER TABLE passages DROP COLUMN kind')
  database.run("ALTER TABLE passages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'equation', 'table-row'))")
  for (const table of ['passages', 'answer_citations', 'note_citations']) {
    if (database.all(`PRAGMA table_info(${table})`).some(row => row.name === 'figure_id')) database.run(`ALTER TABLE ${table} DROP COLUMN figure_id`)
  }
  if (database.all('PRAGMA table_info(source_figures)').some(row => row.name === 'description')) database.run('ALTER TABLE source_figures DROP COLUMN description')
  if (database.all('PRAGMA table_info(source_enrichment)').some(row => row.name === 'sidecar_saved')) database.run('ALTER TABLE source_enrichment DROP COLUMN sidecar_saved')
  database.run('DROP TABLE artifacts')
  database.run('PRAGMA user_version = 25')
  database.close()
  databases.splice(databases.indexOf(database), 1)
  const upgraded = openDatabase(path)
  databases.push(upgraded)
  expect(upgraded.get('SELECT rowid, text, kind FROM passages WHERE id = ?', 'old')).toEqual({ rowid: 42, text: 'Original evidence', kind: 'text' })
  expect(upgraded.get('SELECT passage_id FROM passage_vectors')).toEqual({ passage_id: 'old' })
  upgraded.run("INSERT INTO source_figures (id, source_id, description, image_path) VALUES ('figure', 'source', 'Loss curves', 'figure.png')")
  upgraded.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('caption', 'source', 'page', 2, 'Caption evidence', 'figure-caption', 'figure')")
  upgraded.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('description', 'source', 'page', 2, 'Visible curves', 'figure-description', 'figure')")
  expect(upgraded.all("SELECT rowid FROM passages_fts WHERE passages_fts MATCH 'evidence'")).toHaveLength(2)
  upgraded.run("UPDATE passages SET text = 'Revised caption' WHERE id = 'caption'")
  expect(upgraded.all("SELECT rowid FROM passages_fts WHERE passages_fts MATCH 'evidence'")).toHaveLength(1)
  upgraded.run("DELETE FROM passages WHERE id = 'description'")
  expect(upgraded.all("SELECT rowid FROM passages_fts WHERE passages_fts MATCH 'curves'")).toEqual([])
  expect(upgraded.all('PRAGMA foreign_key_check')).toEqual([])
  upgraded.run("DELETE FROM sources WHERE id = 'source'")
  expect(upgraded.all('SELECT * FROM passages')).toEqual([])
})
