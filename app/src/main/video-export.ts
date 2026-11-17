import type { SaveDialogOptions } from 'electron'
import { copyFile } from 'node:fs/promises'
import type { Artifacts } from './artifacts'

/** Copies a video Artifact's saved MP4 to a file the owner picks. Main owns the Artifact folder and the native save dialog. */
export function createVideoExporter(options: {
  artifacts: { getVideo: (id: string) => Pick<ReturnType<Artifacts['getVideo']>, 'title' | 'formats'> }
  showSaveDialog(options: SaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>
}) {
  return async (id: string, format: 'landscape' | 'portrait'): Promise<string | null> => {
    const artifact = options.artifacts.getVideo(id)
    const source = artifact.formats[format]
    if (!source) throw new Error(`This video's ${format} format was not saved`)
    const filename = Array.from(artifact.title, character => character.charCodeAt(0) < 32 ? '_' : character).join('')
      .replace(/[<>:"/\\|?*]/g, '_').replace(/[. ]+$/, '') || 'Video'
    const choice = await options.showSaveDialog({ defaultPath: `${filename}.mp4`, filters: [{ name: 'MP4 video', extensions: ['mp4'] }] })
    if (choice.canceled || !choice.filePath) return null
    await copyFile(source, choice.filePath)
    return choice.filePath
  }
}
