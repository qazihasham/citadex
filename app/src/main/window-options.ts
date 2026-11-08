import type { BrowserWindowConstructorOptions } from 'electron'

export function createWindowOptions(preload: string): BrowserWindowConstructorOptions {
  return {
    title: 'Citadex Notebook',
    width: 1280,
    height: 800,
    webPreferences: {
      preload,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  }
}
