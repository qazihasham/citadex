import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import type { Deck } from '../shared/deck'
import { resolveFigureMediaPath } from './media'

/** The capture player receives file URLs, never image bytes or database access. */
export function resolveStillsFigureFiles(databasePath: string, deck: Deck): Record<string, string> {
  const urls = new Set(deck.slides.flatMap(slide => [slide.picture, ...('pictures' in slide ? slide.pictures.map(item => item.picture) : [])]
    .flatMap(picture => picture?.kind === 'source-figure' && picture.src.startsWith('citadex-media:') ? [picture.src] : [])))
  if (!urls.size) return {}
  const database = new DatabaseSync(databasePath, { readOnly: true })
  try {
    const storageRoot = String(database.prepare("SELECT value FROM settings WHERE key = 'storage.root'").get()?.value ?? 'D:/Citadex')
    const lookup = database.prepare('SELECT image_path FROM source_figures WHERE id = ?')
    return Object.fromEntries([...urls].map(url => {
      const file = resolveFigureMediaPath(storageRoot, url, id => {
        const row = lookup.get(id)
        return row ? String(row.image_path) : null
      })
      if (!file) throw new Error(`Cannot resolve Source figure for stills: ${url}`)
      return [url, pathToFileURL(file).href]
    }))
  } finally { database.close() }
}
