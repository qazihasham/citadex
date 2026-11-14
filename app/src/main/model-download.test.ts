import { createServer, type Server } from 'node:http'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { createModelDownloader, type DownloadableModelFile } from './model-download'

const payload = Buffer.from('resumable model')
const file: DownloadableModelFile = {
  path: 'image/z-image-turbo/model.gguf',
  url: '/model.gguf',
  bytes: payload.length,
  sha256: createHash('sha256').update(payload).digest('hex'),
}
let server: Server | undefined
let root = ''
let origin = ''

afterEach(async () => {
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()))
  server = undefined
  if (root) await rm(root, { recursive: true, force: true })
  root = ''
})

async function serve(handler: (request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse) => void) {
  server = createServer(handler)
  await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('server did not bind')
  origin = `http://127.0.0.1:${address.port}`
  root = await mkdtemp(join(tmpdir(), 'citadex-model-download-'))
}

test('resumes a partial file with Range, verifies its checksum and completes it', async () => {
  let range = ''
  await serve((request, response) => {
    range = request.headers.range ?? ''
    const offset = Number(range.replace('bytes=', '').replace('-', ''))
    response.writeHead(offset ? 206 : 200, { 'content-length': payload.length - offset, 'content-range': `bytes ${offset}-${payload.length - 1}/${payload.length}` })
    response.end(payload.subarray(offset))
  })
  const partialPath = join(root, `${file.path}.part`)
  await import('node:fs/promises').then(fs => fs.mkdir(join(root, 'image/z-image-turbo'), { recursive: true }))
  await writeFile(partialPath, payload.subarray(0, 5))
  const downloader = createModelDownloader({ modelsRoot: root, files: [file], origin })

  await downloader.download()

  expect(range).toBe('bytes=5-')
  expect(await readFile(join(root, file.path))).toEqual(payload)
  await expect(readFile(partialPath)).rejects.toThrow()
})

test('rejects a completed download with a bad checksum', async () => {
  await serve((_request, response) => response.end(payload))
  const downloader = createModelDownloader({ modelsRoot: root, files: [{ ...file, sha256: '0'.repeat(64) }], origin })

  await expect(downloader.download()).rejects.toThrow(/SHA-256/)
  await expect(readFile(join(root, file.path))).rejects.toThrow()
})

test('cancelling keeps the partial file so a later download can resume', async () => {
  await serve((_request, response) => {
    response.writeHead(200, { 'content-length': payload.length })
    response.write(payload.subarray(0, 5))
    setTimeout(() => response.end(payload.subarray(5)), 200)
  })
  const downloader = createModelDownloader({ modelsRoot: root, files: [file], origin })
  const controller = new AbortController()
  const pending = downloader.download(controller.signal)
  setTimeout(() => controller.abort(), 30)

  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect((await readFile(join(root, `${file.path}.part`))).length).toBeGreaterThan(0)
})
