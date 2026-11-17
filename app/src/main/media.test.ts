import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createMediaResponse, resolveArtifactVideoMediaPath, resolveFigureMediaPath, resolveSourceMediaPath, resolveVoiceMediaPath } from './media'

let directory: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-media-'))
  mkdirSync(join(directory, 'david'))
  writeFileSync(join(directory, 'david/preview.wav'), 'preview')
})

afterEach(() => { rmSync(directory, { recursive: true }) })

test('resolves a Voice preview inside the Voice library', () => {
  expect(resolveVoiceMediaPath(directory, 'citadex-media://voices/david/preview.wav')).toBe(join(directory, 'david/preview.wav'))
})

test('resolves only PDF media URLs for a known Source', () => {
  const sourcePath = (sourceId: string) => sourceId === 'source-1' ? 'D:/Library/source-1/paper.pdf' : null
  expect(resolveSourceMediaPath('citadex-media://sources/source-1', sourcePath)).toBe('D:/Library/source-1/paper.pdf')
  expect(resolveSourceMediaPath('citadex-media://sources/unknown', sourcePath)).toBeNull()
  expect(resolveSourceMediaPath('citadex-media://sources/../secret', sourcePath)).toBeNull()
  expect(resolveSourceMediaPath('file:///D:/Library/source-1/paper.pdf', sourcePath)).toBeNull()
})

test('resolves a Figure image only when its path is inside the storage Library', () => {
  const storageRoot = join(directory, 'storage')
  const library = join(storageRoot, 'Library')
  const outside = join(directory, 'outside.png')
  mkdirSync(join(library, 'source-1'), { recursive: true })
  writeFileSync(join(library, 'source-1/figure.png'), 'image')
  writeFileSync(outside, 'secret')
  const lookup = (id: string) => id === 'figure-1' ? join(library, 'source-1/figure.png') : id === 'figure-2' ? outside : null

  expect(resolveFigureMediaPath(storageRoot, 'citadex-media://figures/figure-1', lookup)).toBe(join(library, 'source-1/figure.png'))
  expect(resolveFigureMediaPath(storageRoot, 'citadex-media://figures/figure-2', lookup)).toBeNull()
})

test('serves the full media file with its type, size, and byte-range support', async () => {
  const response = createMediaResponse('preview.wav', 4, null, (start, end) => mediaStream(start, end))

  expect(response.status).toBe(200)
  expect(response.headers.get('Content-Type')).toBe('audio/wav')
  expect(response.headers.get('Content-Length')).toBe('4')
  expect(response.headers.get('Accept-Ranges')).toBe('bytes')
  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([10, 20, 30, 40])
})

test.each([
  ['bytes=1-2', 'bytes 1-2/4', [20, 30]],
  ['bytes=2-', 'bytes 2-3/4', [30, 40]],
  ['bytes=-2', 'bytes 2-3/4', [30, 40]],
])('serves the requested bytes for Range %s', async (range, contentRange, expected) => {
  const response = createMediaResponse('preview.wav', 4, range, (start, end) => mediaStream(start, end))

  expect(response.status).toBe(206)
  expect(response.headers.get('Content-Range')).toBe(contentRange)
  expect(response.headers.get('Content-Length')).toBe(String(expected.length))
  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(expected)
})

test('rejects an unsatisfiable byte range', () => {
  const response = createMediaResponse('preview.wav', 4, 'bytes=4-', () => mediaStream())

  expect(response.status).toBe(416)
  expect(response.headers.get('Content-Range')).toBe('bytes */4')
})

function mediaStream(start?: number, end?: number): ReadableStream<Uint8Array> {
  const bytes = new Uint8Array([10, 20, 30, 40])
  const selected = bytes.slice(start, end === undefined ? undefined : end + 1)
  return new ReadableStream({
    start(controller) {
      controller.enqueue(selected)
      controller.close()
    },
  })
}

test.each([
  'citadex-media://voices/../secret.wav',
  'citadex-media://voices/david/../../secret.wav',
  'citadex-media://voices/david/../david/preview.wav',
  'citadex-media://voices//C:/secret.wav',
  'citadex-media://voices/C:\\secret.wav',
  'citadex-media://voices//etc/secret.wav',
  'citadex-media://voices/%2e%2e/secret.wav',
  'citadex-media://voices/david%2f..%2fsecret.wav',
  'citadex-media://voices/david%5c..%5csecret.wav',
  'citadex-media://voices/%252e%252e/secret.wav',
  'citadex-media://voices/david/preview.mp3',
  'citadex-media://voices/catalogue.json',
  'citadex-media://other/david/preview.wav',
  'file:///david/preview.wav',
])('rejects unsafe or non-WAV media URL %s', (url) => {
  expect(resolveVoiceMediaPath(directory, url)).toBeNull()
})

test('resolves an Artifact video only for a saved format and serves it as MP4', () => {
  const videoPath = (id: string, format: 'landscape' | 'portrait') => id === 'video-1' && format === 'landscape' ? 'D:/Artifacts/video-1/video-landscape.mp4' : null
  expect(resolveArtifactVideoMediaPath('citadex-media://artifacts/video-1/video-landscape.mp4', videoPath)).toBe('D:/Artifacts/video-1/video-landscape.mp4')
  for (const url of ['citadex-media://artifacts/video-1/video-portrait.mp4', 'citadex-media://artifacts/other/video-landscape.mp4', 'citadex-media://artifacts/video-1/video-square.mp4',
    'citadex-media://artifacts/../video-landscape.mp4', 'citadex-media://artifacts/video-1/../video-landscape.mp4', 'citadex-media://artifacts/video-1/script.json', 'file:///D:/video-landscape.mp4']) {
    expect(resolveArtifactVideoMediaPath(url, videoPath)).toBeNull()
  }
  expect(resolveArtifactVideoMediaPath('citadex-media://artifacts/video-1/video-landscape.mp4', () => { throw new Error('gone') })).toBeNull()
  expect(createMediaResponse('video-landscape.mp4', 4, null, (start, end) => mediaStream(start, end)).headers.get('Content-Type')).toBe('video/mp4')
})
