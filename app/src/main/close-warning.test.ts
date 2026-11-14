import { expect, test, vi } from 'vitest'
import { closeWarningChannels } from '../shared/citadex'
import type { Job } from '../shared/jobs'
import { installCloseWarning } from './close-warning'

test('prevents closing for a running Job until the renderer confirms Close', () => {
  let closeHandler: ((event: { preventDefault(): void }) => void) | undefined
  let resolveHandler: ((event: { sender: { id: number } }, shouldClose: boolean) => void) | undefined
  const preventDefault = vi.fn()
  const close = vi.fn()
  const send = vi.fn()
  const job = { id: 'job-1', title: 'Making audio', state: 'running' } as Job
  installCloseWarning({ webContents: { id: 7, send }, on: (_event, handler) => { closeHandler = handler }, close },
    { on: (_channel, handler) => { resolveHandler = handler } }, () => [job])

  closeHandler!({ preventDefault })
  expect(preventDefault).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledWith(closeWarningChannels.request, 'Making audio')
  resolveHandler!({ sender: { id: 7 } }, false)
  expect(close).not.toHaveBeenCalled()
  closeHandler!({ preventDefault })
  resolveHandler!({ sender: { id: 7 } }, true)
  expect(close).toHaveBeenCalledOnce()
  const allowedClose = { preventDefault: vi.fn() }
  closeHandler!(allowedClose)
  expect(allowedClose.preventDefault).not.toHaveBeenCalled()
})

test('does not warn while Jobs are only queued', () => {
  let closeHandler: ((event: { preventDefault(): void }) => void) | undefined
  installCloseWarning({ webContents: { id: 1, send: vi.fn() }, on: (_event, handler) => { closeHandler = handler }, close: vi.fn() },
    { on: vi.fn() }, () => [{ id: 'queued', state: 'queued' } as Job])
  const event = { preventDefault: vi.fn() }
  closeHandler!(event)
  expect(event.preventDefault).not.toHaveBeenCalled()
})
