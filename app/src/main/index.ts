import { app, BrowserWindow, ipcMain, net, protocol } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openDatabase } from './database'
import { registerLineUpHandlers, registerRolesHandlers, registerSettingsHandlers } from './ipc'
import { createLineUp } from './line-up'
import { readGpuMemoryMiB } from './gpu-memory'
import { resolveVoiceMediaPath } from './media'
import { createSettings } from './settings'
import { createWindowOptions } from './window-options'

protocol.registerSchemesAsPrivileged([
  { scheme: 'citadex-media', privileges: { standard: true, secure: true, stream: true } },
])

function createWindow(): void {
  const window = new BrowserWindow(
    createWindowOptions(join(import.meta.dirname, '../preload/index.cjs')),
  )

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(async () => {
  const userData = app.getPath('userData')
  mkdirSync(userData, { recursive: true })
  const database = openDatabase(join(userData, 'citadex.db'))
  app.on('will-quit', () => database.close())
  const voicesDirectory = join(app.getAppPath(), 'resources/voices')
  protocol.handle('citadex-media', async (request) => {
    const path = resolveVoiceMediaPath(voicesDirectory, request.url)
    if (!path) return new Response(null, { status: 404 })
    try {
      return await net.fetch(pathToFileURL(path).href)
    } catch {
      return new Response(null, { status: 404 })
    }
  })
  registerSettingsHandlers(ipcMain, createSettings(database))
  const gpuMemoryMiB = await readGpuMemoryMiB()
  const lineUp = createLineUp(database, voicesDirectory, () => gpuMemoryMiB)
  registerRolesHandlers(ipcMain, lineUp)
  registerLineUpHandlers(ipcMain, lineUp)
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
