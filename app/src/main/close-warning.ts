import { closeWarningChannels } from '../shared/citadex'
import type { Job } from '../shared/jobs'

type CloseWindow = {
  webContents: { id: number; send(channel: string, title: string): void }
  on(event: 'close', listener: (event: { preventDefault(): void }) => void): void
  close(): void
}
type CloseIpc = {
  on(channel: string, listener: (event: { sender: { id: number } }, shouldClose: boolean) => void): void
}

export function installCloseWarning(window: CloseWindow, ipc: CloseIpc, listJobs: () => Job[]) {
  let allowClose = false
  let waiting = false
  window.on('close', event => {
    if (allowClose) return
    const activeJob = listJobs().find(job => job.state === 'running' || job.state === 'waiting')
    if (!activeJob) return
    event.preventDefault()
    if (!waiting) {
      waiting = true
      window.webContents.send(closeWarningChannels.request, activeJob.title)
    }
  })
  ipc.on(closeWarningChannels.resolve, (event, shouldClose) => {
    if (event.sender.id !== window.webContents.id || !waiting) return
    waiting = false
    if (shouldClose) {
      allowClose = true
      window.close()
    }
  })
}
