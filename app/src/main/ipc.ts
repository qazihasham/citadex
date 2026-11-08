import { rolesChannels, settingsChannels, type LineUp, type RoleInput, type Settings } from '../shared/citadex'

export interface IpcMainLike {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void
}

export function registerSettingsHandlers(ipcMain: IpcMainLike, settings: Settings): void {
  ipcMain.handle(settingsChannels.get, (_event, key) => {
    if (typeof key !== 'string') throw new TypeError('Setting key must be a string')
    return settings.get(key)
  })
  ipcMain.handle(settingsChannels.set, (_event, key, value) => {
    if (typeof key !== 'string' || typeof value !== 'string') {
      throw new TypeError('Setting key and value must be strings')
    }
    settings.set(key, value)
  })
}

export function registerRolesHandlers(ipcMain: IpcMainLike, lineUp: LineUp): void {
  ipcMain.handle(rolesChannels.list, () => lineUp.listRoles())
  ipcMain.handle(rolesChannels.add, (_event, input) => lineUp.addRole(validateRoleInput(input)))
  ipcMain.handle(rolesChannels.update, (_event, id, input) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.updateRole(id, validateRoleInput(input))
  })
  ipcMain.handle(rolesChannels.delete, (_event, id) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.deleteRole(id)
  })
  ipcMain.handle(rolesChannels.restoreDefault, (_event, id) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.restoreRoleDefault(id)
  })
  ipcMain.handle(rolesChannels.restoreAll, () => lineUp.restoreAllDefaults())
}

function validateRoleInput(input: unknown): RoleInput {
  if (typeof input !== 'object' || input === null || Array.isArray(input)
    || !('name' in input) || typeof input.name !== 'string'
    || !('instructions' in input) || typeof input.instructions !== 'string') {
    throw new TypeError('Role name and instructions must be strings')
  }
  return { name: input.name, instructions: input.instructions }
}
