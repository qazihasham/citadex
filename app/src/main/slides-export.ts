import type { BrowserWindowConstructorOptions, SaveDialogOptions } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import type { Artifacts } from './artifacts'
import { captureScene } from './scene-capture'
import { resolveStillsFigureFiles } from './scene-stills-media'
import { buildSlidesPptx } from './slides-pptx'
import type { ScenePageManifest } from '../shared/scene-export'

type ExportWindow = Parameters<typeof captureScene>[0] & {
  loadFile(file: string): Promise<unknown>
  loadURL(url: string): Promise<unknown>
  destroy(): void
  webContents: Parameters<typeof captureScene>[0]['webContents'] & {
    setWindowOpenHandler(handler: () => { action: 'deny' }): void
    on(event: 'will-navigate', handler: (event: { preventDefault(): void }) => void): unknown
  }
}

async function embedPictures(pages: ScenePageManifest[]): Promise<void> {
  for (const page of pages) for (const element of page.elements) {
    if (element.type !== 'picture') continue
    if (element.src.startsWith('data:image/')) {
      const comma = element.src.indexOf(',')
      if (comma < 0) throw new Error('Invalid picture data')
      if (!element.src.slice(0, comma).endsWith(';base64')) {
        const mime = element.src.slice(5, comma)
        element.src = `data:${mime};base64,${Buffer.from(decodeURIComponent(element.src.slice(comma + 1))).toString('base64')}`
      }
    } else if (element.src.startsWith('file:')) {
      const file = fileURLToPath(element.src)
      const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' }[extname(file).toLowerCase()]
      if (!mime) throw new Error('Unsupported deck picture format')
      element.src = `data:${mime};base64,${(await readFile(file)).toString('base64')}`
    } else throw new Error('Deck pictures must be local files')
  }
}

async function playerPictureFiles(files: Record<string, string>): Promise<Record<string, string>> {
  const resolved: Record<string, string> = {}
  for (const [source, url] of Object.entries(files)) {
    const file = fileURLToPath(url)
    // Saved Source figures and Illustrations are PNGs. Data URLs also work when the dev player is served over HTTP.
    resolved[source] = `data:image/png;base64,${(await readFile(file)).toString('base64')}`
  }
  return resolved
}

/** Main owns the saved deck, local pictures, hidden player and native save dialog. */
export function createSlidesExporter(options: {
  artifacts: Pick<Artifacts, 'getSlides'>
  databasePath: string
  createWindow(options: BrowserWindowConstructorOptions): ExportWindow
  player: { file: string } | { url: string }
  showSaveDialog(options: SaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>
}) {
  return async (id: string, format: 'pptx' | 'pdf'): Promise<string | null> => {
    const artifact = options.artifacts.getSlides(id)
    const figureFiles = await playerPictureFiles(resolveStillsFigureFiles(options.databasePath, artifact.deck))
    const window = options.createWindow({ show: false, useContentSize: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: true, backgroundThrottling: false,
        partition: `scene-export-${randomUUID()}` } })
    let bytes: Buffer
    try {
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      window.webContents.on('will-navigate', event => event.preventDefault())
      if ('file' in options.player) await window.loadFile(options.player.file)
      else await window.loadURL(options.player.url)
      const result = await captureScene(window, { deck: artifact.deck, aspect: 'landscape', figureFiles }, { pdf: format === 'pdf' })
      if (format === 'pptx') {
        await embedPictures(result.pages)
        bytes = await buildSlidesPptx(artifact.title, result.pages)
      } else {
        if (!result.pdf) throw new Error('The Scene player did not produce a PDF')
        bytes = result.pdf
      }
    } finally { window.destroy() }
    const filename = Array.from(artifact.title, character => character.charCodeAt(0) < 32 ? '_' : character).join('')
      .replace(/[<>:"/\\|?*]/g, '_').replace(/[. ]+$/, '') || 'Slides'
    const choice = await options.showSaveDialog({ defaultPath: `${filename}.${format}`, filters: [
      { name: format === 'pptx' ? 'PowerPoint presentation' : 'PDF', extensions: [format] },
    ] })
    if (choice.canceled || !choice.filePath) return null
    await writeFile(choice.filePath, bytes)
    return choice.filePath
  }
}
