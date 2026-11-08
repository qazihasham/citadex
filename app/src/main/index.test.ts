import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'

test('startup opens citadex.db in userData, registers settings and Roles, and closes on quit', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-startup-'))
  const userData = join(directory, 'userData')
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  let quit: (() => void) | undefined
  vi.doMock('electron', () => ({
    app: {
      whenReady: async () => {},
      isPackaged: true,
      getPath(name: string) {
        expect(name).toBe('userData')
        return userData
      },
      on(event: string, handler: () => void) {
        if (event === 'will-quit') quit = handler
      },
    },
    BrowserWindow: class {
      webContents = {
        setWindowOpenHandler() {},
        on() {},
      }
      async loadFile() {}
    },
    ipcMain: {
      handle(channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) {
        handlers.set(channel, handler)
      },
    },
  }))

  try {
    await import('./index')

    expect(existsSync(join(userData, 'citadex.db'))).toBe(true)
    await handlers.get('settings:set')!({}, 'example', 'Saved at startup')
    expect(await handlers.get('settings:get')!({}, 'example')).toBe('Saved at startup')
    expect(handlers.get('roles:list')!({})).toHaveLength(6)
    const role = handlers.get('roles:add')!({}, { name: 'Historian', instructions: '' })
    expect(role).toMatchObject({ name: 'Historian', predefined: false })
    expect(handlers.has('roles:update')).toBe(true)
    expect(quit).toBeDefined()
    quit!()
    quit = undefined
    expect(() => handlers.get('settings:get')!({}, 'example')).toThrow()
  } finally {
    quit?.()
    vi.doUnmock('electron')
    rmSync(directory, { recursive: true })
  }
})
