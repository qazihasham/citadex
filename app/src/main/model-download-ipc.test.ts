import { expect, test, vi } from 'vitest'
import { illustrationModelChannels, type Settings } from '../shared/citadex'
import { IllustrationEngine } from './illustration-engine'
import { registerModelDownloadHandlers, type ModelDownloadIpc } from './model-download-ipc'
import { createModelDownloader } from './model-download'

test('selecting Z-Image persists the choice and deleting it switches back to FLUX', async () => {
  const handlers = new Map<string, (_event: unknown, ...args: unknown[]) => unknown>()
  const ipc: ModelDownloadIpc = { handle: (channel, listener) => { handlers.set(channel, listener) } }
  let selected = 'flux2-klein'
  const settings: Settings = {
    get: vi.fn(() => selected),
    set: vi.fn((_key, value) => { selected = value }),
    videoDefaults: vi.fn(), slidesDefaults: vi.fn(),
  }
  const engine = new IllustrationEngine({ executablePath: 'sd-server', diffusionModel: 'flux', vae: 'flux-vae', llm: 'qwen' })
  const downloader = createModelDownloader({ modelsRoot: 'models', files: [] })
  registerModelDownloadHandlers(ipc, { send: vi.fn() }, downloader, engine, settings, 'models')

  await handlers.get(illustrationModelChannels.select)!({}, 'z-image-turbo')

  expect(selected).toBe('z-image-turbo')
  expect(engine.getModel()).toMatchObject({ diffusionModel: expect.stringContaining('z_image_turbo-Q8_0.gguf'), steps: 8 })

  await handlers.get(illustrationModelChannels.deleteZImage)!({})

  expect(selected).toBe('flux2-klein')
  expect(engine.getModel()).toMatchObject({ diffusionModel: expect.stringContaining('flux-2-klein-4b-Q8_0.gguf'), steps: 4 })
})
