import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { createArtifacts } from './artifacts'
import { openDatabase } from './database'
import { registerArtifactsHandlers, registerVideoExportHandlers } from './ipc'
import { createWorkspace } from './workspace'

test('the preload bridge reads a saved video and exports it, accepting only an Artifact id and a landscape or portrait format', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'storage.root', directory)
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace })
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const exporter = vi.fn(async () => 'Clockwork.mp4')
  const ipc = { handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => { handlers.set(channel, handler) } }
  registerArtifactsHandlers(ipc, artifacts)
  registerVideoExportHandlers(ipc, exporter)
  vi.resetModules()
  let bridge!: Citadex
  vi.doMock('electron', () => ({ contextBridge: { exposeInMainWorld: (_name: string, value: Citadex) => { bridge = value } },
    ipcRenderer: { invoke: async (channel: string, ...args: unknown[]) => {
      const handler = handlers.get(channel)
      if (!handler) throw new Error(`Missing handler: ${channel}`)
      return handler({}, ...args)
    }, on: () => {}, removeListener: () => {} } }))
  try {
    await import('../preload/index')
    const mp4 = join(directory, 'job.mp4')
    writeFileSync(mp4, 'LANDSCAPE')
    const script = { deck: { id: 'deck', title: 'Clockwork', theme: { id: 'paper', tokens: {} }, style: {}, slides: [] }, settings: { sourceIds: [], showCitations: true },
      narration: [], chapters: [], wordCount: 0, estimatedMinutes: 0, report: { units: [], cuts: [], passedAfterRepair: [] } }
    const saved = artifacts.saveVideo({ jobId: 'job', notebookId: notebook.id, script: script as never, timings: [], audioDirectory: directory, formats: { landscape: mp4 }, durationSeconds: 4 })
    expect(await bridge.artifacts.getVideo(saved.id)).toMatchObject({ id: saved.id, kind: 'video', title: 'Clockwork' })
    await expect(bridge.artifacts.getVideo('unknown')).rejects.toThrow('Artifact not found')
    expect(() => handlers.get('artifacts:get-video')!({}, ' ')).toThrow(TypeError)

    expect(await bridge.artifacts.exportVideo(saved.id, 'landscape')).toBe('Clockwork.mp4')
    await bridge.artifacts.exportVideo(saved.id, 'portrait')
    expect(exporter.mock.calls).toEqual([[saved.id, 'landscape'], [saved.id, 'portrait']])
    const handler = handlers.get('artifacts:export-video')!
    for (const args of [[], ['id'], ['', 'landscape'], [' ', 'portrait'], [3, 'landscape'], ['id', 'mp4'], ['id', 'Landscape'], ['id', 'landscape', 'file.mp4']]) {
      expect(() => handler({}, ...args)).toThrow(TypeError)
    }
    expect(exporter).toHaveBeenCalledTimes(2)
  } finally {
    vi.doUnmock('electron')
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
