import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { openDatabase } from './database'
import { registerArtifactThemeHandlers, registerDuplicatesHandlers, registerJobsHandlers, registerLibraryHandlers, registerLineUpHandlers, registerRolesHandlers, registerSettingsHandlers, registerSetupHandlers, registerTagsHandlers, registerWorkspaceHandlers } from './ipc'
import { createSettings } from './settings'
import { createLineUp } from './line-up'
import { createWorkspace } from './workspace'
import { createSetupService } from './setup-service'
import { defaultSetupPaths } from './setup'
import { createTags } from './tags'
import { NotebookOnlySourceError } from './library'
import { createDuplicates } from './duplicates'
import { createArtifactThemes } from './artifact-themes'

test('Note-Source IPC validates ids and delegates the three Workspace operations', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const directory = mkdtempSync(join(tmpdir(), 'citadex-note-source-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const workspace = createWorkspace(database)
    const turn = vi.spyOn(workspace, 'turnNoteIntoSource').mockResolvedValue({ id: 'source' } as never)
    const update = vi.spyOn(workspace, 'updateNoteSource').mockResolvedValue({ id: 'source' } as never)
    const lookup = vi.spyOn(workspace, 'noteSource').mockReturnValue(null)
    registerWorkspaceHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, workspace)
    for (const channel of ['workspace:turn-note-into-source', 'workspace:update-note-source', 'workspace:note-source']) {
      expect(handlers.has(channel)).toBe(true)
      for (const bad of [undefined, null, 1, {}, [], '', '  ']) expect(() => handlers.get(channel)!({}, bad)).toThrow(TypeError)
    }
    expect(turn).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    await expect(handlers.get('workspace:turn-note-into-source')!({}, 'note')).resolves.toEqual({ id: 'source' })
    await expect(handlers.get('workspace:update-note-source')!({}, 'note')).resolves.toEqual({ id: 'source' })
    expect(handlers.get('workspace:note-source')!({}, 'note')).toBeNull()
    expect(turn).toHaveBeenCalledWith('note')
    expect(update).toHaveBeenCalledWith('note')
    expect(lookup).toHaveBeenCalledWith('note')
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('Artifact theme IPC exposes theme and Illustration style operations with argument validation', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const directory = mkdtempSync(join(tmpdir(), 'citadex-artifact-theme-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const store = createArtifactThemes(database)
    registerArtifactThemeHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, store)
    expect(handlers.get('artifact-themes:get-default')!({})).toMatchObject({ id: 'paper' })
    expect(() => handlers.get('artifact-themes:get')!({}, '')).toThrow(TypeError)
    const created = handlers.get('artifact-themes:create')!({}, 'paper', 'IPC copy') as { id: string }
    expect(handlers.get('artifact-themes:get')!({}, created.id)).toMatchObject({ name: 'IPC copy' })
    const style = handlers.get('illustration-styles:create')!({}, 'vector', 'IPC style') as { id: string }
    expect(handlers.get('artifact-themes:snapshot')!({}, 'paper', style.id)).toMatchObject({ style: { id: style.id } })
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('Slides Job IPC validates renderer input and creates the Artifact theme snapshot in main', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-job-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const themes = createArtifactThemes(database)
    const enqueue = vi.fn((input: unknown) => input)
    const jobs = { enqueue } as never
    registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, jobs, undefined,
      (_notebookId, sourceId) => sourceId === 'source-1', undefined, themes)
    const startSlides = handlers.get('jobs:start-slides')!
    const illustrationStyleId = themes.listStyles()[0].id
    const input = { sourceIds: ['source-1'], slideCount: 12, focus: 'Compare the methods', slideInstructions: 'Use concise bullets.', themeId: 'paper', illustrationStyleId }
    startSlides({}, 'notebook-1', input)
    expect(enqueue).toHaveBeenCalledWith({ notebookId: 'notebook-1', type: 'slides', title: 'Slides', input: {
      sourceIds: ['source-1'], slideCount: 12, focus: 'Compare the methods', slideInstructions: 'Use concise bullets.', snapshot: themes.snapshot('paper', illustrationStyleId),
    } })
    expect(() => startSlides({}, 'notebook-1', { ...input, snapshot: { theme: {}, style: {} } })).toThrow(TypeError)
    expect(() => startSlides({}, 'notebook-1', { ...input, themeId: 'missing' })).toThrow()
    expect(() => startSlides({}, 'notebook-1', { ...input, illustrationStyleId: 'missing' })).toThrow()
    expect(() => startSlides({}, 'notebook-1', { ...input, focus: 'x'.repeat(2001) })).toThrow(TypeError)
    expect(() => startSlides({}, 'notebook-1', { ...input, slideInstructions: 'x'.repeat(2001) })).toThrow(TypeError)
    expect(() => startSlides({}, 'notebook-1', { ...input, slideInstructions: undefined })).toThrow(TypeError)
    expect(() => startSlides({}, 'notebook-1', { ...input, sourceIds: ['other-source'] })).toThrow(TypeError)
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('Video Job IPC validates renderer input and builds the full Video input in main', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-job-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const themes = createArtifactThemes(database)
    const enqueue = vi.fn((input: unknown) => input)
    registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, { enqueue } as never, undefined,
      (_notebookId, sourceId) => sourceId === 'source-1', undefined, themes)
    const startVideo = handlers.get('jobs:start-video')!
    const illustrationStyleId = themes.listStyles()[0].id
    const input = { sourceIds: ['source-1'], focus: ' Compare ', slideInstructions: 'Use concise bullets.', themeId: 'paper', illustrationStyleId, lengthMinutes: 7, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'ryan', showCitations: true, showLaser: false }
    startVideo({}, 'notebook-1', input)
    expect(enqueue).toHaveBeenCalledWith({ notebookId: 'notebook-1', type: 'video', title: 'Video', input: {
      sourceIds: ['source-1'], focus: 'Compare', slideInstructions: 'Use concise bullets.', snapshot: themes.snapshot('paper', illustrationStyleId),
      lengthMinutes: 7, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'ryan', showCitations: true, showLaser: false,
    } })
    const bad = (patch: Record<string, unknown>) => expect(() => startVideo({}, 'notebook-1', { ...input, ...patch })).toThrow()
    bad({ snapshot: {} }); bad({ themeId: 'missing' }); bad({ illustrationStyleId: 'missing' })
    bad({ focus: 'x'.repeat(2001) }); bad({ slideInstructions: undefined }); bad({ sourceIds: ['other-source'] }); bad({ sourceIds: [] })
    for (const lengthMinutes of [0, 61, 2.5, '10', NaN]) bad({ lengthMinutes })
    bad({ format: '4:3' }); bad({ teachingStyle: 'Hard' }); bad({ showCitations: 'yes' }); bad({ showCitations: undefined }); bad({ showLaser: 'yes' }); bad({ showLaser: undefined })
    bad({ presenterVoiceId: '' }); bad({ presenterVoiceId: 1 })
    expect(() => startVideo({}, '', input)).toThrow(TypeError)
    expect(() => startVideo({}, 'notebook-1')).toThrow(TypeError)
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('Slides to video IPC validates renderer input, checks the deck Source and adds the default theme snapshot in main', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-video-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const themes = createArtifactThemes(database)
    const enqueue = vi.fn((input: unknown) => input)
    const inNotebook = vi.fn((notebookId: string, sourceId: string) => notebookId === 'notebook-1' && ['deck-1', 'source-1', 'source-2', 'notes'].includes(sourceId))
    const isDeck = vi.fn((notebookId: string, sourceId: string) => notebookId === 'notebook-1' && sourceId === 'deck-1')
    registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, { enqueue } as never, undefined, inNotebook, undefined, themes, isDeck)
    const start = handlers.get('jobs:start-slides-video')!
    const input = { deckSourceId: 'deck-1', sourceIds: ['source-1'], focus: ' Compare ', lengthMinutes: 7, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'ryan', showCitations: true, showLaser: false }
    start({}, 'notebook-1', input)
    expect(enqueue).toHaveBeenCalledWith({ notebookId: 'notebook-1', type: 'slides-video', title: 'Video', input: {
      deckSourceId: 'deck-1', sourceIds: ['source-1'], focus: 'Compare', snapshot: themes.snapshot(themes.getDefaultTheme().id),
      lengthMinutes: 7, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'ryan', showCitations: true, showLaser: false,
    } })
    // The other Sources may be none, and the deck is never listed twice.
    start({}, 'notebook-1', { ...input, sourceIds: [] })
    expect(enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ input: expect.objectContaining({ sourceIds: [] }) }))
    start({}, 'notebook-1', { ...input, sourceIds: ['deck-1', 'source-2'], focus: undefined })
    expect(enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ input: expect.not.objectContaining({ focus: expect.anything() }) }))
    expect(enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ input: expect.objectContaining({ sourceIds: ['source-2'] }) }))
    const calls = enqueue.mock.calls.length
    const bad = (patch: Record<string, unknown>) => expect(() => start({}, 'notebook-1', { ...input, ...patch })).toThrow(TypeError)
    // The deck must be a ready pdf or pptx Source of this Notebook; every other id must belong to it too.
    bad({ deckSourceId: 'source-1' }); bad({ deckSourceId: 'elsewhere' }); bad({ deckSourceId: '' }); bad({ deckSourceId: 4 }); bad({ deckSourceId: undefined })
    bad({ sourceIds: ['other-source'] }); bad({ sourceIds: 'source-1' }); bad({ sourceIds: undefined }); bad({ sourceIds: [''] }); bad({ sourceIds: [3] })
    bad({ focus: 'x'.repeat(2001) }); bad({ focus: 4 })
    for (const lengthMinutes of [0, 61, 2.5, '10', NaN, undefined]) bad({ lengthMinutes })
    bad({ format: '4:3' }); bad({ teachingStyle: 'Hard' }); bad({ showCitations: 'yes' }); bad({ showCitations: undefined }); bad({ showLaser: 'yes' }); bad({ showLaser: undefined })
    bad({ presenterVoiceId: '' }); bad({ presenterVoiceId: 1 })
    // No theme or Illustration choice in this mode, and nothing else the renderer might smuggle in.
    bad({ themeId: 'paper' }); bad({ illustrationStyleId: 'x' }); bad({ snapshot: {} }); bad({ slideInstructions: '' })
    expect(() => start({}, 'other-notebook', input)).toThrow(TypeError)
    expect(() => start({}, '', input)).toThrow(TypeError)
    expect(() => start({}, 'notebook-1')).toThrow(TypeError)
    expect(() => start({}, 'notebook-1', [])).toThrow(TypeError)
    expect(() => start({}, 'notebook-1', input, 'extra')).toThrow(TypeError)
    expect(enqueue).toHaveBeenCalledTimes(calls)
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('Make video IPC validates renderer input and checks the Artifact is a Slides Artifact of the Notebook', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const enqueue = vi.fn((input: unknown) => input)
  const isSlides = vi.fn((notebookId: string, artifactId: string) => notebookId === 'notebook-1' && artifactId === 'slides-1')
  registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, { enqueue } as never, undefined, undefined, undefined, undefined, undefined, undefined, isSlides)
  const start = handlers.get('jobs:start-deck-video')!
  const input = { slidesArtifactId: 'slides-1', lengthMinutes: 7, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'ryan', showCitations: true, showLaser: false }
  start({}, 'notebook-1', input)
  expect(isSlides).toHaveBeenCalledWith('notebook-1', 'slides-1')
  expect(enqueue).toHaveBeenCalledWith({ notebookId: 'notebook-1', type: 'deck-video', title: 'Video', input })
  start({}, 'notebook-1', { ...input, format: '16:9', teachingStyle: 'Simple', showCitations: false, lengthMinutes: 60 })
  expect(enqueue).toHaveBeenLastCalledWith(expect.objectContaining({ input: expect.objectContaining({ format: '16:9', teachingStyle: 'Simple', showCitations: false, lengthMinutes: 60 }) }))
  const calls = enqueue.mock.calls.length
  const bad = (patch: Record<string, unknown>) => expect(() => start({}, 'notebook-1', { ...input, ...patch })).toThrow(TypeError)
  // The Artifact must be a Slides Artifact of this Notebook.
  bad({ slidesArtifactId: 'video-1' }); bad({ slidesArtifactId: 'elsewhere' }); bad({ slidesArtifactId: '' }); bad({ slidesArtifactId: '  ' }); bad({ slidesArtifactId: 4 }); bad({ slidesArtifactId: undefined })
  for (const lengthMinutes of [0, 61, 2.5, '10', NaN, undefined]) bad({ lengthMinutes })
  bad({ format: '4:3' }); bad({ format: undefined }); bad({ teachingStyle: 'Hard' }); bad({ showCitations: 'yes' }); bad({ showCitations: undefined }); bad({ showLaser: 'yes' }); bad({ showLaser: undefined })
  bad({ presenterVoiceId: '' }); bad({ presenterVoiceId: 1 }); bad({ presenterVoiceId: undefined })
  // The deck's theme, Illustrations, Sources and Focus are the Artifact's own: nothing else may be sent.
  bad({ themeId: 'paper' }); bad({ illustrationStyleId: 'x' }); bad({ snapshot: {} }); bad({ sourceIds: ['source-1'] }); bad({ focus: 'x' }); bad({ slideInstructions: '' }); bad({ deckSourceId: 'deck-1' })
  expect(() => start({}, 'other-notebook', input)).toThrow(TypeError)
  expect(() => start({}, '', input)).toThrow(TypeError)
  expect(() => start({}, 'notebook-1')).toThrow(TypeError)
  expect(() => start({}, 'notebook-1', null)).toThrow(TypeError)
  expect(() => start({}, 'notebook-1', [])).toThrow(TypeError)
  expect(() => start({}, 'notebook-1', input, 'extra')).toThrow(TypeError)
  expect(enqueue).toHaveBeenCalledTimes(calls)
  // Without the check there is no handler.
  const bare = new Map<string, unknown>()
  registerJobsHandlers({ handle: (channel, handler) => { bare.set(channel, handler) } }, { enqueue } as never)
  expect(bare.has('jobs:start-deck-video')).toBe(false)
})

