const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("renderBridge", {
  load: () => ipcRenderer.invoke("render:load"),
  start: () => ipcRenderer.invoke("render:start"),
  captureFrame: (time) => ipcRenderer.invoke("render:capture-frame", time),
  readAudio: () => ipcRenderer.invoke("render:audio-data"),
  complete: (video, details) => ipcRenderer.invoke("render:complete", video, details),
  fail: (message) => ipcRenderer.invoke("render:fail", message),
});
