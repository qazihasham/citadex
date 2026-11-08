import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { openDatabase } from './database'
import { registerSettingsHandlers } from './ipc'
import { createSettings } from './settings'

test('registered channels read and write settings through the settings module', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerSettingsHandlers({
      handle: (channel, handler) => { handlers.set(channel, handler) },
    }, createSettings(database))

    expect([...handlers.keys()].sort()).toEqual(['settings:get', 'settings:set'])
    expect(await handlers.get('settings:get')!({}, 'example')).toBeNull()
    expect(await handlers.get('settings:set')!({}, 'example', 'Citadex Notebook')).toBeUndefined()
    expect(await handlers.get('settings:get')!({}, 'example')).toBe('Citadex Notebook')

    let bridge: Citadex | undefined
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
      },
    }))
    await import('../preload/index')

    expect(bridge).toBeDefined()
    expect(Object.keys(bridge!)).toEqual(['settings'])
    expect(Object.keys(bridge!.settings).sort()).toEqual(['get', 'set'])
    await bridge!.settings.set('example', 'Through the bridge')
    expect(await bridge!.settings.get('example')).toBe('Through the bridge')
    expect(await bridge!.settings.get('missing')).toBeNull()
  } finally {
    vi.doUnmock('electron')
    database.close()
    rmSync(directory, { recursive: true })
  }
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
