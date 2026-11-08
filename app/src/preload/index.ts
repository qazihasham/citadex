import { contextBridge, ipcRenderer } from 'electron'
import { settingsChannels, type Citadex } from '../shared/citadex'

const citadex: Citadex = {
  settings: {
    get: (key) => ipcRenderer.invoke(settingsChannels.get, key),
    set: (key, value) => ipcRenderer.invoke(settingsChannels.set, key, value),
  },
}

contextBridge.exposeInMainWorld('citadex', citadex)
