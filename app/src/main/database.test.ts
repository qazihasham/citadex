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

test('opening a fresh database applies the settings, Line-up, Notebook and Project migrations', () => {
  const { database } = openTemporaryDatabase()

  expect(database.get('PRAGMA user_version')).toEqual({ user_version: 8 })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'settings'"))
    .toEqual({ name: 'settings' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'notebooks'"))
    .toEqual({ name: 'notebooks' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'projects'"))
    .toEqual({ name: 'projects' })
  expect(database.get("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'trash_items'"))
    .toEqual({ name: 'trash_items' })
})

test('opening a database enables foreign keys and WAL', () => {
  const { database } = openTemporaryDatabase()

  expect(database.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
  expect(database.get('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' })
})

test('reopening keeps settings and applies no migration again', () => {
  const { database, path } = openTemporaryDatabase()
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'example', 'kept')
  database.close()
  databases.splice(databases.indexOf(database), 1)

  const reopened = openDatabase(path)
  databases.push(reopened)

  expect(reopened.get('PRAGMA user_version')).toEqual({ user_version: 8 })
  expect(reopened.get('SELECT value FROM settings WHERE key = ?', 'example'))
    .toEqual({ value: 'kept' })
  expect(reopened.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
  expect(reopened.get('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' })
})
