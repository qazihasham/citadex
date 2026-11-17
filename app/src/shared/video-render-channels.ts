/** Messages between the hidden render page and main. Only the render window's own webContents is answered. */
export const videoRenderChannels = {
  load: 'video-render:load',
  audio: 'video-render:audio',
  capture: 'video-render:capture',
  write: 'video-render:write',
  progress: 'video-render:progress',
  complete: 'video-render:complete',
  fail: 'video-render:fail',
} as const
