import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export interface DownloadableModelFile {
  path: string
  url: string
  bytes: number
  sha256: string
}

export interface ModelDownloadProgress { path: string; receivedBytes: number; totalBytes: number }
export interface ModelDownloaderOptions {
  modelsRoot: string
  files: DownloadableModelFile[]
  origin?: string
  fetch?: typeof globalThis.fetch
}

export const zImageTurboFiles: DownloadableModelFile[] = [
  {
    path: 'image/z-image-turbo/z_image_turbo-Q8_0.gguf',
    url: 'https://huggingface.co/leejet/Z-Image-Turbo-GGUF/resolve/c61c0e422dc8b541b7548cf33a4ef8302b0f8085/z_image_turbo-Q8_0.gguf',
    bytes: 6577440704,
    sha256: 'df1c5baa86d1398c979495a6072dbcee79444fdb884a2445582ba0769c44e9a1',
  },
  {
    path: 'image/vae/split_files/vae/ae.safetensors',
    url: 'https://huggingface.co/Comfy-Org/z_image_turbo/resolve/6fc90a3b1b653e935a0d175e260736de25b84df5/split_files/vae/ae.safetensors',
    bytes: 335304388,
    sha256: 'afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38',
  },
]

export function createZImageTurboDownloader(modelsRoot: string, fetch?: typeof globalThis.fetch) {
  return createModelDownloader({ modelsRoot, files: zImageTurboFiles, fetch })
}

export function createModelDownloader(options: ModelDownloaderOptions) {
  const fetchFile = options.fetch ?? globalThis.fetch
  let downloading = false

  async function validFile(file: DownloadableModelFile): Promise<boolean> {
    try {
      const info = await stat(join(options.modelsRoot, file.path))
      return info.isFile() && info.size === file.bytes && await hashFile(join(options.modelsRoot, file.path)) === file.sha256
    } catch { return false }
  }

  async function download(signal?: AbortSignal, onProgress?: (progress: ModelDownloadProgress) => void): Promise<void> {
    if (downloading) throw new Error('A model download is already in progress')
    downloading = true
    try {
      for (const file of options.files) {
        signal?.throwIfAborted()
        if (await validFile(file)) continue
        const destination = join(options.modelsRoot, file.path)
        const partial = `${destination}.part`
        await mkdir(dirname(destination), { recursive: true })
        let offset = await fileSize(partial)
        if (offset >= file.bytes) {
          if (offset === file.bytes && await hashFile(partial) === file.sha256) {
            await rename(partial, destination)
            continue
          }
          await rm(partial, { force: true })
          offset = 0
        }
        const headers = offset ? { Range: `bytes=${offset}-` } : undefined
        const url = options.origin ? new URL(file.url, options.origin).href : file.url
        const response = await fetchFile(url, { headers, signal })
        if (offset && response.status === 200) offset = 0
        else if (response.status !== (offset ? 206 : 200)) throw new Error(`Model download returned HTTP ${response.status}`)
        if (!response.body) throw new Error('Model download response had no body')
        let receivedBytes = offset
        const source = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>)
        source.on('data', chunk => {
          receivedBytes += Buffer.byteLength(chunk)
          onProgress?.({ path: file.path, receivedBytes, totalBytes: file.bytes })
        })
        const output = createWriteStream(partial, { flags: offset ? 'a' : 'w' })
        await pipeline(source, output, { signal })
        const receivedSize = await fileSize(partial)
        if (receivedSize !== file.bytes) throw new Error(`Model download size mismatch for ${file.path}: expected ${file.bytes} bytes, found ${receivedSize}`)
        if (await hashFile(partial) !== file.sha256) {
          await rm(partial, { force: true })
          throw new Error(`Model download SHA-256 mismatch for ${file.path}`)
        }
        await rename(partial, destination)
      }
    } finally { downloading = false }
  }

  async function remove(): Promise<void> {
    if (downloading) throw new Error('Cannot delete models while a download is in progress')
    await Promise.all(options.files.flatMap(file => [file.path, `${file.path}.part`].map(path => rm(join(options.modelsRoot, path), { force: true }))))
  }

  async function isAvailable(): Promise<boolean> {
    for (const file of options.files) if (!await validFile(file)) return false
    return true
  }

  return { download, remove, isAvailable }
}

async function fileSize(path: string): Promise<number> {
  try { return (await stat(path)).size } catch { return 0 }
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