test('Video format IPC checks the video is in the Notebook and lacks that format, and starts one Job per version', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const enqueue = vi.fn((input: unknown) => input)
  const list = vi.fn((): unknown[] => [])
  const videoFormats = vi.fn((notebookId: string, artifactId: string) => notebookId === 'notebook-1' && artifactId === 'video-1' ? { landscape: true, portrait: false }
    : notebookId === 'notebook-1' && artifactId === 'both' ? { landscape: true, portrait: true } : null)
  registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, { enqueue, list } as never, undefined, undefined, undefined, undefined, undefined, videoFormats)
  const start = handlers.get('jobs:start-video-format')!

  start({}, 'notebook-1', { artifactId: 'video-1', format: '9:16' })
  expect(enqueue).toHaveBeenCalledWith({ notebookId: 'notebook-1', type: 'video-format', title: 'Video', input: { artifactId: 'video-1', format: '9:16' } })

  const calls = enqueue.mock.calls.length
  const bad = (input: unknown, message?: string) => expect(() => start({}, 'notebook-1', input)).toThrow(message ? new TypeError(message) : TypeError)
  // The video must be a video of this Notebook that is missing that format.
  bad({ artifactId: 'video-1', format: '16:9' }, 'This video already has a 16:9 version')
  bad({ artifactId: 'both', format: '9:16' }, 'This video already has a 9:16 version')
  bad({ artifactId: 'unknown', format: '9:16' }, 'This video was not found in this Notebook')
  expect(() => start({}, 'other-notebook', { artifactId: 'video-1', format: '9:16' })).toThrow(TypeError)
  bad({ artifactId: '', format: '9:16' }); bad({ artifactId: 4, format: '9:16' }); bad({ format: '9:16' })
  bad({ artifactId: 'video-1', format: '4:3' }); bad({ artifactId: 'video-1', format: 'portrait' }); bad({ artifactId: 'video-1' })
  bad({ artifactId: 'video-1', format: '9:16', themeId: 'paper' })
  bad(null); bad([]); bad('video-1'); bad(undefined)
  expect(() => start({}, '', { artifactId: 'video-1', format: '9:16' })).toThrow(TypeError)
  expect(() => start({}, 'notebook-1')).toThrow(TypeError)
  expect(() => start({}, 'notebook-1', { artifactId: 'video-1', format: '9:16' }, 'extra')).toThrow(TypeError)
  expect(enqueue).toHaveBeenCalledTimes(calls)

  // A version that is already being made is not queued twice; a finished, failed or removed one does not block a new try.
  const job = (patch: Record<string, unknown>) => ({ type: 'video-format', state: 'queued', removed: false, input: { artifactId: 'video-1', format: '9:16' }, ...patch })
  for (const state of ['queued', 'running', 'waiting', 'paused']) {
    list.mockReturnValue([job({ state })])
    bad({ artifactId: 'video-1', format: '9:16' }, 'This version is already being made')
  }
  list.mockReturnValue([job({ state: 'failed' }), job({ state: 'cancelled' }), job({ state: 'done' }), job({ removed: true }), job({ type: 'video' }),
    job({ input: { artifactId: 'video-1', format: '16:9' } }), job({ input: { artifactId: 'other', format: '9:16' } })])
  start({}, 'notebook-1', { artifactId: 'video-1', format: '9:16' })
  expect(enqueue).toHaveBeenCalledTimes(calls + 1)
  expect(list).toHaveBeenCalledWith('notebook-1')
})

