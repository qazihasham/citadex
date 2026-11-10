import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'
import { createEnrichment } from './enrichment'
import { EngineScheduler } from './engine-scheduler'
import { createJobs } from './jobs'
import { registerLibraryHandlers, registerSettingsHandlers } from './ipc'
import { createSettings } from './settings'

test('Enrichment IPC validates argument counts and Source ids, exposes figures and uses existing settings IPC', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-enrichment-ipc-'))
  const database = openDatabase(join(root, 'citadex.db'))
  const scheduler = new EngineScheduler()
  const jobs = createJobs(database, { storageRoot: root, scheduler, types: [] })
  const enrichment = createEnrichment({ database, storageRoot: root, scheduler, jobs, retriever: { indexSource: async () => {} },
    engine: { id: 'chat', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {}, chat: async () => { throw new Error('Unexpected figure description') } },
    enrichPdf: async () => ({ equations: [], tableRows: [], figures: [] }), idleDelayMs: 0,
  })
  try {
    const library = createLibrary(database, { storageRoot: root, workspace: createWorkspace(database), parser: { readBatch: async () => {} }, enrichment })
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('pdf', 'hash', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const ipc = { handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => { handlers.set(channel, handler) } }
    registerLibraryHandlers(ipc, library, { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) }, { readdirSync: () => [] })
    registerSettingsHandlers(ipc, createSettings(database))
    for (const channel of ['library:enrich-now', 'library:figures']) {
      expect(handlers.get(channel)).toBeTypeOf('function')
      for (const args of [[], [null], [1], [''], ['  '], [{}], ['pdf', 'extra']]) {
        expect(() => handlers.get(channel)!({}, ...args)).toThrow(TypeError)
      }
      expect(() => handlers.get(channel)!({}, 'missing')).toThrow('Source not found')
    }
    handlers.get('settings:set')!({}, 'enrichment.auto', '0')
    expect(handlers.get('settings:get')!({}, 'enrichment.auto')).toBe('0')
    handlers.get('library:enrich-now')!({}, 'pdf')
    expect(enrichment.state('pdf')?.state).toBe('queued')
    enrichment.start()
    await expect.poll(() => enrichment.state('pdf')?.state).toBe('done')
    expect(handlers.get('library:figures')!({}, 'pdf')).toEqual([])
  } finally {
    await enrichment.stop()
    await jobs.stop()
    await scheduler.stop()
    database.close()
    rmSync(root, { recursive: true, force: true })
  }
})
