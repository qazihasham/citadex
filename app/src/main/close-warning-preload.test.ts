import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import { closeWarningChannels } from '../shared/citadex'

test('preload exposes a close-warning listener and renderer response', async () => {
  vi.resetModules()
  const listeners = new Map<string, (...args: unknown[]) => void>()
  let bridge!: Citadex
  const send = vi.fn()
  vi.doMock('electron', () => ({
    contextBridge: { exposeInMainWorld: (_name: string, value: Citadex) => { bridge = value } },
    ipcRenderer: {
      invoke: vi.fn(),
      on: (channel: string, listener: (...args: unknown[]) => void) => listeners.set(channel, listener),
      removeListener: (channel: string) => listeners.delete(channel),
      send,
    },
    webUtils: { getPathForFile: vi.fn() },
  }))
  await import('../preload/index')

  const requested = vi.fn()
  const unsubscribe = bridge.closeWarning.onRequest(requested)
  listeners.get(closeWarningChannels.request)?.({}, 'Making audio')
  expect(requested).toHaveBeenCalledWith('Making audio')
  bridge.closeWarning.resolve(true)
  expect(send).toHaveBeenCalledWith(closeWarningChannels.resolve, true)
  unsubscribe()
  expect(listeners.has(closeWarningChannels.request)).toBe(false)
})
