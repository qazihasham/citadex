import { realpathSync } from 'node:fs'
import { extname, isAbsolute, relative, resolve, sep } from 'node:path'
import { jobStageDirectoryName } from './job-stage-paths'

const contentTypes: Record<string, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.json': 'application/json',
}

export function mediaCorsHeaders(rendererOrigin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': rendererOrigin,
    'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
  }
}

export function createMediaResponse(
  filePath: string,
  size: number,
  rangeHeader: string | null,
  createStream: (start?: number, end?: number) => ReadableStream<Uint8Array>,
  rendererOrigin = 'null',
): Response {
  const headers = new Headers({
    ...mediaCorsHeaders(rendererOrigin),
    'Content-Type': contentTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes',
  })
  const range = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader ?? '')

  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    const end = range[2] && range[1] ? Math.min(Number(range[2]), size - 1) : size - 1
    if (start >= size || start > end || size === 0) {
      headers.set('Content-Range', `bytes */${size}`)
      headers.set('Content-Length', '0')
      return new Response(null, { status: 416, headers })
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
    headers.set('Content-Length', String(end - start + 1))
    return new Response(createStream(start, end), { status: 206, headers })
  }

  headers.set('Content-Length', String(size))
  return new Response(createStream(), { status: 200, headers })
}

export function resolveVoiceMediaPath(voicesDirectory: string, url: string): string | null {
  // Match the raw URL before any URL parser can normalise traversal segments.
  // Only a Voice id and a WAV filename are allowed; percent escapes are excluded.
  const match = /^citadex-media:\/\/voices\/([a-z0-9-]+)\/([a-z0-9-]+\.wav)$/.exec(url)
  if (!match) return null
  return resolve(voicesDirectory, match[1], match[2])
}

export function resolveSourceMediaPath(url: string, sourcePath: (sourceId: string) => string | null): string | null {
  const match = /^citadex-media:\/\/sources\/([a-z0-9-]+)$/.exec(url)
  if (!match) return null
  try { return sourcePath(match[1]) } catch { return null }
}

export function resolveArtifactMediaPath(url: string, audioPath: (id: string) => string | null): string | null {
  const match = /^citadex-media:\/\/artifacts\/([a-z0-9-]+)\/audio\.wav$/.exec(url)
  if (!match) return null
  try { return audioPath(match[1]) } catch { return null }
}

/** A video Artifact's MP4, by saved format; the file names are fixed, so nothing else in the Artifact folder is reachable. */
export function resolveArtifactVideoMediaPath(url: string, videoPath: (id: string, format: 'landscape' | 'portrait') => string | null): string | null {
  const match = /^citadex-media:\/\/artifacts\/([a-z0-9-]+)\/video-(landscape|portrait)\.mp4$/.exec(url)
  if (!match) return null
  try { return videoPath(match[1], match[2] as 'landscape' | 'portrait') } catch { return null }
}

export function resolveFigureMediaPath(storageRoot: string, url: string, figurePath: (figureId: string) => string | null): string | null {
  const match = /^citadex-media:\/\/figures\/([a-z0-9-]+)$/.exec(url)
  if (!match) return null
  try {
    const library = realpathSync(resolve(storageRoot, 'Library'))
    const image = realpathSync(figurePath(match[1]) ?? '')
    const pathFromLibrary = relative(library, image)
    if (!pathFromLibrary || pathFromLibrary === '..' || pathFromLibrary.startsWith(`..${sep}`) || isAbsolute(pathFromLibrary)) return null
    return image
  } catch { return null }
}

export function resolveIllustrationMediaPath(storageRoot: string, url: string): string | null {
  const match = /^citadex-media:\/\/illustrations\/([a-z0-9-]+)\/(illustration-(?:[a-f0-9]{16}|\d+-\d+)\.png)$/.exec(url)
  if (!match) return null
  try {
    const jobs = realpathSync(resolve(storageRoot, 'Jobs'))
    const job = realpathSync(resolve(jobs, match[1]))
    if (relative(jobs, job).startsWith('..') || isAbsolute(relative(jobs, job))) return null
    const stage = realpathSync(resolve(job, jobStageDirectoryName(4, 'illustrations')))
    if (relative(job, stage).startsWith('..') || isAbsolute(relative(job, stage))) return null
    const image = realpathSync(resolve(stage, match[2]))
    const fromStage = relative(stage, image)
    return !fromStage || fromStage.startsWith('..') || isAbsolute(fromStage) ? null : image
  } catch { return null }
}

/** Resolve deck picture URLs with the same Library and Job boundaries in every consumer. */
export function resolvePictureMediaPath(storageRoot: string, url: string, figurePath: (figureId: string) => string | null): string | null {
  return resolveFigureMediaPath(storageRoot, url, figurePath) ?? resolveIllustrationMediaPath(storageRoot, url)
}
