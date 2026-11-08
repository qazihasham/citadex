import { resolve } from 'node:path'

export function resolveVoiceMediaPath(voicesDirectory: string, url: string): string | null {
  // Match the raw URL before any URL parser can normalise traversal segments.
  // Only a Voice id and a WAV filename are allowed; percent escapes are excluded.
  const match = /^citadex-media:\/\/voices\/([a-z0-9-]+)\/([a-z0-9-]+\.wav)$/.exec(url)
  if (!match) return null
  return resolve(voicesDirectory, match[1], match[2])
}
