import { settingsChannels, type Settings } from '../shared/citadex'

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
