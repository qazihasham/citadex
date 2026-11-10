import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { openDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'
import { registerLibraryHandlers, registerWorkspaceHandlers } from './ipc'

test('Library Trash IPC validates arguments and exposes usage, deletion, orphan results and nullable restoration through preload', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-library-trash-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const workspace = createWorkspace(database)
    const notebook = workspace.create('Research')
    const library = createLibrary(database, {
      workspace, storageRoot: join(directory, 'storage'),
      parser: { async readBatch(items, onResult) {
        for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] })
      } },
    })
    const path = join(directory, 'research.docx')
    writeFileSync(path, 'research')
    const source = (await library.import(notebook.id, [path]))[0].source!
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const ipc = { handle(channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) { handlers.set(channel, handler) } }
    registerLibraryHandlers(ipc, library, { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) }, { readdirSync: () => [] })
    registerWorkspaceHandlers(ipc, workspace)

    for (const channel of ['library:source-usage', 'library:delete-from-library']) {
      expect(handlers.has(channel)).toBe(true)
      for (const invalid of [undefined, null, false, 3, {}, [], '', '   ']) {
        expect(() => handlers.get(channel)!({}, invalid)).toThrow(TypeError)
      }
    }
    for (const args of [[null, source.id], [notebook.id, 3], ['', source.id], [notebook.id, '   ']]) {
      expect(() => handlers.get('library:remove-from-notebook')!({}, ...args)).toThrow(TypeError)
    }
    let bridge: Citadex | undefined
    vi.doMock('electron', () => ({
      contextBridge: { exposeInMainWorld(_name: string, value: Citadex) { bridge = value } },
      ipcRenderer: { invoke: async (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args) },
      webUtils: { getPathForFile: () => '' },
    }))
    await import('../preload/index')

    expect(await bridge!.library.sourceUsage(source.id)).toEqual({ notebooks: [{ id: notebook.id, title: 'Research' }] })
    expect(await bridge!.library.removeFromNotebook(notebook.id, source.id)).toEqual({ orphaned: true })
    await bridge!.library.deleteFromLibrary(source.id)
    expect(await bridge!.library.sourceUsage(source.id)).toEqual({ notebooks: [] })
    expect(await bridge!.workspace.restoreTrashItem(source.id)).toBeNull()
    expect(await bridge!.library.listLibrary({})).toMatchObject([{ id: source.id }])
  } finally {
    vi.doUnmock('electron')
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