test('tag IPC validates kinds, ids, names and tag id arrays', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const directory = mkdtempSync(join(tmpdir(), 'citadex-tag-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    registerTagsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createTags(database))
    for (const [channel, args] of [
      ['tags:list', ['invalid']], ['tags:create', ['source', 4]], ['tags:create', ['invalid', 'Name']],
      ['tags:rename', [4, 'Name']], ['tags:rename', ['tag', null]], ['tags:delete', [null]],
      ['tags:usage', [4]], ['tags:source-tags', [false]], ['tags:set-source-tags', ['source', ['ok', 2]]],
      ['tags:notebook-tags', [4]], ['tags:set-notebook-tags', ['notebook', null]],
    ] as const) expect(() => handlers.get(channel)!({}, ...args)).toThrow(TypeError)
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('Library title and Notebook membership channels validate inputs and delegate', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const library = { enrichNow: () => {}, figures: () => [], snapshotNote: vi.fn(),
    import: async () => [], intake: async () => [], listNotebookSources: () => [], listLibrary: vi.fn(() => []), retry: async () => { throw new Error('unused') },
    viewerSource: () => ({ kind: 'pdf' as const, title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' }),
    details: vi.fn(() => ({} as never)), setDetails: vi.fn(() => ({} as never)), exportBibtex: vi.fn(() => ''), fillFromPdfMetadata: async () => ({} as never),
    sourceMediaPath: () => null, backfill: async () => {}, recover: async () => {}, backfillBibliographicDetails: async () => {}, importBibtex: async () => ({ matched: 0, imported: 0, skipped: [] }), reread: vi.fn(async () => ({} as never)), locate: vi.fn(() => ({} as never)), addToLibrary: vi.fn(() => ({} as never)), rename: vi.fn(), searchLibrary: vi.fn(() => []), recentLibrarySources: vi.fn(() => []),
    addToNotebook: vi.fn(), copyToNotebooks: vi.fn(() => ({ sourceId: 'source-1', added: [] })), copyManyToNotebooks: vi.fn(), moveToNotebook: vi.fn(() => ({ sourceId: 'source-1', orphaned: false })), addToLibraryAndCopy: vi.fn(() => ({ sourceId: 'source-1', added: [] })), addToLibraryAndMove: vi.fn(() => ({ sourceId: 'source-1', orphaned: false })), sourceUsage: vi.fn(() => ({ notebooks: [] })), usageOfMany: vi.fn(() => ({ sourceCount: 0, notebooks: [] })), deleteFromLibrary: vi.fn(), deleteManyFromLibrary: vi.fn(), removeFromNotebook: vi.fn(() => ({ orphaned: false })),
  }
  registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, library, { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) }, { readdirSync: () => [] })

  handlers.get('library:rename')!({}, 'source-1', '')
  handlers.get('library:search-library')!({}, 'notebook-1', 'method')
  handlers.get('library:recent-library-sources')!({}, 'notebook-1', 6)
  handlers.get('library:list-library')!({}, { sort: 'title', query: 'method', inNoNotebook: true })
  handlers.get('library:add-to-notebook')!({}, 'notebook-1', 'source-1')
  expect(handlers.get('library:copy-to-notebooks')!({}, 'source-1', ['notebook-1'])).toEqual({ ok: true, sourceId: 'source-1', added: [] })
  expect(handlers.get('library:move-to-notebook')!({}, 'source-1', 'notebook-1', 'notebook-2')).toEqual({ ok: true, sourceId: 'source-1', orphaned: false })
  vi.mocked(library.copyToNotebooks).mockImplementation(() => { throw new NotebookOnlySourceError() })
  vi.mocked(library.moveToNotebook).mockImplementation(() => { throw new NotebookOnlySourceError() })
  expect(handlers.get('library:copy-to-notebooks')!({}, 'source-1', ['notebook-1'])).toEqual({ ok: false, code: 'notebook-only' })
  expect(handlers.get('library:move-to-notebook')!({}, 'source-1', 'notebook-1', 'notebook-2')).toEqual({ ok: false, code: 'notebook-only' })
  handlers.get('library:add-to-library-and-copy')!({}, 'source-1', ['notebook-1'])
  handlers.get('library:add-to-library-and-move')!({}, 'source-1', 'notebook-1', 'notebook-2')
  handlers.get('library:remove-from-notebook')!({}, 'notebook-1', 'source-1')
  handlers.get('library:reread')!({}, 'source-1')
  handlers.get('library:locate')!({}, 'source-1', 'D:/papers/source.pdf', true)
  handlers.get('library:add-to-library')!({}, 'source-1')
  handlers.get('library:details')!({}, 'source-1')
  handlers.get('library:set-details')!({}, 'source-1', { year: '2024' })
  expect(library.rename).toHaveBeenCalledWith('source-1', '')
  expect(library.searchLibrary).toHaveBeenCalledWith('notebook-1', 'method')
  expect(library.recentLibrarySources).toHaveBeenCalledWith('notebook-1', 6)
  expect(library.listLibrary).toHaveBeenCalledWith({ sort: 'title', query: 'method', inNoNotebook: true })
  expect(library.addToNotebook).toHaveBeenCalledWith('notebook-1', 'source-1')
  expect(library.copyToNotebooks).toHaveBeenCalledWith('source-1', ['notebook-1'])
  expect(library.moveToNotebook).toHaveBeenCalledWith('source-1', 'notebook-1', 'notebook-2')
  expect(library.addToLibraryAndCopy).toHaveBeenCalledWith('source-1', ['notebook-1'])
  expect(library.addToLibraryAndMove).toHaveBeenCalledWith('source-1', 'notebook-1', 'notebook-2')
  expect(library.removeFromNotebook).toHaveBeenCalledWith('notebook-1', 'source-1')
  expect(library.reread).toHaveBeenCalledWith('source-1')
  expect(library.locate).toHaveBeenCalledWith('source-1', 'D:/papers/source.pdf', true)
  expect(library.addToLibrary).toHaveBeenCalledWith('source-1')
  expect(library.details).toHaveBeenCalledWith('source-1')
  expect(library.setDetails).toHaveBeenCalledWith('source-1', { year: '2024' })
  for (const [channel, args] of [
    ['library:rename', [1, 'title']], ['library:rename', ['source-1', 2]],
    ['library:search-library', ['notebook-1', null]], ['library:add-to-notebook', ['', 'source-1']],
    ['library:list-library', [null]], ['library:list-library', [{ sort: 'newest' }]], ['library:list-library', [{ tagId: 2 }]],
    ['library:list-library', [{ query: 4 }]], ['library:list-library', [{ inNoNotebook: 'yes' }]],
    ['library:remove-from-notebook', ['notebook-1', 2]],
    ['library:copy-to-notebooks', ['source-1', ['notebook-1', 2]]], ['library:copy-to-notebooks', ['', []]],
    ['library:move-to-notebook', ['source-1', 'notebook-1', '']],
    ['library:add-to-library-and-copy', ['source-1', ['']]], ['library:add-to-library-and-copy', ['source-1', null]],
    ['library:add-to-library-and-move', ['source-1', 2, 'notebook-2']],
    ['library:details', ['']], ['library:set-details', ['source-1', { unknown: 'value' }]],
    ['library:set-details', ['source-1', { authors: [{ given: 'Jane', family: 2 }] }]],
    ['library:locate', ['source-1', 'D:/papers/source.pdf', 'yes']],
  ] as const) expect(() => handlers.get(channel)!({}, ...args)).toThrow(TypeError)
})

test('registered settings and Roles channels work through the explicit preload bridge', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerSettingsHandlers({
      handle: (channel, handler) => { handlers.set(channel, handler) },
    }, createSettings(database))
    registerSetupHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createSetupService(createSettings(database), () => ({
      gpuMemoryMiB: async () => 12282, freeBytes: async () => 100 * 1024 ** 3, fileSize: async () => 1,
      selfTest: async () => ({ passed: true, detail: 'Ready' }),
    }), { mkdir: () => {} }))
    registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, {
      enrichNow: () => {}, figures: () => [], snapshotNote: async () => { throw new Error('unused') }, import: async () => [], intake: async () => [], listNotebookSources: () => [], listLibrary: () => [], rename: () => ({} as never), searchLibrary: () => [], recentLibrarySources: () => [], addToNotebook: () => ({} as never), copyToNotebooks: () => ({ sourceId: 'source-1', added: [] }), copyManyToNotebooks: () => {}, moveToNotebook: () => ({ sourceId: 'source-1', orphaned: false }), addToLibraryAndCopy: () => ({ sourceId: 'source-1', added: [] }), addToLibraryAndMove: () => ({ sourceId: 'source-1', orphaned: false }), sourceUsage: () => ({ notebooks: [] }), usageOfMany: () => ({ sourceCount: 0, notebooks: [] }), deleteFromLibrary: () => {}, deleteManyFromLibrary: () => {}, removeFromNotebook: () => ({ orphaned: false }), retry: async () => { throw new Error('unused') }, reread: async () => ({} as never), locate: () => ({} as never), addToLibrary: () => ({} as never), viewerSource: () => ({ kind: 'pdf', title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' }), details: () => ({} as never), setDetails: () => ({} as never), exportBibtex: () => '', importBibtex: async () => ({ matched: 0, imported: 0, skipped: [] }), fillFromPdfMetadata: async () => ({} as never), sourceMediaPath: () => null, backfill: async () => {}, recover: async () => {}, backfillBibliographicDetails: async () => {},
    }, { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) }, { readdirSync: () => [] })
    registerWorkspaceHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createWorkspace(database, () => 'notebook-1', () => new Date('2026-03-18T12:00:00.000Z')))
    registerTagsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createTags(database))
    registerDuplicatesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createDuplicates(database))
    for (const [id, sha256] of [['source-through-ipc', 'ipc-one'], ['source-two', 'ipc-two']]) database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, sha256, `${id}.pdf`, `${id}.pdf`, 'pdf', id, 'ready', '2026-03-18T12:00:00.000Z')
    registerRolesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createLineUp(database, undefined, () => 12282))
    registerLineUpHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createLineUp(database, undefined, () => 12282))

    expect([...handlers.keys()].sort()).toEqual(['duplicates:for-source', 'duplicates:keep-both', 'duplicates:replace', 'library:add-to-library', 'library:add-to-library-and-copy', 'library:add-to-library-and-move', 'library:add-to-notebook', 'library:browse-files', 'library:browse-folder', 'library:copy-many-to-notebooks', 'library:copy-to-notebooks', 'library:delete-from-library', 'library:delete-many-from-library', 'library:details', 'library:enrich-now', 'library:export-bibtex', 'library:figures', 'library:import', 'library:import-bibtex', 'library:list-library', 'library:list-notebook-sources', 'library:locate', 'library:move-to-notebook', 'library:recent-library-sources', 'library:remove-from-notebook', 'library:rename', 'library:reread', 'library:retry', 'library:search-library', 'library:set-details', 'library:source-usage', 'library:usage-of-many', 'library:viewer-source', 'line-up:get-default', 'line-up:host-count-options', 'line-up:set-host', 'line-up:set-host-count', 'roles:add', 'roles:delete', 'roles:list', 'roles:restore-all', 'roles:restore-default', 'roles:update', 'roles:usage', 'settings:get', 'settings:set', 'settings:slides-defaults', 'settings:video-defaults', 'setup:check', 'setup:complete', 'setup:illustration-models-available', 'setup:paths', 'tags:add-tag-to-sources', 'tags:create', 'tags:delete', 'tags:list', 'tags:notebook-tags', 'tags:remove-tag-from-sources', 'tags:rename', 'tags:set-notebook-tags', 'tags:set-source-tags', 'tags:source-tags', 'tags:usage', 'voices:list', 'workspace:append-answer-to-note', 'workspace:change-project-color', 'workspace:chat-source-selection', 'workspace:create', 'workspace:create-chat', 'workspace:create-note', 'workspace:create-project', 'workspace:delete-chat', 'workspace:delete-forever', 'workspace:delete-note', 'workspace:delete-notebook', 'workspace:delete-project', 'workspace:empty-trash', 'workspace:get-note', 'workspace:list', 'workspace:list-chats', 'workspace:list-notes', 'workspace:list-projects', 'workspace:move-to-project', 'workspace:note-citation', 'workspace:note-source', 'workspace:open', 'workspace:recent-notebooks', 'workspace:rename', 'workspace:rename-chat', 'workspace:rename-note', 'workspace:rename-project', 'workspace:restore-trash-item', 'workspace:save-answer-to-new-note', 'workspace:save-note', 'workspace:select-new-source-in-all-chats', 'workspace:set-chat-source-selection', 'workspace:set-first-question', 'workspace:set-studio-source-selection', 'workspace:studio-source-selection', 'workspace:trash', 'workspace:turn-note-into-source', 'workspace:update-note-source'])
    expect(await handlers.get('setup:paths')!({})).toEqual(defaultSetupPaths)
    expect(await handlers.get('settings:get')!({}, 'example')).toBeNull()
    expect(await handlers.get('settings:set')!({}, 'example', 'Citadex Notebook')).toBeUndefined()
    expect(await handlers.get('settings:get')!({}, 'example')).toBe('Citadex Notebook')

    registerArtifactThemeHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createArtifactThemes(database))
    let bridge: Citadex | undefined
    const listeners = new Map<string, (event: unknown, source: unknown) => void>()
    vi.doMock('electron', () => ({
      contextBridge: {
        exposeInMainWorld(name: string, value: Citadex) {
          expect(name).toBe('citadex')
          bridge = value
        },
      },
      ipcRenderer: {
        async invoke(channel: string, ...args: unknown[]) {
          return handlers.get(channel)!({}, ...args)
        },
        on(channel: string, listener: (event: unknown, source: unknown) => void) { listeners.set(channel, listener) },
        removeListener(channel: string) { listeners.delete(channel) },
      },
      webUtils: { getPathForFile: (file: File) => `D:/dropped/${file.name}` },
    }))
    await import('../preload/index')

    expect(bridge).toBeDefined()
    const copiedTheme = await bridge!.artifactThemes.create('paper', 'Palette bridge copy')
    await bridge!.artifactThemes.update('paper', { illustrationPalette: 'current parent colours through IPC' })
    await bridge!.artifactThemes.update(copiedTheme.id, { illustrationPalette: 'edited child colours' })
    expect(await bridge!.artifactThemes.restoreIllustrationPalette(copiedTheme.id)).toMatchObject({ id: copiedTheme.id, illustrationPalette: 'current parent colours through IPC' })
    expect(await bridge!.artifactThemes.get(copiedTheme.id)).toMatchObject({ illustrationPalette: 'current parent colours through IPC' })
    await expect(bridge!.artifactThemes.restoreIllustrationPalette('')).rejects.toThrow(TypeError)
    expect(await bridge!.library.enrichNow('source-through-ipc')).toBeUndefined()
    expect(await bridge!.library.figures('source-through-ipc')).toEqual([])
    expect(Object.keys(bridge!).sort()).toEqual(['artifactThemes', 'artifacts', 'chat', 'closeWarning', 'duplicates', 'illustrationModels', 'jobs', 'library', 'lineUp', 'roles', 'settings', 'setup', 'tags', 'voices', 'workspace'])
    expect(Object.keys(bridge!.duplicates).sort()).toEqual(['forSource', 'keepBoth', 'replace'])
    expect(await bridge!.duplicates.forSource('source-through-ipc')).toBeNull()
    await expect(bridge!.duplicates.keepBoth('', 'source-two')).rejects.toThrow(TypeError)
    await expect(bridge!.duplicates.replace('source-through-ipc', '')).rejects.toThrow(TypeError)
    expect(Object.keys(bridge!.tags).sort()).toEqual(['addTagToSources', 'create', 'delete', 'list', 'notebookTags', 'removeTagFromSources', 'rename', 'setNotebookTags', 'setSourceTags', 'sourceTags', 'usage'])
    expect(await bridge!.tags.create('source', 'Methods')).toMatchObject({ name: 'Methods' })
    expect(await bridge!.tags.list('source')).toMatchObject([{ name: 'Methods', usageCount: 0 }])
    const sourceTag = (await bridge!.tags.list('source'))[0]
    await bridge!.tags.addTagToSources(sourceTag.id, ['source-through-ipc', 'source-two'])
    expect(await bridge!.tags.sourceTags('source-through-ipc')).toEqual([{ id: sourceTag.id, name: 'Methods' }])
    await bridge!.tags.removeTagFromSources(sourceTag.id, ['source-through-ipc', 'source-two'])
    await expect(bridge!.tags.addTagToSources(sourceTag.id, [])).rejects.toThrow(TypeError)
    await expect(bridge!.tags.removeTagFromSources(sourceTag.id, [''])).rejects.toThrow(TypeError)
    expect(await bridge!.setup.paths()).toEqual(defaultSetupPaths)
    expect(await bridge!.setup.check(defaultSetupPaths)).toHaveLength(6)
    await bridge!.setup.complete(defaultSetupPaths, false)
    expect(await bridge!.settings.get('setup.completedAt')).toBeTruthy()
    expect(Object.keys(bridge!.library).sort()).toEqual(['addToLibrary', 'addToLibraryAndCopy', 'addToLibraryAndMove', 'addToNotebook', 'browseFiles', 'browseFolder', 'copyManyToNotebooks', 'copyToNotebooks', 'deleteFromLibrary', 'deleteManyFromLibrary', 'details', 'enrichNow', 'exportBibtex', 'figures', 'getPathForFile', 'import', 'importBibtex', 'listLibrary', 'listNotebookSources', 'locate', 'moveToNotebook', 'onStateChange', 'recentLibrarySources', 'removeFromNotebook', 'rename', 'reread', 'retry', 'searchLibrary', 'setDetails', 'sourceUsage', 'usageOfMany', 'viewerSource'])
    expect(await bridge!.library.listLibrary({ sort: 'added' })).toEqual([])
    expect(await bridge!.library.recentLibrarySources('notebook-1', 6)).toEqual([])
    expect(await bridge!.library.browseFiles()).toEqual([])
    expect(await bridge!.library.browseFolder()).toEqual([])
    expect(await bridge!.library.viewerSource('source-1')).toEqual({ kind: 'pdf', title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' })
    expect(await bridge!.library.details('source-through-ipc')).toEqual({})
    expect(await bridge!.library.setDetails('source-through-ipc', { year: '2024' })).toEqual({})
    expect(bridge!.library.getPathForFile(new File([''], 'paper.pdf'))).toBe('D:/dropped/paper.pdf')
    const stateChanges: unknown[] = []
    const unsubscribe = bridge!.library.onStateChange(source => stateChanges.push(source))
    const sourceUpdate = { id: 'source-through-event', state: 'ready', notebookIds: ['notebook-1', 'notebook-2'] }
    listeners.get('library:state-changed')!({}, sourceUpdate)
    expect(stateChanges).toEqual([sourceUpdate])
    unsubscribe()
    expect(listeners.has('library:state-changed')).toBe(false)
    expect(Object.keys(bridge!.workspace).sort()).toEqual(['appendAnswerToNote', 'changeProjectColor', 'chatSourceSelection', 'create', 'createChat', 'createNote', 'createProject', 'deleteChat', 'deleteForever', 'deleteNote', 'deleteNotebook', 'deleteProject', 'emptyTrash', 'getNote', 'list', 'listChats', 'listNotes', 'listProjects', 'moveToProject', 'noteCitation', 'noteSource', 'open', 'recentNotebooks', 'rename', 'renameChat', 'renameNote', 'renameProject', 'restoreTrashItem', 'saveAnswerToNewNote', 'saveNote', 'selectNewSourceInAllChats', 'setChatSourceSelection', 'setFirstQuestion', 'setStudioSourceSelection', 'studioSourceSelection', 'trash', 'turnNoteIntoSource', 'updateNoteSource'])
    const notebook = await bridge!.workspace.create({ title: '  Cognitive science  ' })
    expect(notebook).toEqual({ id: 'notebook-1', title: 'Cognitive science', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] })
    expect(await bridge!.workspace.list()).toEqual([notebook])
    expect(await bridge!.workspace.recentNotebooks()).toEqual([notebook])
    expect(await bridge!.workspace.rename(notebook.id, { title: 'Learning research' })).toMatchObject({ title: 'Learning research' })
    expect(await bridge!.workspace.open(notebook.id)).toMatchObject({ lastOpened: '2026-03-18T12:00:00.000Z' })
    const chat = await bridge!.workspace.createChat(notebook.id)
    const note = await bridge!.workspace.createNote(notebook.id)
    expect(await bridge!.workspace.listNotes(notebook.id)).toEqual([note])
    expect(await bridge!.workspace.saveNote(note.id, '# IPC note\n[[cite:abc]] $x^2$\n')).toMatchObject({ markdown: '# IPC note\n[[cite:abc]] $x^2$\n', title: 'IPC note' })
    expect(await bridge!.workspace.getNote(note.id)).toMatchObject({ title: 'IPC note' })
    expect(await bridge!.workspace.renameNote(note.id, 'Custom note')).toMatchObject({ title: 'Custom note', customTitle: true })
    await bridge!.workspace.deleteNote(note.id)
    expect(await bridge!.workspace.trash()).toMatchObject([{ id: note.id, kind: 'Note', title: 'Custom note' }])
    await bridge!.workspace.restoreTrashItem(note.id)
    database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'source-through-ipc')
    database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'source-two')
    expect(await bridge!.workspace.listChats(notebook.id)).toEqual([chat])
    await bridge!.workspace.selectNewSourceInAllChats(notebook.id, 'source-through-ipc')
    expect(await bridge!.workspace.chatSourceSelection(chat.id)).toEqual(['source-through-ipc'])
    await bridge!.workspace.setChatSourceSelection(chat.id, ['source-two'])
    expect(await bridge!.workspace.chatSourceSelection(chat.id)).toEqual(['source-two'])
    expect(await bridge!.workspace.studioSourceSelection(notebook.id)).toEqual(['source-through-ipc', 'source-two'])
    await bridge!.workspace.setStudioSourceSelection(notebook.id, ['source-two'])
    expect(await bridge!.workspace.studioSourceSelection(notebook.id)).toEqual(['source-two'])
    expect(await bridge!.workspace.setFirstQuestion(chat.id, 'How does language shape memory?')).toMatchObject({ title: 'How does language shape memory?' })
    expect(await bridge!.workspace.renameChat(chat.id, { title: 'Memory and language' })).toMatchObject({ title: 'Memory and language' })
    await bridge!.workspace.deleteChat(chat.id)
    expect(await bridge!.workspace.trash()).toMatchObject([{ id: chat.id, kind: 'Chat', title: 'Memory and language' }])
    await bridge!.workspace.restoreTrashItem(chat.id)
    expect(await bridge!.workspace.listChats(notebook.id)).toHaveLength(1)
    await bridge!.workspace.deleteNotebook(notebook.id)
    expect(await bridge!.workspace.trash()).toMatchObject([{ id: notebook.id, kind: 'Notebook', title: 'Learning research' }])
    await bridge!.workspace.restoreTrashItem(notebook.id)
    await bridge!.workspace.deleteNotebook(notebook.id)
    await bridge!.workspace.deleteForever(notebook.id)
    expect(await bridge!.workspace.trash()).toEqual([])
    expect(Object.keys(bridge!.voices)).toEqual(['list'])
    expect(Object.keys(bridge!.lineUp).sort()).toEqual(['getDefault', 'hostCountOptions', 'setHost', 'setHostCount'])
    expect((await bridge!.voices.list()).map((voice) => voice.id)).toEqual(['david', 'siren', 'lauren', 'jarnathan', 'ryan', 'hope', 'jessica', 'karina', 'mike'])
    expect((await bridge!.lineUp.getDefault()).hostCount).toBe(2)
    expect(await bridge!.lineUp.hostCountOptions()).toEqual([{ hosts: 2, allowed: true }, { hosts: 3, allowed: true }, { hosts: 4, allowed: true }])
    await bridge!.lineUp.setHostCount(4)
    await bridge!.lineUp.setHost(1, { voiceId: 'lauren', roleId: 'skeptic' })
    expect(await bridge!.lineUp.getDefault()).toEqual({ hostCount: 4, effectiveHostCount: 4, hosts: [
      { slot: 1, voiceId: 'lauren', roleId: 'skeptic' },
      { slot: 2, voiceId: 'ryan', roleId: 'curious-co-host' },
      { slot: 3, voiceId: 'siren', roleId: 'skeptic' },
      { slot: 4, voiceId: 'jarnathan', roleId: 'practitioner' },
    ] })
    expect(Object.keys(bridge!.settings).sort()).toEqual(['get', 'set', 'slidesDefaults', 'videoDefaults'])
    await bridge!.settings.set('example', 'Through the bridge')
    expect(await bridge!.settings.get('example')).toBe('Through the bridge')
    expect(await bridge!.settings.get('missing')).toBeNull()
    expect(await bridge!.settings.videoDefaults()).toEqual({ presenterVoiceId: 'ryan', lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard' })
    expect(await bridge!.settings.slidesDefaults()).toEqual({ instructions: '', slideCount: 12 })
    expect(Object.keys(bridge!.roles).sort()).toEqual(['add', 'delete', 'list', 'restoreAll', 'restoreDefault', 'update', 'usage'])
    expect(await bridge!.roles.usage('skeptic')).toEqual([
      { slot: 1, fallbackRole: { id: 'lead', name: 'Lead' } },
      { slot: 3, fallbackRole: { id: 'lead', name: 'Lead' } },
    ])
    expect((await bridge!.roles.list()).map((role) => role.name)).toEqual(['Lead', 'Curious co-host', 'Skeptic', 'Practitioner', 'Connector', 'Summariser'])
    const role = await bridge!.roles.add({ name: '  Historian  ', instructions: '' })
    expect(role).toEqual({ id: expect.any(String), name: 'Historian', instructions: '', predefined: false, matchesDefaults: false })
    const updated = await bridge!.roles.update(role.id, { name: 'Reviewer', instructions: 'Check the evidence.' })
    expect((await bridge!.roles.list())[6]).toEqual(updated)
    expect(updated).toEqual({ ...role, name: 'Reviewer', instructions: 'Check the evidence.' })
  } finally {
    vi.doUnmock('electron')
    database.close()
    rmSync(directory, { recursive: true })
  }
})

