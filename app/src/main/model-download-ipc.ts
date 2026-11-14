import { illustrationModelChannels, type Settings } from '../shared/citadex'
import { join } from 'node:path'
import type { IllustrationModelChoice, IllustrationEngine } from './illustration-engine'
import type { createZImageTurboDownloader } from './model-download'

type Downloader = ReturnType<typeof createZImageTurboDownloader>
export interface ModelDownloadIpc {
  handle(channel: string, listener: (_event: unknown, ...args: unknown[]) => unknown): void
}
export interface ModelDownloadEvents { send(channel: string, payload: unknown): void }

export const illustrationChoices = {
  'flux2-klein': (modelsRoot: string): IllustrationModelChoice => ({
    diffusionModel: join(modelsRoot, 'image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf'),
    vae: join(modelsRoot, 'image/flux2-vae/diffusion_pytorch_model.safetensors'),
    steps: 4,
    cfgScale: 1.0,
  }),
  'z-image-turbo': (modelsRoot: string): IllustrationModelChoice => ({
    diffusionModel: join(modelsRoot, 'image/z-image-turbo/z_image_turbo-Q8_0.gguf'),
    vae: join(modelsRoot, 'image/vae/split_files/vae/ae.safetensors'),
    steps: 8,
    cfgScale: 1.0,
  }),
} as const

export function registerModelDownloadHandlers(
  ipc: ModelDownloadIpc,
  events: ModelDownloadEvents,
  downloader: Downloader,
  engine: IllustrationEngine,
  settings: Settings,
  modelsRoot: string,
): void {
  let activeController: AbortController | undefined
  let activePromise: Promise<void> | undefined
  const flux = () => illustrationChoices['flux2-klein'](modelsRoot)
  const chooseFlux = async () => {
    await engine.setModel(flux())
    settings.set('illustration.model', 'flux2-klein')
  }

  ipc.handle(illustrationModelChannels.zImageAvailable, () => downloader.isAvailable())
  ipc.handle(illustrationModelChannels.select, async (_event, model) => {
    if (model === 'flux2-klein') { await chooseFlux(); return }
    if (model !== 'z-image-turbo') throw new TypeError('Unknown Illustration model')
    if (!await downloader.isAvailable()) throw new Error('Download Z-Image Turbo before choosing it')
    await engine.setModel(illustrationChoices['z-image-turbo'](modelsRoot))
    settings.set('illustration.model', 'z-image-turbo')
  })
  ipc.handle(illustrationModelChannels.downloadZImage, () => {
    if (activePromise) throw new Error('A model download is already in progress')
    activeController = new AbortController()
    const controller = activeController
    activePromise = downloader.download(controller.signal, progress => events.send(illustrationModelChannels.progress, progress))
      .catch(error => { if (!(error instanceof Error && error.name === 'AbortError')) throw error })
      .finally(() => { activePromise = undefined; activeController = undefined })
    return activePromise
  })
  ipc.handle(illustrationModelChannels.cancelDownload, async () => {
    activeController?.abort()
    await activePromise?.catch(error => { if (!(error instanceof Error && error.name === 'AbortError')) throw error })
  })
  ipc.handle(illustrationModelChannels.deleteZImage, async () => {
    if (settings.get('illustration.model') === 'z-image-turbo') await chooseFlux()
    await downloader.remove()
  })
}
