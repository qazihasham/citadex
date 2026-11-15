import { expect, test, vi } from 'vitest'
import { captureScene } from './scene-capture'
import type { ScenePageManifest } from '../shared/scene-export'

test.each(['landscape', 'portrait'] as const)('captures measured pages and prints the same deck at the %s canvas size', async aspect => {
  const manifest: ScenePageManifest = { layout: 'Title', width: aspect === 'landscape' ? 1920 : 1080, height: aspect === 'landscape' ? 1080 : 1920,
    background: 'FAF8F3', notes: '', elements: [] }
  const executeJavaScript = vi.fn(async (script: string) => {
    if (script.includes('.prepare(')) return 2
    if (script.includes('.show(')) return { overflow: [] }
    if (script.includes('.manifest(')) return manifest
    if (script.includes('.print(')) return 2
    throw new Error(`Unexpected player command: ${script}`)
  })
  const printToPDF = vi.fn(async () => Buffer.from('PDF bytes supplied by Chromium'))
  const setContentSize = vi.fn()
  const onPage = vi.fn()
  const result = await captureScene({ setContentSize, webContents: { executeJavaScript, printToPDF } }, { theme: 'paper', aspect }, { pdf: true, onPage })
  expect(result.pages).toEqual([manifest, manifest])
  expect(onPage.mock.calls.map(call => call[0])).toEqual([0, 1])
  expect(result.pdf?.toString()).toBe('PDF bytes supplied by Chromium')
  expect(setContentSize).toHaveBeenCalledWith(manifest.width, manifest.height)
  expect(printToPDF).toHaveBeenCalledWith({ preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    pageSize: aspect === 'landscape' ? { width: 13.333333333333334, height: 7.5 } : { width: 7.5, height: 13.333333333333334 } })
  expect(executeJavaScript.mock.calls.at(-1)?.[0]).toBe('window.sceneStills.print()')
})
