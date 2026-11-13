const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("renderBridge", {
  load: () => ipcRenderer.invoke("render:load"),
});
