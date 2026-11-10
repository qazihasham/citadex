import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { duplicatesChannels } from '../shared/citadex'
import { openDatabase } from './database'
import { createDuplicates } from './duplicates'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'
import { registerDuplicatesHandlers } from './ipc'

test('Duplicates IPC rejects invalid ids, self-pairs and argument counts', () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-duplicates-ipc-'))
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerDuplicatesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createDuplicates(database))
    for (const args of [[], [null], [1], [''], ['  '], [{}], ['id', 'extra']]) {
      expect(() => handlers.get(duplicatesChannels.forSource)!({}, ...args)).toThrow(TypeError)
    }
    for (const channel of [duplicatesChannels.keepBoth, duplicatesChannels.replace]) {
      for (const args of [[], ['one'], [null, 'two'], ['one', 1], ['', 'two'], ['one', ' '], ['one', {}], ['one', 'one'], ['one', 'two', 'extra']]) {
        expect(() => handlers.get(channel)!({}, ...args)).toThrow(TypeError)
      }
    }
  } finally { database.close(); rmSync(root, { recursive: true, force: true }) }
})

test('Duplicates IPC returns a comparison and applies Keep both and Replace', () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-duplicates-ipc-'))
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(database)
    const library = createLibrary(database, { storageRoot: root, workspace, parser: { readBatch: async () => {} } })
    for (const [id, created, doi] of [['older', '2026-01-01', '10.1234/one'], ['newer', '2026-02-01', '10.1234/one'], ['old-replace', '2026-01-01', '10.1234/two'], ['new-replace', '2026-02-01', '10.1234/two']]) {
      database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, id, `${id}.pdf`, `${id}.pdf`, 'pdf', id, 'ready', created)
      library.setDetails(id, { doi })
    }
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerDuplicatesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createDuplicates(database))
    expect(handlers.get(duplicatesChannels.forSource)!({}, 'newer')).toMatchObject({ newer: { id: 'newer' }, older: { id: 'older' } })
    handlers.get(duplicatesChannels.keepBoth)!({}, 'newer', 'older')
    expect(handlers.get(duplicatesChannels.forSource)!({}, 'newer')).toBeNull()
    handlers.get(duplicatesChannels.replace)!({}, 'new-replace', 'old-replace')
    expect(workspace.trash()).toMatchObject([{ id: 'old-replace' }])
  } finally { database.close(); rmSync(root, { recursive: true, force: true }) }
})
