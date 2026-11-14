import process from 'node:process'
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath, URL } from 'node:url'
import path from 'node:path'
import { log, error } from 'node:console'

const appRoot = fileURLToPath(new URL('..', import.meta.url))
const output = 'C:/Citadex/scratch/cit-216-stills'
const player = path.join(output, '.player')
const themes = ['paper', 'vivid', 'bold', 'calm', 'whiteboard', 'cozy', 'academic', 'night']

if (!process.versions.electron) {
  const { build } = await import('vite')
  await mkdir(player, { recursive: true })
  await mkdir(path.join(output, '.electron-user-data'), { recursive: true })
  await build({
    root: appRoot, configFile: false, logLevel: 'error',
    build: {
      outDir: player, emptyOutDir: false, minify: false,
      lib: { entry: path.join(appRoot, 'src/renderer/src/scene/stills.ts'), formats: ['iife'], name: 'SceneStills', fileName: () => 'player.js' },
    },
  })
  await writeFile(path.join(player, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Citadex Scene stills</title></head><body><script src="./player.js"></script></body></html>')
  const { default: electron } = await import('electron')
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const code = await new Promise((resolve, reject) => {
    const child = spawn(electron, [fileURLToPath(import.meta.url)], { env, stdio: 'inherit', windowsHide: true })
    child.once('error', reject)
    child.once('exit', resolve)
  })
  process.exitCode = code ?? 1
} else {
  void import('electron').then(({ app, BrowserWindow }) => {
    app.setPath('userData', path.join(output, '.electron-user-data'))
    app.commandLine.appendSwitch('force-device-scale-factor', '1')

    async function capture() {
      log('Scene capture: Electron ready')
      let window
      try {
        window = new BrowserWindow({
          width: 1920, height: 1080, useContentSize: true, show: false,
          webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: true, backgroundThrottling: false },
        })
        // A dev-only, local player. The renderer gets no file or model bridge.
        window.webContents.session.webRequest.onBeforeRequest((details, callback) => {
          callback({ cancel: !details.url.startsWith('file:') && !details.url.startsWith('data:') })
        })
        await window.loadFile(path.join(player, 'index.html'))
        log('Scene capture: player loaded')
        const manifest = []
        for (const theme of themes) {
          for (const aspect of ['landscape', 'portrait']) {
            const size = aspect === 'landscape' ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 }
            window.setContentSize(size.width, size.height)
            const count = await window.webContents.executeJavaScript(`window.sceneStills.prepare(${JSON.stringify(theme)}, ${JSON.stringify(aspect)})`)
            log(`Scene capture: ${theme}/${aspect}, ${count} pages`)
            for (let page = 0; page < count; page++) {
              await window.webContents.executeJavaScript(`window.sceneStills.show(${page})`)
              const image = await window.webContents.capturePage({ x: 0, y: 0, ...size })
              if (image.getSize().width !== size.width || image.getSize().height !== size.height) throw new Error('Capture size differs from Scene canvas')
              const filename = `${theme}-${aspect}-${page + 1}.png`
              await writeFile(path.join(output, filename), image.toPNG())
              manifest.push({ filename, theme, aspect, page: page + 1, ...size })
            }
          }
        }
        await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
        log(`Wrote ${manifest.length} stills (8 themes, 2 formats) to ${output}`)
      } catch (cause) {
        error(cause)
        process.exitCode = 1
      } finally {
        window?.destroy()
        app.exit(process.exitCode ?? 0)
      }
    }

    void app.whenReady().then(capture)
  })
}
