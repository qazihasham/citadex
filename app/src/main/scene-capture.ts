import type { PrintToPDFOptions } from 'electron'
import type { Deck } from '../shared/deck'
import { scenePixelsPerInch, type ScenePageManifest } from '../shared/scene-export'
import { canvasSize } from '../renderer/src/scene/layout'

type CaptureWindow = {
  setContentSize(width: number, height: number): void
  webContents: {
    executeJavaScript(script: string): Promise<unknown>
    printToPDF(options: PrintToPDFOptions): Promise<Buffer>
  }
}
type CaptureInput = { aspect: 'landscape' | 'portrait'; figureFiles?: Record<string, string> } & ({ deck: Deck } | { theme: string })

/** Shared by the app export and the stills command; the caller owns the hidden window. */
export async function captureScene(window: CaptureWindow, input: CaptureInput, options: {
  pdf?: boolean
  onPage?: (index: number, page: ScenePageManifest, overflow: string[]) => Promise<void> | void
} = {}): Promise<{ pages: ScenePageManifest[]; pdf?: Buffer }> {
  const size = canvasSize(input.aspect)
  window.setContentSize(size.width, size.height)
  const prepare = 'deck' in input
    ? `window.sceneStills.prepareDeck(${JSON.stringify(input.deck)}, ${JSON.stringify(input.aspect)}, ${JSON.stringify(input.figureFiles ?? {})})`
    : `window.sceneStills.prepare(${JSON.stringify(input.theme)}, ${JSON.stringify(input.aspect)})`
  const count = await window.webContents.executeJavaScript(prepare)
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) throw new Error('The deck has no pages')
  const pages: ScenePageManifest[] = []
  for (let index = 0; index < count; index++) {
    const status = await window.webContents.executeJavaScript(`window.sceneStills.show(${index})`) as { overflow: string[] }
    const page = await window.webContents.executeJavaScript('window.sceneStills.manifest()') as ScenePageManifest
    if (page.width !== size.width || page.height !== size.height) throw new Error('Manifest size differs from Scene canvas')
    pages.push(page)
    await options.onPage?.(index, page, status.overflow)
  }
  if (!options.pdf) return { pages }
  const printed = await window.webContents.executeJavaScript('window.sceneStills.print()')
  if (printed !== pages.length) throw new Error('PDF page count differs from the deck')
  const pdf = await window.webContents.printToPDF({
    preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    pageSize: { width: size.width / scenePixelsPerInch, height: size.height / scenePixelsPerInch },
  })
  return { pages, pdf }
}
