import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { artifactsChannels, type Citadex } from '../shared/citadex'
import { createArtifacts } from './artifacts'
import { openDatabase } from './database'
import { writeMonoPcmWav } from './higgs'
import { registerArtifactsHandlers } from './ipc'
import { createWorkspace } from './workspace'

test('the Artifact bridge lists, reads, renames, trashes and subscribes to changes, with validated IPC arguments', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-artifacts-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const listeners = new Map<string, (event: unknown, notebookId: string) => void>()
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace,
    onChanged: id => listeners.get(artifactsChannels.changed)?.({}, id) })
  registerArtifactsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, artifacts)
  vi.resetModules()
  let bridge!: Citadex
  vi.doMock('electron', () => ({
    contextBridge: { exposeInMainWorld: (_name: string, value: Citadex) => { bridge = value } },
    ipcRenderer: {
      invoke: async (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args),
      on: (channel: string, handler: (event: unknown, notebookId: string) => void) => listeners.set(channel, handler),
      removeListener: (channel: string) => listeners.delete(channel),
    },
  }))
  try {
    await import('../preload/index')
    const changes: string[] = []
    const unsubscribe = bridge.artifacts.onChanged(id => changes.push(id))
    const audioPath = join(directory, 'audio.wav')
    const transcriptPath = join(directory, 'transcript.json')
    const groundingPath = join(directory, 'grounding.json')
    writeFileSync(audioPath, writeMonoPcmWav({ sampleRate: 10, samples: new Int16Array(10) }))
    writeFileSync(transcriptPath, JSON.stringify({ lines: [] }))
    writeFileSync(groundingPath, JSON.stringify({ report: { units: [], cuts: [], passedAfterRepair: [] } }))
    const artifact = artifacts.savePodcast({ jobId: 'job', notebookId: notebook.id, sourceIds: [], lineUp: { hosts: [] }, audioPath, transcriptPath, groundingPath })
    expect(await bridge.artifacts.list(notebook.id)).toEqual([artifact])
    expect(await bridge.artifacts.getPodcast(artifact.id)).toMatchObject({ id: artifact.id, lines: [], report: { cuts: [] } })
    await bridge.artifacts.rename(artifact.id, 'New title')
    expect((await bridge.artifacts.getPodcast(artifact.id)).title).toBe('New title')
    await bridge.artifacts.trash(artifact.id)
    expect(await bridge.artifacts.list(notebook.id)).toEqual([])
    expect(changes).toEqual([notebook.id, notebook.id, notebook.id])
    for (const channel of [artifactsChannels.list, artifactsChannels.getPodcast, artifactsChannels.trash]) {
      for (const bad of [undefined, null, 2, '', ' ', {}, []]) expect(() => handlers.get(channel)!({}, bad)).toThrow(TypeError)
      expect(() => handlers.get(channel)!({}, artifact.id, 'extra')).toThrow(TypeError)
    }
    for (const args of [[], [artifact.id], ['', 'title'], [2, 'title'], [artifact.id, null], [artifact.id, ' '], [artifact.id, 'title', 'extra']]) {
      expect(() => handlers.get(artifactsChannels.rename)!({}, ...args)).toThrow(TypeError)
    }
    unsubscribe()
    expect(listeners.has(artifactsChannels.changed)).toBe(false)
  } finally {
    database.close()
    rmSync(directory, { recursive: true, force: true })
    vi.doUnmock('electron')
  }
})
