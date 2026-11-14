import { expect, test, vi } from 'vitest'
import { setupChannels } from '../shared/citadex'
import { registerSetupHandlers } from './ipc'
import type { SetupService } from './setup-service'

const paths = { storageRoot: 'D:/Citadex', appDataRoot: 'C:/Citadex', modelsRoot: 'C:/Citadex/models', doclingProject: 'D:/Citadex/spikes/parse' }

test('Setup IPC exposes paths, checks, and completion through validated handlers', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const setup: SetupService = {
    paths: vi.fn(() => paths), check: vi.fn(async () => []), complete: vi.fn(), illustrationModelsAvailable: vi.fn(async () => true),
  }
  registerSetupHandlers({ handle: (channel, handler) => handlers.set(channel, handler) }, setup)

  expect([...handlers.keys()].sort()).toEqual([setupChannels.check, setupChannels.complete, setupChannels.paths, setupChannels.illustrationModelsAvailable].sort())
  expect(handlers.get(setupChannels.paths)!({})).toEqual(paths)
  await handlers.get(setupChannels.check)!({}, paths)
  handlers.get(setupChannels.complete)!({}, paths, true)
  expect(await handlers.get(setupChannels.illustrationModelsAvailable)!({})).toBe(true)
  expect(setup.check).toHaveBeenCalledWith(paths)
  expect(setup.complete).toHaveBeenCalledWith(paths, true)
  expect(() => handlers.get(setupChannels.paths)!({}, 'unexpected')).toThrow(TypeError)
  expect(() => handlers.get(setupChannels.check)!({}, { ...paths, storageRoot: 'C:/Citadex' })).toThrow(TypeError)
  expect(() => handlers.get(setupChannels.complete)!({}, paths, 'yes')).toThrow(TypeError)
})
