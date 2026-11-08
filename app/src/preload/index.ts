import { contextBridge, ipcRenderer } from 'electron'
import { lineUpChannels, rolesChannels, settingsChannels, voicesChannels, type Citadex } from '../shared/citadex'

const citadex: Citadex = {
  voices: {
    list: () => ipcRenderer.invoke(voicesChannels.list),
  },
  lineUp: {
    getDefault: () => ipcRenderer.invoke(lineUpChannels.getDefault),
    hostCountOptions: () => ipcRenderer.invoke(lineUpChannels.hostCountOptions),
    setHostCount: (hostCount) => ipcRenderer.invoke(lineUpChannels.setHostCount, hostCount),
    setHost: (slot, input) => ipcRenderer.invoke(lineUpChannels.setHost, slot, input),
  },
  roles: {
    list: () => ipcRenderer.invoke(rolesChannels.list),
    usage: (id) => ipcRenderer.invoke(rolesChannels.usage, id),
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
