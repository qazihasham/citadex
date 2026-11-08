import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { openDatabase } from './database'
import { registerRolesHandlers, registerSettingsHandlers } from './ipc'
import { createSettings } from './settings'
import { createLineUp } from './line-up'

test('registered settings and Roles channels work through the explicit preload bridge', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  try {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerSettingsHandlers({
      handle: (channel, handler) => { handlers.set(channel, handler) },
    }, createSettings(database))
    registerRolesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, createLineUp(database))

    expect([...handlers.keys()].sort()).toEqual(['roles:add', 'roles:delete', 'roles:list', 'roles:restore-all', 'roles:restore-default', 'roles:update', 'settings:get', 'settings:set'])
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
    expect(Object.keys(bridge!).sort()).toEqual(['roles', 'settings'])
    expect(Object.keys(bridge!.settings).sort()).toEqual(['get', 'set'])
    await bridge!.settings.set('example', 'Through the bridge')
    expect(await bridge!.settings.get('example')).toBe('Through the bridge')
    expect(await bridge!.settings.get('missing')).toBeNull()
    expect(Object.keys(bridge!.roles).sort()).toEqual(['add', 'delete', 'list', 'restoreAll', 'restoreDefault', 'update'])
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

test('Roles channels validate arguments before calling the Line-up module', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const lineUp = { listRoles: vi.fn(() => []), addRole: vi.fn(), updateRole: vi.fn(), deleteRole: vi.fn(), restoreRoleDefault: vi.fn(), restoreAllDefaults: vi.fn() }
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
    listRoles: vi.fn(() => []), addRole: vi.fn(), updateRole: vi.fn(),
    deleteRole: vi.fn(), restoreRoleDefault: vi.fn(), restoreAllDefaults: vi.fn(),
  }
  registerRolesHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, lineUp)

  for (const id of [undefined, null, 12, {}, []]) {
    expect(() => handlers.get('roles:delete')!({}, id)).toThrow(TypeError)
    expect(() => handlers.get('roles:restore-default')!({}, id)).toThrow(TypeError)
  }
  handlers.get('roles:delete')!({}, 'lead')
  handlers.get('roles:restore-default')!({}, 'lead')
  handlers.get('roles:restore-all')!({})
  expect(lineUp.deleteRole).toHaveBeenCalledWith('lead')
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
