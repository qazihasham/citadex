import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from './database'
import { expect, test, vi } from 'vitest'

test.each([true, false])('startup registers services and serves media for the renderer origin (packaged: %s)', async (isPackaged) => {
  vi.resetModules()
  vi.stubEnv('ELECTRON_RENDERER_URL', 'http://localhost:5173/renderer/')
  const rendererOrigin = isPackaged ? 'null' : 'http://localhost:5173'
  const directory = mkdtempSync(join(tmpdir(), 'citadex-startup-'))
  const userData = join(directory, 'userData')
  const storageRoot = join(directory, 'storage')
  const appDataRoot = join(directory, 'app-data')
  mkdirSync(userData, { recursive: true })
  mkdirSync(join(storageRoot, 'Library', 'source-1'), { recursive: true })
  writeFileSync(join(storageRoot, 'Library', 'source-1', 'figure.png'), 'inside image')
  writeFileSync(join(directory, 'outside.png'), 'outside image')
  mkdirSync(join(storageRoot, 'Artifacts', 'podcast-1'), { recursive: true })
  writeFileSync(join(storageRoot, 'Artifacts', 'podcast-1', 'audio.wav'), '0123456789')
  mkdirSync(join(storageRoot, 'Artifacts', 'video-1'), { recursive: true })
  writeFileSync(join(storageRoot, 'Artifacts', 'video-1', 'video-landscape.mp4'), 'ABCDEFGHIJ')
  writeFileSync(join(storageRoot, 'Artifacts', 'video-1', 'formats.json'), JSON.stringify({ landscape: 'video-landscape.mp4' }))
  writeFileSync(join(storageRoot, 'Artifacts', 'video-1', 'script.json'), '{}')
  const seededDatabase = openDatabase(join(userData, 'citadex.db'))
  seededDatabase.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'storage.root', storageRoot)
  seededDatabase.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'app.dataRoot', appDataRoot)
  seededDatabase.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('podcast-notebook', 'Podcasts', 'now', 'now')")
  seededDatabase.run(`INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids)
    VALUES ('podcast-1', 'podcast-notebook', 'podcast', 'Test podcast', 'now', 'job-1', 1, '{"hosts":[]}', '[]')`)
  seededDatabase.run(`INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids)
    VALUES ('video-1', 'podcast-notebook', 'video', 'Test video', 'now', 'job-2', 1, '{}', '[]')`)
  seededDatabase.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('figure-source', 'figure-source', 'study.pdf', ?, 'pdf', 'Study', 'ready', 'now')", join(storageRoot, 'Library', 'source-1', 'study.pdf'))
  seededDatabase.run("INSERT INTO source_figures (id, source_id, sort_order, page, bbox, caption, image_path) VALUES ('figure-inside', 'figure-source', 0, 1, '[]', 'Inside', ?)", join(storageRoot, 'Library', 'source-1', 'figure.png'))
  seededDatabase.run("INSERT INTO source_figures (id, source_id, sort_order, page, bbox, caption, image_path) VALUES ('figure-outside', 'figure-source', 1, 1, '[]', 'Outside', ?)", join(directory, 'outside.png'))
  seededDatabase.close()
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const mediaHandlers = new Map<string, (request: { url: string; headers: Headers }) => Promise<Response>>()
  const registerSchemes = vi.fn()
  const readGpuMemory = vi.fn(async () => 12282)
  const send = vi.fn()
  const permissionRequestHandler = vi.fn()
  const permissionCheckHandler = vi.fn()
  let quit: (() => void) | undefined
  let beforeQuit: ((event: { preventDefault(): void }) => void) | undefined
  const requestQuit = vi.fn(() => quit?.())
  vi.doMock('electron', () => ({
    app: {
      whenReady: async () => {},
      setAppUserModelId: vi.fn(),
      quit: requestQuit,
      getAppPath: () => process.cwd(),
      isPackaged,
      getPath(name: string) {
        expect(name).toBe('userData')
        return userData
      },
      on(event: string, handler: (event?: { preventDefault(): void }) => void) {
        if (event === 'will-quit') quit = handler
        if (event === 'before-quit') beforeQuit = handler
      },
    },
    BrowserWindow: class {
      static getAllWindows() { return [{ webContents: { send } }] }
      on() {}
      close() {}
      webContents = {
        setWindowOpenHandler() {},
        on() {},
      }
      async loadFile() {}
      async loadURL() {}
    },
    ipcMain: {
      on() {},
      handle(channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) {
        handlers.set(channel, handler)
      },
    },
    protocol: {
      registerSchemesAsPrivileged: registerSchemes,
      handle(scheme: string, handler: (request: { url: string; headers: Headers }) => Promise<Response>) { mediaHandlers.set(scheme, handler) },
    },
    session: { defaultSession: {
      setPermissionRequestHandler: permissionRequestHandler,
      setPermissionCheckHandler: permissionCheckHandler,
    } },
  }))
  vi.doMock('./gpu-memory', () => ({ readGpuMemoryMiB: readGpuMemory }))
  let illustrationRunning = false
  const illustrationProcess = {
    start: vi.fn<(file: string, args: string[]) => Promise<void>>(async () => { illustrationRunning = true }),
    stop: vi.fn(async () => { illustrationRunning = false }),
    isRunning: () => illustrationRunning,
    exited: new Promise<Error>(() => {}),
  }
  vi.doMock('./illustration-engine', async importOriginal => {
    const actual = await importOriginal<typeof import('./illustration-engine')>()
    return { ...actual, IllustrationEngine: class extends actual.IllustrationEngine {
      constructor(paths: import('./illustration-engine').IllustrationPaths) {
        super(paths, {
          createProcess: () => illustrationProcess,
          freePort: async () => 43123,
          fetch: async input => {
            const url = String(input)
            if (url.endsWith('/sdcpp/v1/img_gen')) return Response.json({ poll_url: '/jobs/1' })
            if (url.endsWith('/jobs/1')) return Response.json({ status: 'completed', result: { images: [{ b64_json: 'cG5n' }] } })
            return Response.json({})
          },
        })
      }
    } }
  })

  try {
    await import('./index')
    expect(handlers.has('artifacts:export-slides')).toBe(true)

    expect(registerSchemes).toHaveBeenCalledWith([
      { scheme: 'citadex-media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } },
    ])
    expect(permissionRequestHandler).toHaveBeenCalledOnce()
    expect(permissionCheckHandler).toHaveBeenCalledOnce()

    expect(await handlers.get('illustration:draw-sample')!({}, 'paper')).toBe('data:image/png;base64,cG5n')
    expect(illustrationProcess.start).toHaveBeenCalledWith(
      join(appDataRoot, 'runtimes', 'stable-diffusion.cpp/master-1056-9234ad8/sd-server.exe'),
      expect.arrayContaining(['--diffusion-model', join(appDataRoot, 'models', 'image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf')]),
    )

    expect(existsSync(join(userData, 'citadex.db'))).toBe(true)
    await handlers.get('settings:set')!({}, 'example', 'Saved at startup')
    expect(await handlers.get('settings:get')!({}, 'example')).toBe('Saved at startup')
    expect(handlers.has('workspace:list')).toBe(true)
    expect(handlers.has('chat:ask')).toBe(true)
    expect(handlers.has('chat:messages')).toBe(true)
    expect(handlers.has('library:enrich-now')).toBe(true)
    expect(handlers.has('library:figures')).toBe(true)
    const fixtureDatabase = openDatabase(join(userData, 'citadex.db'))
    fixtureDatabase.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('enrich', 'enrich', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
    fixtureDatabase.close()
    handlers.get('library:enrich-now')!({}, 'enrich')
    expect(send).toHaveBeenCalledWith('library:state-changed', expect.objectContaining({ id: 'enrich', state: 'ready', notebookIds: [], enrichment: { state: 'queued', step: null, done: null, total: null } }))
    expect(handlers.has('jobs:list')).toBe(true)
    expect(handlers.has('jobs:cancel')).toBe(true)
    expect(handlers.has('jobs:retry')).toBe(true)
    expect(handlers.has('jobs:start-demo')).toBe(!isPackaged)
    expect(handlers.get('workspace:create')!({}, { title: 'Startup Notebook' })).toMatchObject({ title: 'Startup Notebook', projectId: null, lastOpened: null })
    expect(handlers.get('workspace:list')!({})).toHaveLength(2)
    const notebook = (handlers.get('workspace:list')!({}) as { id: string }[]).find(item => item.id !== 'podcast-notebook')!
    expect(handlers.get('jobs:list')!({}, notebook.id)).toEqual([])
    const chat = handlers.get('workspace:create-chat')!({}, notebook.id) as { id: string }
    const answer = await handlers.get('chat:ask')!({}, chat.id, 'What can we discuss?')
    expect(answer).toMatchObject({ text: 'No Sources are selected.' })
    expect(handlers.get('chat:messages')!({}, chat.id)).toHaveLength(2)
    expect(send).toHaveBeenCalledWith('chat:progress', { chatId: chat.id, type: 'finding' })
    expect(send).toHaveBeenCalledWith('chat:progress', { chatId: chat.id, type: 'done' })
    expect(handlers.get('roles:list')!({})).toHaveLength(6)
    const role = handlers.get('roles:add')!({}, { name: 'Historian', instructions: '' })
    expect(role).toMatchObject({ name: 'Historian', predefined: false })
    expect(handlers.has('roles:update')).toBe(true)
    expect((handlers.get('voices:list')!({}) as { id: string }[]).map(({ id }) => id)).toEqual(['david', 'siren', 'lauren', 'jarnathan', 'ryan', 'hope', 'jessica', 'karina', 'mike'])
    expect(handlers.get('line-up:get-default')!({})).toMatchObject({ hostCount: 2 })
    expect(handlers.get('line-up:host-count-options')!({})).toEqual([{ hosts: 2, allowed: true }, { hosts: 3, allowed: true }, { hosts: 4, allowed: true }])
    expect(readGpuMemory).toHaveBeenCalledOnce()
    expect(handlers.has('line-up:set-host')).toBe(true)
    expect(handlers.has('line-up:set-host-count')).toBe(true)
    const serveMedia = mediaHandlers.get('citadex-media')!
    expect(handlers.get('artifacts:list')!({}, 'podcast-notebook')).toMatchObject([{ id: 'video-1' }, { id: 'podcast-1' }])
    expect(handlers.has('artifacts:get-podcast')).toBe(true)
    const podcast = await serveMedia({ url: 'citadex-media://artifacts/podcast-1/audio.wav', headers: new Headers({ Range: 'bytes=2-5' }) })
    expect(podcast.status).toBe(206)
    expect(podcast.headers.get('Content-Range')).toBe('bytes 2-5/10')
    expect(podcast.headers.get('Content-Type')).toBe('audio/wav')
    expect(podcast.headers.get('Access-Control-Allow-Origin')).toBe(rendererOrigin)
    expect(await podcast.text()).toBe('2345')
    for (const path of ['../audio.wav', '%2e%2e/audio.wav', 'report.json', 'transcript.json']) {
      expect((await serveMedia({ url: `citadex-media://artifacts/podcast-1/${path}`, headers: new Headers() })).status).toBe(404)
    }
    expect(handlers.has('artifacts:get-video')).toBe(true)
    expect(handlers.has('artifacts:export-video')).toBe(true)
    const video = await serveMedia({ url: 'citadex-media://artifacts/video-1/video-landscape.mp4', headers: new Headers({ Range: 'bytes=2-5' }) })
    expect(video.status).toBe(206)
    expect(video.headers.get('Content-Range')).toBe('bytes 2-5/10')
    expect(video.headers.get('Content-Type')).toBe('video/mp4')
    expect(video.headers.get('Access-Control-Allow-Origin')).toBe(rendererOrigin)
    expect(await video.text()).toBe('CDEF')
    for (const path of ['video-portrait.mp4', 'script.json', 'formats.json', '../video-landscape.mp4']) {
      expect((await serveMedia({ url: `citadex-media://artifacts/video-1/${path}`, headers: new Headers() })).status).toBe(404)
    }
    handlers.get('artifacts:rename')!({}, 'podcast-1', 'Renamed podcast')
    expect(send).toHaveBeenCalledWith('artifacts:changed', 'podcast-notebook')
    handlers.get('artifacts:trash')!({}, 'podcast-1')
    expect((await serveMedia({ url: 'citadex-media://artifacts/podcast-1/audio.wav', headers: new Headers() })).status).toBe(404)
    const figure = await serveMedia({ url: 'citadex-media://figures/figure-inside', headers: new Headers() })
    expect(figure.status).toBe(200)
    expect(figure.headers.get('Content-Type')).toBe('image/png')
    expect(await figure.text()).toBe('inside image')
    expect((await serveMedia({ url: 'citadex-media://figures/figure-outside', headers: new Headers() })).status).toBe(404)
    const preview = await serveMedia({ url: 'citadex-media://voices/david/preview.wav', headers: new Headers() })
    expect(preview.status).toBe(200)
    expect(preview.headers.get('Content-Type')).toBe('audio/wav')
    expect(preview.headers.get('Accept-Ranges')).toBe('bytes')
    expect(preview.headers.get('Access-Control-Allow-Origin')).toBe(rendererOrigin)
    expect(preview.headers.get('Access-Control-Expose-Headers')).toBe('Content-Range, Accept-Ranges, Content-Length')
    expect(Number(preview.headers.get('Content-Length'))).toBeGreaterThan(0)
    const rangedPreview = await serveMedia({
      url: 'citadex-media://voices/david/preview.wav',
      headers: new Headers({ Range: 'bytes=0-3' }),
    })
    expect(rangedPreview.status).toBe(206)
    expect(rangedPreview.headers.get('Access-Control-Allow-Origin')).toBe(rendererOrigin)
    expect(rangedPreview.headers.get('Access-Control-Expose-Headers')).toBe('Content-Range, Accept-Ranges, Content-Length')
    expect(rangedPreview.headers.get('Content-Range')).toBe('bytes 0-3/343724')
    expect((await rangedPreview.arrayBuffer()).byteLength).toBe(4)
    expect((await serveMedia({ url: 'citadex-media://voices/%2e%2e/secret.wav', headers: new Headers() })).status).toBe(404)
    const missingPreview = await serveMedia({ url: 'citadex-media://voices/missing/preview.wav', headers: new Headers({ Origin: 'https://untrusted.example' }) })
    expect(missingPreview.status).toBe(404)
    expect(missingPreview.headers.get('Access-Control-Allow-Origin')).toBe(rendererOrigin)
    const invalidRange = await serveMedia({ url: 'citadex-media://voices/david/preview.wav', headers: new Headers({ Range: 'bytes=999999-' }) })
    expect(invalidRange.status).toBe(416)
    expect(invalidRange.headers.get('Access-Control-Allow-Origin')).toBe(rendererOrigin)
    expect(invalidRange.headers.get('Access-Control-Expose-Headers')).toBe('Content-Range, Accept-Ranges, Content-Length')
    expect(quit).toBeDefined()
    const preventDefault = vi.fn()
    beforeQuit!({ preventDefault })
    expect(preventDefault).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(requestQuit).toHaveBeenCalledOnce())
    quit = undefined
    expect(() => handlers.get('settings:get')!({}, 'example')).toThrow()
  } finally {
    quit?.()
    vi.doUnmock('electron')
    vi.doUnmock('./gpu-memory')
    vi.doUnmock('./illustration-engine')
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true })
  }
})