test('Workspace channels validate ids and Notebook titles before invoking Workspace', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const workspace = { turnNoteIntoSource: vi.fn(), updateNoteSource: vi.fn(), noteSource: vi.fn(), list: vi.fn(() => []), recentNotebooks: vi.fn(() => []), recordActivity: vi.fn(), create: vi.fn(), rename: vi.fn(), open: vi.fn(), listProjects: vi.fn(() => []), createProject: vi.fn(), renameProject: vi.fn(), changeProjectColor: vi.fn(), moveToProject: vi.fn(), deleteProject: vi.fn(), deleteNotebook: vi.fn(), trash: vi.fn(() => []), restoreTrashItem: vi.fn(), deleteForever: vi.fn(), emptyTrash: vi.fn(), purgeExpired: vi.fn(), listChats: vi.fn(() => []), createChat: vi.fn(), renameChat: vi.fn(), setFirstQuestion: vi.fn(), deleteChat: vi.fn(), listNotes: vi.fn(() => []), createNote: vi.fn(), getNote: vi.fn(), saveNote: vi.fn(), renameNote: vi.fn(), saveAnswerToNewNote: vi.fn(), appendAnswerToNote: vi.fn(), noteCitation: vi.fn(), deleteNote: vi.fn(), chatSourceSelection: vi.fn(() => []), setChatSourceSelection: vi.fn(), studioSourceSelection: vi.fn(() => []), setStudioSourceSelection: vi.fn(), selectNewSourceInAllChats: vi.fn() }
  registerWorkspaceHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, workspace)

  for (const input of [undefined, null, [], 'Notebook', 12, {}, { title: 12 }]) {
    expect(() => handlers.get('workspace:create')!({}, input)).toThrow(TypeError)
    expect(() => handlers.get('workspace:rename')!({}, 'notebook-1', input)).toThrow(TypeError)
  }
  for (const id of [undefined, null, 12, {}, []]) {
    expect(() => handlers.get('workspace:rename')!({}, id, { title: 'Draft' })).toThrow(TypeError)
    expect(() => handlers.get('workspace:open')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:delete-notebook')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:restore-trash-item')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:delete-forever')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:list-chats')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:list-notes')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:create-note')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:get-note')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:delete-note')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:save-note')!({}, id, 'md')).toThrow(TypeError)
    expect(() => handlers.get('workspace:rename-note')!({}, id, 'title')).toThrow(TypeError)
    expect(() => handlers.get('workspace:save-answer-to-new-note')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:append-answer-to-note')!({}, id, 'note-1')).toThrow(TypeError)
    expect(() => handlers.get('workspace:note-citation')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:create-chat')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:delete-chat')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:chat-source-selection')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:studio-source-selection')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('workspace:set-studio-source-selection')!({}, id, ['source-1'])).toThrow(TypeError)
    expect(() => handlers.get('workspace:rename-chat')!({}, id, { title: 'Draft' })).toThrow(TypeError)
    expect(() => handlers.get('workspace:set-first-question')!({}, id, 'Question')).toThrow(TypeError)
    expect(() => handlers.get('workspace:set-chat-source-selection')!({}, id, ['source-1'])).toThrow(TypeError)
    expect(() => handlers.get('workspace:select-new-source-in-all-chats')!({}, id, 'source-1')).toThrow(TypeError)
  }
  for (const value of [undefined, null, 2, {}]) {
    expect(() => handlers.get('workspace:append-answer-to-note')!({}, 'answer-1', value)).toThrow(TypeError)
  }
  for (const input of [undefined, null, [], 'Chat', 12, {}, { title: 12 }]) expect(() => handlers.get('workspace:rename-chat')!({}, 'chat-1', input)).toThrow(TypeError)
  for (const value of [undefined, null, 2, {}]) {
    expect(() => handlers.get('workspace:save-note')!({}, 'note-1', value)).toThrow(TypeError)
    expect(() => handlers.get('workspace:rename-note')!({}, 'note-1', value)).toThrow(TypeError)
  }
  for (const ids of [undefined, null, {}, ['source-1', 2]]) expect(() => handlers.get('workspace:set-chat-source-selection')!({}, 'chat-1', ids)).toThrow(TypeError)
  for (const ids of [undefined, null, {}, ['source-1', 2]]) expect(() => handlers.get('workspace:set-studio-source-selection')!({}, 'notebook-1', ids)).toThrow(TypeError)
  expect(() => handlers.get('workspace:select-new-source-in-all-chats')!({}, 'notebook-1', 4)).toThrow(TypeError)
  expect(workspace.create).not.toHaveBeenCalled()
  expect(workspace.rename).not.toHaveBeenCalled()
  expect(workspace.open).not.toHaveBeenCalled()
  expect(workspace.createChat).not.toHaveBeenCalled()
  expect(workspace.renameChat).not.toHaveBeenCalled()
  expect(workspace.setFirstQuestion).not.toHaveBeenCalled()
  expect(workspace.deleteChat).not.toHaveBeenCalled()
  expect(workspace.setChatSourceSelection).not.toHaveBeenCalled()
  expect(workspace.selectNewSourceInAllChats).not.toHaveBeenCalled()
})

