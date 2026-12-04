import { app, BrowserWindow, dialog, ipcMain, Notification, protocol, session } from 'electron'
import { createReadStream, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Readable } from 'node:stream'
import { openDatabase } from './database'
import { registerArtifactThemeHandlers, registerChatHandlers, registerDuplicatesHandlers, registerIllustrationHandlers, registerJobsHandlers, registerLibraryHandlers, registerLineUpHandlers, registerRolesHandlers, registerSettingsHandlers, registerSetupHandlers, registerTagsHandlers, registerWorkspaceHandlers } from './ipc'
import { createChat } from './chat'
import { chatChannels } from '../shared/chat'
import { createLineUp } from './line-up'
import { createDoclingParser, enrichPdf } from './docling'
import { createLibrary, mapSource, type Library } from './library'
import { createEnrichment } from './enrichment'
import { createDuplicates } from './duplicates'
import { createRetriever } from './retrieval'
import { EngineScheduler } from './engine-scheduler'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { libraryChannels } from '../shared/citadex'
import { readGpuMemoryMiB } from './gpu-memory'
import { createMediaResponse, mediaCorsHeaders, resolvePictureMediaPath, resolveSourceMediaPath, resolveVoiceMediaPath } from './media'
import { createSettings } from './settings'
import { createWindowOptions } from './window-options'
import { readSmokeMode } from './smoke-mode'
import { createWorkspace } from './workspace'
import { createTags } from './tags'
import { createSetupService } from './setup-service'
import { createSetupProbes } from './setup-runtime'
import { createArtifactThemes } from './artifact-themes'
import { createJobs } from './jobs'
import { demoJobType } from './jobs-demo'
import { createDeepDiveJobType } from './deep-dive-job'
import { createSlidesJobType } from './slides-job'
import { createVideoJobType } from './video-job'
import { createSlidesVideoJobType } from './slides-video-job'
import { createDeckVideoJobType } from './deck-video-job'
import { createVideoFormatJobType } from './video-render-job'
import { createVideoRenderer } from './video-render'
import { resolveStillsFigureFiles } from './scene-stills-media'
import { jobsChannels } from '../shared/jobs'
import { AudioCppEngine } from './higgs'
import { defaultHiggsPaths } from './setup'
import { createArtifacts } from './artifacts'
import { artifactsChannels } from '../shared/citadex'
import { registerArtifactsHandlers } from './ipc'
import { resolveArtifactMediaPath, resolveArtifactVideoMediaPath } from './media'
import { installCloseWarning } from './close-warning'
import { canUseRendererPermission } from './local-fonts-permission'
import { drawIllustration, IllustrationEngine, sdServerRelativePath } from './illustration-engine'
import { modelManifest } from './setup'
import { createZImageTurboDownloader } from './model-download'
import { registerModelDownloadHandlers } from './model-download-ipc'
import { createSlidesExporter } from './slides-export'
import { createVideoExporter } from './video-export'
import { registerSlidesExportHandlers, registerVideoExportHandlers } from './ipc'

