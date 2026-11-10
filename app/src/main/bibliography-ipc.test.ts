import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { libraryChannels } from '../shared/citadex'
import type { Library } from './library'
import { registerLibraryHandlers } from './ipc'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

test('BibTeX export writes UTF-8 for a selection and returns its path and count', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-bibtex-ipc-'))
  directories.push(directory)
  const path = join(directory, 'refs.bib')
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const library = {
    exportBibtex: vi.fn((sourceIds: string[]) => `@article{${sourceIds.join(',')}}`),
    listLibrary: () => [{ id: 'one' }, { id: 'two' }],
    listNotebookSources: () => [{ id: 'one' }],
  } as unknown as Library
  const dialogs = {
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    showSaveDialog: vi.fn(async (options: { defaultPath: string; filters: { name: string; extensions: string[] }[] }) => {
      expect(options).toEqual({ defaultPath: 'citadex.bib', filters: [{ name: 'BibTeX', extensions: ['bib'] }] })
      return { canceled: false, filePath: path }
    }),
  }
  registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, library, dialogs, { readdirSync: () => [] })

  const result = await handlers.get(libraryChannels.exportBibtex)!({}, { sourceIds: ['one', 'two'] })

  expect(result).toEqual({ path, count: 2 })
  expect(library.exportBibtex).toHaveBeenCalledWith(['one', 'two'])
  expect(readFileSync(path, 'utf8')).toBe('@article{one,two}')
})

test('BibTeX export selects a Notebook or Library and returns null when cancelled', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const library = {
    exportBibtex: vi.fn(() => '@misc{entry}'),
    listLibrary: () => [{ id: 'all-1' }, { id: 'all-2' }],
    listNotebookSources: (id: string) => id === 'notebook' ? [{ id: 'note-1' }] : [],
  } as unknown as Library
  const dialogs = { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: vi.fn(async () => ({ canceled: true })) }
  registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, library, dialogs, { readdirSync: () => [] })

  expect(await handlers.get(libraryChannels.exportBibtex)!({}, { notebookId: 'notebook' })).toBeNull()
  expect(library.exportBibtex).not.toHaveBeenCalled()
  expect(await handlers.get(libraryChannels.exportBibtex)!({}, { all: true })).toBeNull()
  expect(library.exportBibtex).not.toHaveBeenCalled()
})

test('BibTeX import opens a filtered file dialog and returns the import report or null on cancel', async () => {
  const path = 'C:/papers/refs.bib'
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const report = { matched: 1, imported: 2, skipped: [] }
  const library = {
    importBibtex: vi.fn(async (filePath: string) => { expect(filePath).toBe(path); return report }),
  } as unknown as Library
  const dialogs = {
    showOpenDialog: vi.fn(async () => ({ canceled: false, filePaths: [path] })),
    showSaveDialog: async () => ({ canceled: true }),
  }
  registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, library, dialogs, { readdirSync: () => [] })

  expect(await handlers.get(libraryChannels.importBibtex)!({})).toEqual(report)
  expect(dialogs.showOpenDialog).toHaveBeenCalledWith({ properties: ['openFile'], filters: [{ name: 'BibTeX', extensions: ['bib'] }] })
  expect(library.importBibtex).toHaveBeenCalledWith(path)
  dialogs.showOpenDialog = vi.fn(async () => ({ canceled: true, filePaths: [] }))
  expect(await handlers.get(libraryChannels.importBibtex)!({})).toBeNull()
})