test('Library channels validate file paths and ids before invoking the Library', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const library = { enrichNow: () => {}, figures: () => [], snapshotNote: vi.fn(), import: vi.fn(async () => []), intake: vi.fn(async () => [{ outcome: 'added' as const }]), listNotebookSources: vi.fn(() => []), listLibrary: vi.fn(() => []), rename: vi.fn(), searchLibrary: vi.fn(() => []), recentLibrarySources: vi.fn(() => []), addToNotebook: vi.fn(), copyToNotebooks: vi.fn(() => ({ sourceId: 'source-1', added: [] })), copyManyToNotebooks: vi.fn(), moveToNotebook: vi.fn(() => ({ sourceId: 'source-1', orphaned: false })), addToLibraryAndCopy: vi.fn(() => ({ sourceId: 'source-1', added: [] })), addToLibraryAndMove: vi.fn(() => ({ sourceId: 'source-1', orphaned: false })), sourceUsage: vi.fn(() => ({ notebooks: [] })), usageOfMany: vi.fn(() => ({ sourceCount: 0, notebooks: [] })), deleteFromLibrary: vi.fn(), deleteManyFromLibrary: vi.fn(), removeFromNotebook: vi.fn(() => ({ orphaned: false })), retry: vi.fn(), reread: vi.fn(), locate: vi.fn(), addToLibrary: vi.fn(), viewerSource: vi.fn(() => ({ kind: 'pdf' as const, title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' })), details: vi.fn(() => ({} as never)), setDetails: vi.fn(() => ({} as never)), exportBibtex: vi.fn(() => ''), importBibtex: vi.fn(async () => ({ matched: 0, imported: 0, skipped: [] })), fillFromPdfMetadata: vi.fn(async () => ({} as never)), sourceMediaPath: vi.fn(() => null), backfill: vi.fn(async () => {}), recover: vi.fn(async () => {}), backfillBibliographicDetails: vi.fn(async () => {}) }
  registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, library,
    { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) }, { readdirSync: () => [] })
  for (const notebookId of [undefined, null, 12]) expect(() => handlers.get('library:import')!({}, notebookId, ['a.pdf'])).toThrow(TypeError)
  for (const paths of [undefined, null, 'a.pdf', ['a.pdf', 2]]) expect(() => handlers.get('library:import')!({}, 'notebook-1', paths)).toThrow(TypeError)
  for (const id of [undefined, null, 12]) {
    expect(() => handlers.get('library:list-notebook-sources')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('library:retry')!({}, id)).toThrow(TypeError)
  }
  for (const id of [undefined, null, 12]) expect(() => handlers.get('library:viewer-source')!({}, id)).toThrow(TypeError)
  for (const ids of [undefined, null, [], 'source-1', ['source-1', 2], [' ']]) {
    expect(() => handlers.get('library:copy-many-to-notebooks')!({}, ids, ['notebook-1'])).toThrow(TypeError)
    expect(() => handlers.get('library:usage-of-many')!({}, ids)).toThrow(TypeError)
    expect(() => handlers.get('library:delete-many-from-library')!({}, ids)).toThrow(TypeError)
  }
  for (const ids of [undefined, null, [], 'source-1', ['source-1', 2], [' ']]) {
    expect(() => handlers.get('library:copy-many-to-notebooks')!({}, ['source-1'], ids)).toThrow(TypeError)
  }
  expect(library.intake).not.toHaveBeenCalled()
  expect(await handlers.get('library:import')!({}, 'notebook-1', ['a.pdf'])).toEqual([{ outcome: 'added' }])
  handlers.get('library:list-notebook-sources')!({}, 'notebook-1')
  handlers.get('library:retry')!({}, 'source-1')
  expect(handlers.get('library:viewer-source')!({}, 'source-1')).toEqual({ kind: 'pdf', title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' })
  expect(library.intake).toHaveBeenCalledWith('notebook-1', ['a.pdf'], undefined)
  expect(library.import).not.toHaveBeenCalled()
  expect(library.listNotebookSources).toHaveBeenCalledWith('notebook-1')
  expect(library.retry).toHaveBeenCalledWith('source-1')
  expect(library.viewerSource).toHaveBeenCalledWith('source-1')
  handlers.get('library:copy-many-to-notebooks')!({}, ['source-1'], ['notebook-1'])
  handlers.get('library:usage-of-many')!({}, ['source-1'])
  handlers.get('library:delete-many-from-library')!({}, ['source-1'])
  expect(library.copyManyToNotebooks).toHaveBeenCalledWith(['source-1'], ['notebook-1'])
  expect(library.usageOfMany).toHaveBeenCalledWith(['source-1'])
  expect(library.deleteManyFromLibrary).toHaveBeenCalledWith(['source-1'])
})

test('Library file dialogs return selected files and recursively enumerate a selected folder', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const dialog = {
    showOpenDialog: vi.fn(async (options: { properties: string[] }) => ({ canceled: false, filePaths: options.properties.includes('openDirectory') ? ['D:/papers'] : ['D:/paper.pdf', 'D:/slides.pptx'] })),
  }
  registerLibraryHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, {
    enrichNow: () => {}, figures: () => [], snapshotNote: async () => { throw new Error('unused') }, import: async () => [], intake: async () => [], listNotebookSources: () => [], listLibrary: () => [], rename: () => ({} as never), searchLibrary: () => [], recentLibrarySources: () => [], addToNotebook: () => ({} as never), copyToNotebooks: () => ({ sourceId: 'source-1', added: [] }), copyManyToNotebooks: () => {}, moveToNotebook: () => ({ sourceId: 'source-1', orphaned: false }), addToLibraryAndCopy: () => ({ sourceId: 'source-1', added: [] }), addToLibraryAndMove: () => ({ sourceId: 'source-1', orphaned: false }), sourceUsage: () => ({ notebooks: [] }), usageOfMany: () => ({ sourceCount: 0, notebooks: [] }), deleteFromLibrary: () => {}, deleteManyFromLibrary: () => {}, removeFromNotebook: () => ({ orphaned: false }), retry: async () => { throw new Error('unused') }, reread: async () => ({} as never), locate: () => ({} as never), addToLibrary: () => ({} as never), viewerSource: () => ({ kind: 'pdf', title: 'paper', fileName: 'paper.pdf', url: 'citadex-media://sources/source-1' }), details: () => ({} as never), setDetails: () => ({} as never), exportBibtex: () => '', importBibtex: async () => ({ matched: 0, imported: 0, skipped: [] }), fillFromPdfMetadata: async () => ({} as never), sourceMediaPath: () => null, backfill: async () => {}, recover: async () => {}, backfillBibliographicDetails: async () => {},
  }, dialog, {
    readdirSync: vi.fn((path: string) => path === 'D:/papers'
      ? [{ name: 'nested', isDirectory: () => true, isFile: () => false }, { name: 'paper.pdf', isDirectory: () => false, isFile: () => true }, { name: 'readme.txt', isDirectory: () => false, isFile: () => true }]
      : [{ name: 'slides.pptx', isDirectory: () => false, isFile: () => true }]),
  })

  expect(await handlers.get('library:browse-files')!({})).toEqual(['D:/paper.pdf', 'D:/slides.pptx'])
  expect(await handlers.get('library:browse-folder')!({})).toEqual([join('D:/papers', 'nested', 'slides.pptx'), join('D:/papers', 'paper.pdf'), join('D:/papers', 'readme.txt')])
  expect(dialog.showOpenDialog).toHaveBeenNthCalledWith(1, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Supported files', extensions: ['pdf', 'docx', 'pptx', 'xlsx'] }] })
  expect(dialog.showOpenDialog).toHaveBeenNthCalledWith(2, { properties: ['openDirectory'] })
  expect(() => handlers.get('library:browse-files')!({}, 'unexpected')).toThrow(TypeError)
})

test('Project channels validate names, colours, ids and deletion choices', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const workspace = { turnNoteIntoSource: vi.fn(), updateNoteSource: vi.fn(), noteSource: vi.fn(), list: vi.fn(() => []), recentNotebooks: vi.fn(() => []), recordActivity: vi.fn(), create: vi.fn(), rename: vi.fn(), open: vi.fn(), listProjects: vi.fn(() => []), createProject: vi.fn(), renameProject: vi.fn(), changeProjectColor: vi.fn(), moveToProject: vi.fn(), deleteProject: vi.fn(), deleteNotebook: vi.fn(), trash: vi.fn(() => []), restoreTrashItem: vi.fn(), deleteForever: vi.fn(), emptyTrash: vi.fn(), purgeExpired: vi.fn(), listChats: vi.fn(() => []), createChat: vi.fn(), renameChat: vi.fn(), setFirstQuestion: vi.fn(), deleteChat: vi.fn(), listNotes: vi.fn(() => []), createNote: vi.fn(), getNote: vi.fn(), saveNote: vi.fn(), renameNote: vi.fn(), saveAnswerToNewNote: vi.fn(), appendAnswerToNote: vi.fn(), noteCitation: vi.fn(), deleteNote: vi.fn(), chatSourceSelection: vi.fn(() => []), setChatSourceSelection: vi.fn(), studioSourceSelection: vi.fn(() => []), setStudioSourceSelection: vi.fn(), selectNewSourceInAllChats: vi.fn() }
  registerWorkspaceHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, workspace)
  expect(() => handlers.get('workspace:create-project')!({}, { name: 'Research', color: 'cobalt' })).toThrow(TypeError)
  expect(() => handlers.get('workspace:rename-project')!({}, 1, { name: 'Research' })).toThrow(TypeError)
  expect(() => handlers.get('workspace:change-project-color')!({}, 'project-1', 'cobalt')).toThrow(TypeError)
  expect(() => handlers.get('workspace:move-to-project')!({}, 1, null)).toThrow(TypeError)
  expect(() => handlers.get('workspace:move-to-project')!({}, 'notebook-1', 1)).toThrow(TypeError)
  expect(() => handlers.get('workspace:delete-project')!({}, 'project-1', 'keep')).toThrow(TypeError)
  expect(workspace.createProject).not.toHaveBeenCalled()
  expect(workspace.moveToProject).not.toHaveBeenCalled()
  expect(workspace.deleteProject).not.toHaveBeenCalled()
})

