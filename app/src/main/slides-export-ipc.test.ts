import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { registerSlidesExportHandlers } from './ipc'

test('the preload export bridge accepts only a saved Artifact id and PPTX or PDF format', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const exporter = vi.fn(async () => 'Findings.pptx')
  registerSlidesExportHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, exporter)
  vi.resetModules()
  let bridge!: Citadex
  vi.doMock('electron', () => ({ contextBridge: { exposeInMainWorld: (_name: string, value: Citadex) => { bridge = value } },
    ipcRenderer: { invoke: async (channel: string, ...args: unknown[]) => {
      const handler = handlers.get(channel)
      if (!handler) throw new Error(`Missing handler: ${channel}`)
      return handler({}, ...args)
    } } }))
  try {
    await import('../preload/index')
    expect(await bridge.artifacts.exportSlides('deck-id', 'pptx')).toBe('Findings.pptx')
    await bridge.artifacts.exportSlides('deck-id', 'pdf')
    expect(exporter.mock.calls).toEqual([['deck-id', 'pptx'], ['deck-id', 'pdf']])
    const handler = [...handlers.values()][0]
    for (const args of [[], ['id'], ['', 'pdf'], [' ', 'pptx'], [3, 'pdf'], ['id', 'html'], ['id', 'PDF'], ['id', 'pdf', 'file.pdf']]) {
      expect(() => handler({}, ...args)).toThrow(TypeError)
    }
    expect(exporter).toHaveBeenCalledTimes(2)
  } finally { vi.doUnmock('electron') }
})
