import type { ToastOptions } from '../components'

export type VideoFormat = 'landscape' | 'portrait'
export const videoFormatLabels: Record<VideoFormat, '16:9' | '9:16'> = { landscape: '16:9', portrait: '9:16' }
export const otherVideoFormat = (format: VideoFormat): VideoFormat => format === 'landscape' ? 'portrait' : 'landscape'

/**
 * Starts the Job that renders the other format of a video from its saved script, narration and pictures,
 * and tells the owner what happened. Shared by the video view and the video row menu.
 */
export async function startVideoVersion(video: { id: string; notebookId: string }, format: VideoFormat, showToast: (toast: ToastOptions) => void) {
  try {
    await window.citadex.jobs.startVideoFormat(video.notebookId, { artifactId: video.id, format: videoFormatLabels[format] })
    showToast({ message: `Making the ${videoFormatLabels[format]} version` })
  } catch (cause) {
    // Asking again while its Job is queued or running is not a failure.
    if (cause instanceof Error && cause.message.includes('already being made')) showToast({ message: `The ${videoFormatLabels[format]} version is already being made` })
    else showToast({ message: `Could not start the ${videoFormatLabels[format]} version. Try again.`, tone: 'danger' })
  }
}
