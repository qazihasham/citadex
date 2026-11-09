import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'

test('startup opens citadex.db in userData, registers Settings, Workspace and Roles, and closes on quit', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-startup-'))
  const userData = join(directory, 'userData')
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const mediaHandlers = new Map<string, (request: { url: string; headers: Headers }) => Promise<Response>>()
  const registerSchemes = vi.fn()
  const readGpuMemory = vi.fn(async () => 12282)
  let quit: (() => void) | undefined
  vi.doMock('electron', () => ({
    app: {
      whenReady: async () => { expect(registerSchemes).toHaveBeenCalledWith([
        { scheme: 'citadex-media', privileges: { standard: true, secure: true, stream: true } },
      ]) },
      getAppPath: () => process.cwd(),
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
    protocol: {
      registerSchemesAsPrivileged: registerSchemes,
      handle(scheme: string, handler: (request: { url: string; headers: Headers }) => Promise<Response>) { mediaHandlers.set(scheme, handler) },
    },
  }))
  vi.doMock('./gpu-memory', () => ({ readGpuMemoryMiB: readGpuMemory }))

  try {
    await import('./index')

    expect(existsSync(join(userData, 'citadex.db'))).toBe(true)
    await handlers.get('settings:set')!({}, 'example', 'Saved at startup')
    expect(await handlers.get('settings:get')!({}, 'example')).toBe('Saved at startup')
    expect(handlers.has('workspace:list')).toBe(true)
    expect(handlers.get('workspace:create')!({}, { title: 'Startup Notebook' })).toMatchObject({ title: 'Startup Notebook', projectId: null, lastOpened: null })
    expect(handlers.get('workspace:list')!({})).toHaveLength(1)
    expect(handlers.get('roles:list')!({})).toHaveLength(6)
    const role = handlers.get('roles:add')!({}, { name: 'Historian', instructions: '' })
    expect(role).toMatchObject({ name: 'Historian', predefined: false })
    expect(handlers.has('roles:update')).toBe(true)
    expect((handlers.get('voices:list')!({}) as { id: string }[]).map(({ id }) => id)).toEqual(['theo', 'maya', 'ethan', 'isla', 'sam', 'nora', 'oliver', 'jess'])
    expect(handlers.get('line-up:get-default')!({})).toMatchObject({ hostCount: 2 })
    expect(handlers.get('line-up:host-count-options')!({})).toEqual([{ hosts: 2, allowed: true }, { hosts: 3, allowed: true }, { hosts: 4, allowed: true }])
    expect(readGpuMemory).toHaveBeenCalledOnce()
    expect(handlers.has('line-up:set-host')).toBe(true)
    expect(handlers.has('line-up:set-host-count')).toBe(true)
    const serveMedia = mediaHandlers.get('citadex-media')!
    const preview = await serveMedia({ url: 'citadex-media://voices/theo/preview.wav', headers: new Headers() })
    expect(preview.status).toBe(200)
    expect(preview.headers.get('Content-Type')).toBe('audio/wav')
    expect(preview.headers.get('Accept-Ranges')).toBe('bytes')
    expect(Number(preview.headers.get('Content-Length'))).toBeGreaterThan(0)
    const rangedPreview = await serveMedia({
      url: 'citadex-media://voices/theo/preview.wav',
      headers: new Headers({ Range: 'bytes=0-3' }),
    })
    expect(rangedPreview.status).toBe(206)
    expect(rangedPreview.headers.get('Content-Range')).toBe('bytes 0-3/313644')
    expect((await rangedPreview.arrayBuffer()).byteLength).toBe(4)
    expect((await serveMedia({ url: 'citadex-media://voices/%2e%2e/secret.wav', headers: new Headers() })).status).toBe(404)
    expect((await serveMedia({ url: 'citadex-media://voices/missing/preview.wav', headers: new Headers() })).status).toBe(404)
    expect(quit).toBeDefined()
    quit!()
    quit = undefined
    expect(() => handlers.get('settings:get')!({}, 'example')).toThrow()
  } finally {
    quit?.()
    vi.doUnmock('electron')
    vi.doUnmock('./gpu-memory')
    rmSync(directory, { recursive: true })
  }
})