test('Roles channels validate arguments before calling the Line-up module', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const lineUp = { listRoles: vi.fn(() => []), rolesUsage: vi.fn(() => []), addRole: vi.fn(), updateRole: vi.fn(), deleteRole: vi.fn(), restoreRoleDefault: vi.fn(), restoreAllDefaults: vi.fn() }
  registerRolesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, lineUp)

  expect(handlers.get('roles:list')!({})).toEqual([])
  for (const input of [undefined, null, [], 'Role', 12, {}, { name: 12, instructions: '' }, { name: 'Lead' }, { name: 'Lead', instructions: 12 }]) {
    expect(() => handlers.get('roles:add')!({}, input)).toThrow(TypeError)
    expect(() => handlers.get('roles:update')!({}, 'lead', input)).toThrow(TypeError)
  }
  for (const id of [undefined, null, 12, {}, []]) {
    expect(() => handlers.get('roles:update')!({}, id, { name: 'Lead', instructions: '' })).toThrow(TypeError)
  }
  expect(lineUp.addRole).not.toHaveBeenCalled()
  expect(lineUp.updateRole).not.toHaveBeenCalled()
})

test('new Roles channels validate ids and invoke the matching Line-up operation', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const lineUp = {
    listRoles: vi.fn(() => []), rolesUsage: vi.fn(() => []), addRole: vi.fn(), updateRole: vi.fn(),
    deleteRole: vi.fn(), restoreRoleDefault: vi.fn(), restoreAllDefaults: vi.fn(),
  }
  registerRolesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, lineUp)

  for (const id of [undefined, null, 12, {}, []]) {
    expect(() => handlers.get('roles:delete')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('roles:usage')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('roles:restore-default')!({}, id)).toThrow(TypeError)
  }
  handlers.get('roles:delete')!({}, 'lead')
  handlers.get('roles:usage')!({}, 'lead')
  handlers.get('roles:restore-default')!({}, 'lead')
  handlers.get('roles:restore-all')!({})
  expect(lineUp.deleteRole).toHaveBeenCalledWith('lead')
  expect(lineUp.rolesUsage).toHaveBeenCalledWith('lead')
  expect(lineUp.restoreRoleDefault).toHaveBeenCalledWith('lead')
  expect(lineUp.restoreAllDefaults).toHaveBeenCalledOnce()
})

