import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { isAbsolute } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Deck } from '../shared/deck'
import { resolvePictureMediaPath } from './media'

function deckPictures(deck: Deck) {
  return deck.slides.flatMap(slide => [slide.picture, ...('pictures' in slide && Array.isArray(slide.pictures) ? slide.pictures.map(item => item.picture) : [])]).flatMap(picture => picture ? [picture] : [])
}

/** The capture player receives file URLs, never image bytes or database access. */
export function resolveStillsFigureFiles(databasePath: string, deck: Deck): Record<string, string> {
  // A Slides to video deck's Source page images are plain files saved by the Job; they need no catalogue lookup.
  const pageFiles = Object.fromEntries(deck.slides.flatMap(slide => slide.layout === 'SourcePage' ? [slide.image] : []).map(image => {
    if (!existsSync(image)) throw new Error(`Cannot resolve Source page image for stills: ${image}`)
    return [image, pathToFileURL(image).href]
  }))
  // A video Artifact keeps its Illustrations as plain files in its own folder, so its Job folder can be cleaned later.
  const savedFiles = Object.fromEntries(deckPictures(deck).filter(picture => isAbsolute(picture.src)).map(picture => {
    if (!existsSync(picture.src)) throw new Error(`Cannot resolve Illustration for stills: ${picture.src}`)
    return [picture.src, pathToFileURL(picture.src).href]
  }))
  const urls = new Set(deck.slides.flatMap(slide => [slide.picture, ...('pictures' in slide && Array.isArray(slide.pictures) ? slide.pictures.map(item => item.picture) : [])]
    .flatMap(picture => picture?.src.startsWith('citadex-media:') ? [picture.src] : [])))
  if (!urls.size) return { ...pageFiles, ...savedFiles }
  const database = new DatabaseSync(databasePath, { readOnly: true })
  try {
    const storageRoot = String(database.prepare("SELECT value FROM settings WHERE key = 'storage.root'").get()?.value ?? 'D:/Citadex')
    const lookup = database.prepare('SELECT image_path FROM source_figures WHERE id = ?')
    return { ...pageFiles, ...savedFiles, ...Object.fromEntries([...urls].map(url => {
      const file = resolvePictureMediaPath(storageRoot, url, id => {
        const row = lookup.get(id)
        return row ? String(row.image_path) : null
      })
      if (!file) throw new Error(`Cannot resolve ${url.startsWith('citadex-media://figures/') ? 'Source figure' : 'Illustration'} for stills: ${url}`)
      return [url, pathToFileURL(file).href]
    })) }
  } finally { database.close() }
}

/** Local pictures as data URLs, so a hidden player works whether it is a file or served over HTTP. */
export async function playerPictureFiles(files: Record<string, string>): Promise<Record<string, string>> {
  const resolved: Record<string, string> = {}
  for (const [source, url] of Object.entries(files)) {
    const file = fileURLToPath(url)
    // Saved Source figures and Illustrations are PNGs. Data URLs also work when the dev player is served over HTTP.
    resolved[source] = `data:image/png;base64,${(await readFile(file)).toString('base64')}`
  }
  return resolved
}
