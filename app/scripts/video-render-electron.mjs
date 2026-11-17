import process from 'node:process'
import path from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { log, error } from 'node:console'

// Runs inside Electron: renders one video in a hidden window. Arguments: <input.json> <result.json> <player directory>.
const [inputPath, resultPath, player] = process.argv.slice(2)
const { app, BrowserWindow } = await import('electron')
app.setPath('userData', path.join(path.dirname(inputPath), '.electron-user-data'))
// The capture must be exactly the canvas size, whatever the display scale.
app.commandLine.appendSwitch('force-device-scale-factor', '1')

async function run() {
  try {
    const { createVideoRenderer } = await import(pathToFileURL(path.join(player, 'video-render.mjs')).href)
    const renderer = createVideoRenderer({
      createWindow: options => new BrowserWindow(options),
      player: { file: path.join(player, 'render.html') },
      preload: path.join(player, 'render.cjs'),
    })
    const result = await renderer.render(JSON.parse(readFileSync(inputPath, 'utf8')), { onFrame: (frame, total) => log(`FRAME ${frame} ${total}`) })
    writeFileSync(resultPath, JSON.stringify(result))
    app.exit(0)
  } catch (cause) {
    error(cause instanceof Error ? cause.stack ?? cause.message : String(cause))
    app.exit(1)
  }
}

// Not awaited: Electron holds back 'ready' until the entry module has finished loading.
void app.whenReady().then(run)