test('settings channels reject keys and values that are not strings', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const settings = createSettings(database)
    registerSettingsHandlers({
      handle: (channel, handler) => { handlers.set(channel, handler) },
    }, settings)

    expect(() => handlers.get('settings:get')!({}, 123)).toThrow(TypeError)
    expect(() => handlers.get('settings:set')!({}, 123, 'value')).toThrow(TypeError)
    expect(() => handlers.get('settings:set')!({}, 'example', 123)).toThrow(TypeError)
    expect(settings.get('example')).toBeNull()
  } finally {
    database.close()
    rmSync(directory, { recursive: true })
  }
})

test('Default Line-up channels reject invalid Host counts, slots and Voice or Role patches', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const lineUp = createLineUp(database)
    registerLineUpHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, lineUp)
    const before = lineUp.getDefaultLineUp()
    for (const count of [undefined, null, '2', 1, 5, 2.5, NaN, {}, []]) {
      expect(() => handlers.get('line-up:set-host-count')!({}, count)).toThrow(TypeError)
    }
    for (const slot of [undefined, null, '1', 0, 5, 1.5, NaN, {}, []]) {
      expect(() => handlers.get('line-up:set-host')!({}, slot, { voiceId: 'siren' })).toThrow(TypeError)
    }
    for (const input of [undefined, null, [], 'david', 2, { voiceId: 2 }, { roleId: null }, { voiceId: 'david', roleId: 2 }]) {
      expect(() => handlers.get('line-up:set-host')!({}, 1, input)).toThrow(TypeError)
    }
    expect(lineUp.getDefaultLineUp()).toEqual(before)
    handlers.get('line-up:set-host')!({}, 2, { roleId: 'lead' })
    expect(lineUp.getDefaultLineUp().hosts[1].roleId).toBe('lead')
  } finally {
    database.close()
    rmSync(directory, { recursive: true })
  }
})
