import { contextBridge, ipcRenderer } from 'electron'
import { videoRenderChannels } from '../shared/video-render-channels'

/** The hidden render page's whole bridge: its plan, the narration bytes, one captured frame at a time, and the MP4 as it is written. */
contextBridge.exposeInMainWorld('videoRender', {
  load: () => ipcRenderer.invoke(videoRenderChannels.load),
  readAudio: (startSample: number, sampleCount: number) => ipcRenderer.invoke(videoRenderChannels.audio, startSample, sampleCount),
  captureFrame: () => ipcRenderer.invoke(videoRenderChannels.capture),
  write: (position: number, data: Uint8Array) => ipcRenderer.invoke(videoRenderChannels.write, position, data),
  progress: (frame: number) => ipcRenderer.invoke(videoRenderChannels.progress, frame),
  complete: (details: { videoEncoderPath: string; audioEncoderPath: string }) => ipcRenderer.invoke(videoRenderChannels.complete, details),
  fail: (message: string) => ipcRenderer.invoke(videoRenderChannels.fail, message),
})