protocol.registerSchemesAsPrivileged([
  { scheme: 'citadex-media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } },
])

const smokeMode = readSmokeMode(process.env)
if (smokeMode) {
  app.setPath('userData', smokeMode.userDataDirectory)
  const fail = (reason: unknown) => {
    console.error(`CITADEX_SMOKE_FAIL ${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`)
    app.exit(1)
  }
  process.on('uncaughtException', fail)
  process.on('unhandledRejection', fail)
}

function createWindow(jobs: ReturnType<typeof createJobs>): void {
  const window = new BrowserWindow({
    ...createWindowOptions(join(import.meta.dirname, '../preload/index.cjs')),
    ...(smokeMode ? { show: false } : {}),
  })
  if (smokeMode) {
    window.webContents.once('did-finish-load', () => {
      console.log('CITADEX_SMOKE_OK main window loaded')
      app.exit(0)
    })
    window.webContents.once('did-fail-load', (_event, code, description, url) => {
      console.error(`CITADEX_SMOKE_FAIL page failed to load (${code} ${description}) ${url}`)
      app.exit(1)
    })
  }

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  installCloseWarning(window, ipcMain, () => jobs.listAll())

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(async () => {
  if (process.platform === 'win32') app.setAppUserModelId('Citadex.Notebook')
  const rendererOrigin = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
    ? new URL(process.env.ELECTRON_RENDERER_URL).origin
    : 'null'
  const packagedRendererPage = pathToFileURL(join(import.meta.dirname, '../renderer/index.html')).href
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingUrl = details.requestingUrl || webContents.getURL()
    callback(canUseRendererPermission(permission, requestingUrl, rendererOrigin, app.isPackaged, packagedRendererPage))
  })
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const requestingUrl = webContents?.getURL() ?? requestingOrigin
    return canUseRendererPermission(permission, requestingUrl, rendererOrigin, app.isPackaged, packagedRendererPage)
  })
  const userData = app.getPath('userData')
  mkdirSync(userData, { recursive: true })
  const database = openDatabase(join(userData, 'citadex.db'))
  app.on('will-quit', () => database.close())
  const voicesDirectory = join(app.getAppPath(), 'resources/voices')
  const settings = createSettings(database)
  const artifactThemes = createArtifactThemes(database, join(app.getAppPath(), 'resources'))
  const storageRoot = smokeMode ? join(userData, 'storage') : settings.get('storage.root') ?? 'D:/Citadex'
  const llamaPaths = readLlamaPaths(settings)
  const embeddingEngine = new LlamaServer({ id: 'embedding', mode: 'embedding', executablePath: llamaPaths.executablePath, modelPath: llamaPaths.embeddingModelPath })
  const scheduler = new EngineScheduler(console.info)
  registerArtifactThemeHandlers(ipcMain, artifactThemes)
  const setupService = createSetupService(settings, createSetupProbes, { mkdir: (path, options) => mkdirSync(path, options) })
  const modelPath = (suffix: string) => join(setupService.paths().modelsRoot, modelManifest.find(model => model.path.endsWith(suffix))!.path)
  const modelsRoot = setupService.paths().modelsRoot
  const zImageSelected = settings.get('illustration.model') === 'z-image-turbo'
  const illustrationEngine = new IllustrationEngine({
    executablePath: join(setupService.paths().appDataRoot, 'runtimes', sdServerRelativePath),
    diffusionModel: zImageSelected ? join(modelsRoot, 'image/z-image-turbo/z_image_turbo-Q8_0.gguf') : modelPath('flux-2-klein-4b-Q8_0.gguf'),
    vae: zImageSelected ? join(modelsRoot, 'image/vae/split_files/vae/ae.safetensors') : modelPath('diffusion_pytorch_model.safetensors'),
    llm: modelPath('Qwen3-4B-Instruct-2507-Q4_K_M.gguf'),
    ...(zImageSelected ? { steps: 8 } : {}),
  })
  const zImageDownloader = createZImageTurboDownloader(modelsRoot)
  registerIllustrationHandlers(ipcMain, artifactThemes, scheduler, illustrationEngine)
  registerModelDownloadHandlers(ipcMain, { send: (channel, payload) => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, payload)
  } }, zImageDownloader, illustrationEngine, settings, modelsRoot)
  const retriever = createRetriever(database, {
    embed: (texts, kind) => scheduler.run({ engine: embeddingEngine, execute: engine => engine.embed(texts, kind) }),
  })
  const chatEngine = new LlamaServer({ id: 'chat', mode: 'chat', executablePath: llamaPaths.executablePath, modelPath: llamaPaths.chatModelPath, mmprojPath: llamaPaths.mmprojPath })
  const audioEngine = new AudioCppEngine(defaultHiggsPaths)
  const workspace = createWorkspace(database, undefined, undefined, () => library)
  const artifacts = createArtifacts(database, { storageRoot, workspace, onChanged: notebookId => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send(artifactsChannels.changed, notebookId)
  } })
  registerArtifactsHandlers(ipcMain, artifacts)
  registerSlidesExportHandlers(ipcMain, createSlidesExporter({
    artifacts, databasePath: join(userData, 'citadex.db'), createWindow: options => new BrowserWindow(options),
    player: !app.isPackaged && process.env.ELECTRON_RENDERER_URL
      ? { url: `${process.env.ELECTRON_RENDERER_URL.replace(/\/$/, '')}/scene.html` }
      : { file: join(import.meta.dirname, '../renderer/scene.html') },
    showSaveDialog: options => dialog.showSaveDialog(options),
  }))
  registerVideoExportHandlers(ipcMain, createVideoExporter({ artifacts, showSaveDialog: options => dialog.showSaveDialog(options) }))
  // Both video Jobs draw frames in the same hidden window and save a video Artifact.
  const videoRender = {
    renderer: createVideoRenderer({
      createWindow: options => new BrowserWindow(options),
      player: !app.isPackaged && process.env.ELECTRON_RENDERER_URL
        ? { url: `${process.env.ELECTRON_RENDERER_URL.replace(/\/$/, '')}/render.html` }
        : { file: join(import.meta.dirname, '../renderer/render.html') },
      preload: join(import.meta.dirname, '../preload/render.cjs'),
    }),
    figureFiles: (deck: Parameters<typeof resolveStillsFigureFiles>[1]) => resolveStillsFigureFiles(join(userData, 'citadex.db'), deck),
    artifacts,
  }
  const devJobs = import.meta.env.DEV && !app.isPackaged
  const jobs = createJobs(database, {
    storageRoot, scheduler,
    types: [...(devJobs ? [demoJobType] : []), createDeepDiveJobType({
      database, scheduler, engine: chatEngine, retrieve: request => retriever.retrieve(request), audioEngine, voicesDirectory, artifacts,
    }), createSlidesJobType({ database, engine: chatEngine, artifacts,
      ...(illustrationEngine.isAvailable() ? { illustrate: (request, signal) => drawIllustration(request, scheduler, illustrationEngine, signal) } : {}),
    }), createVideoJobType({ database, engine: chatEngine,
      ...(illustrationEngine.isAvailable() ? { illustrate: (request, signal) => drawIllustration(request, scheduler, illustrationEngine, signal) } : {}),
      audio: { audioEngine, voicesDirectory }, render: videoRender,
    }), createSlidesVideoJobType({ database, engine: chatEngine, appDataDirectory: setupService.paths().appDataRoot,
      audio: { audioEngine, voicesDirectory }, render: videoRender,
    }), createDeckVideoJobType({ database, engine: chatEngine, artifacts, audio: { audioEngine, voicesDirectory }, render: videoRender,
    }), createVideoFormatJobType({ renderer: videoRender.renderer, figureFiles: videoRender.figureFiles, artifacts })],
    onStateChange: job => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(jobsChannels.stateChanged, job)
    },
    onQueueChange: state => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(jobsChannels.queueChanged, state)
    },
    notify: notification => { if (Notification.isSupported()) new Notification(notification).show() },
  })
  let jobsStopped = false
  app.on('before-quit', event => {
    if (jobsStopped) return
    event.preventDefault()
    void enrichment.stop().then(() => jobs.stop()).then(() => { jobsStopped = true; app.quit() })
  })
  registerSettingsHandlers(ipcMain, settings)
  registerSetupHandlers(ipcMain, setupService)
  registerTagsHandlers(ipcMain, createTags(database))
  registerDuplicatesHandlers(ipcMain, createDuplicates(database))
  workspace.purgeExpired()
  registerWorkspaceHandlers(ipcMain, workspace)
  registerChatHandlers(ipcMain, createChat(database, {
    workspace, scheduler, engine: chatEngine, retrieve: request => retriever.retrieve(request),
    enrichment: { yieldToForeground: () => enrichment.yieldToForeground() },
    log: console.info,
    onProgress: event => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(chatChannels.progress, event)
    },
  }))
  const enrichment = createEnrichment({
    database, storageRoot, jobs, scheduler, retriever, engine: chatEngine,
    log: console.info,
    enrichPdf: (pdfPath, outDir, options) => enrichPdf(pdfPath, outDir, { ...options, projectDirectory: join(app.getAppPath(), '../spikes/parse'), artifactsPath: 'C:/Citadex/docling-models' }),
    onStateChange: sourceId => {
      const row = database.get('SELECT * FROM sources WHERE id = ?', sourceId)
      const progress = enrichment.state(sourceId)
      if (!row || !progress) return
      const { state, step, done, total } = progress
      const notebookIds = database.all('SELECT notebook_id FROM notebook_sources WHERE source_id = ? ORDER BY notebook_id', sourceId).map(row => String(row.notebook_id))
      const source = { ...mapSource(row), notebookIds, enrichment: { state, step, done, total } }
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(libraryChannels.stateChanged, source)
    },
  })
  const library: Library = createLibrary(database, {
    enrichment,
    storageRoot,
    workspace,
    parser: createDoclingParser(join(app.getAppPath(), '../spikes/parse'), 'C:/Citadex/docling-models'),
    retriever,
    titler: { scheduler, engine: chatEngine },
    onStateChange: source => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(libraryChannels.stateChanged, source)
    },
  })
  enrichment.start()
  void library.recover().catch(() => {})
  void library.backfillBibliographicDetails().catch(() => {})
  // file: pages have an opaque origin, serialized as "null" in CORS.
  protocol.handle('citadex-media', async (request) => {
    const path = resolvePictureMediaPath(storageRoot, request.url, figureId => library.figureMediaPath?.(figureId) ?? null)
      ?? resolveSourceMediaPath(request.url, sourceId => library.sourceMediaPath(sourceId))
      ?? resolveArtifactMediaPath(request.url, id => artifacts.audioMediaPath(id))
      ?? resolveArtifactVideoMediaPath(request.url, (id, format) => artifacts.videoMediaPath(id, format))
      ?? resolveVoiceMediaPath(voicesDirectory, request.url)
    if (!path) return new Response(null, { status: 404, headers: mediaCorsHeaders(rendererOrigin) })
    try {
      const size = statSync(path).size
      return createMediaResponse(path, size, request.headers.get('range'), (start, end) => {
        const stream = start === undefined ? createReadStream(path) : createReadStream(path, { start, end })
        return Readable.toWeb(stream) as ReadableStream<Uint8Array>
      }, rendererOrigin)
    } catch {
      return new Response(null, { status: 404, headers: mediaCorsHeaders(rendererOrigin) })
    }
  })
  registerLibraryHandlers(ipcMain, library, { showOpenDialog: options => dialog.showOpenDialog(options), showSaveDialog: options => dialog.showSaveDialog(options) }, { readdirSync })
  const gpuMemoryMiB = await readGpuMemoryMiB()
  const lineUp = createLineUp(database, voicesDirectory, () => gpuMemoryMiB)
  registerJobsHandlers(ipcMain, jobs, devJobs ? notebookId => jobs.enqueue({ notebookId, type: 'demo', title: 'Demo', input: {} }) : undefined,
    (notebookId, sourceId) => Boolean(database.get('SELECT 1 FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)), lineUp, artifactThemes,
    (notebookId, sourceId) => Boolean(database.get("SELECT 1 FROM notebook_sources ns JOIN sources s ON s.id = ns.source_id WHERE ns.notebook_id = ? AND ns.source_id = ? AND s.state = 'ready' AND s.type IN ('pdf', 'pptx')", notebookId, sourceId)),
    (notebookId, artifactId) => artifacts.videoFormats(notebookId, artifactId),
    (notebookId, artifactId) => Boolean(database.get("SELECT 1 FROM artifacts WHERE id = ? AND notebook_id = ? AND kind = 'slides' AND deleted_at IS NULL", artifactId, notebookId)))
  registerRolesHandlers(ipcMain, lineUp)
  registerLineUpHandlers(ipcMain, lineUp)
  createWindow(jobs)
  // Runs after the window exists, one tick later, so the page load starts before any database scan.
  setImmediate(() => { void library.backfill() })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(jobs)
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
