import { contextBridge, ipcRenderer } from 'electron'
import { rolesChannels, settingsChannels, type Citadex } from '../shared/citadex'

const citadex: Citadex = {
  roles: {
    list: () => ipcRenderer.invoke(rolesChannels.list),
    add: (input) => ipcRenderer.invoke(rolesChannels.add, input),
    update: (id, input) => ipcRenderer.invoke(rolesChannels.update, id, input),
    delete: (id) => ipcRenderer.invoke(rolesChannels.delete, id),
    restoreDefault: (id) => ipcRenderer.invoke(rolesChannels.restoreDefault, id),
    restoreAll: () => ipcRenderer.invoke(rolesChannels.restoreAll),
  },
  settings: {
    get: (key) => ipcRenderer.invoke(settingsChannels.get, key),
    set: (key, value) => ipcRenderer.invoke(settingsChannels.set, key, value),
  },
}

contextBridge.exposeInMainWorld('citadex', citadex)
