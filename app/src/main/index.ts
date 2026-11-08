import { app, BrowserWindow, ipcMain } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { openDatabase } from './database'
import { registerRolesHandlers, registerSettingsHandlers } from './ipc'
import { createLineUp } from './line-up'
import { createSettings } from './settings'
import { createWindowOptions } from './window-options'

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

void app.whenReady().then(() => {
  const userData = app.getPath('userData')
  mkdirSync(userData, { recursive: true })
  const database = openDatabase(join(userData, 'citadex.db'))
  app.on('will-quit', () => database.close())
  registerSettingsHandlers(ipcMain, createSettings(database))
  registerRolesHandlers(ipcMain, createLineUp(database))
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
