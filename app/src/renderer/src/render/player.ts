import { AudioBufferSource, CanvasSource, Mp4OutputFormat, Output, StreamTarget } from 'mediabunny'
import { prepareScene, renderSceneState } from '../scene/renderer'
import { installSceneStyles } from '../scene/styles'
import { createTimeline } from '../scene/timeline'
import type { VideoRenderDetails, VideoRenderPageData } from '../../../shared/video-render'
import { videoSize } from '../../../shared/video-render'
import { AUDIO_CHUNK_SECONDS, audioChunkRanges, audioFrameCount, chooseAudioEncoderConfig, chooseVideoEncoderConfig, frameTime } from './encode'
import { createFrameMemory } from './frame-key'
import { motionFromTokens } from './motion'

declare global {
  interface Window {
    /** The render preload's whole bridge to main. */
    videoRender: {
      load(): Promise<VideoRenderPageData>
      /** 16-bit interleaved stereo PCM of the mixed narration, `sampleCount` samples from `startSample`. */
      readAudio(startSample: number, sampleCount: number): Promise<Uint8Array>
      captureFrame(): Promise<Uint8Array>
      write(position: number, data: Uint8Array): Promise<void>
      progress(frame: number): Promise<void>
      complete(details: VideoRenderDetails): Promise<void>
      fail(message: string): Promise<void>
    }
  }
}

const SAMPLE_RATE = 48_000
const FPS = 30

async function render(): Promise<void> {
  const { aspect, scenes, timings, frames, theme } = await window.videoRender.load()
  const size = videoSize(aspect)
  document.body.style.margin = '0'
  document.body.style.overflow = 'hidden'
  installSceneStyles(document)

  // The theme's own durations (and the default where it sets none) drive the timeline.
  const probe = document.createElement('div')
  probe.dataset.artifactTheme = theme.id ?? 'custom'
  for (const [name, value] of Object.entries(theme.tokens)) probe.style.setProperty(`--${name}`, value)
  document.body.append(probe)
  const styles = getComputedStyle(probe)
  const motion = motionFromTokens(name => styles.getPropertyValue(name))
  probe.remove()
  const timeline = createTimeline(scenes, timings, aspect, 'push', motion)

  const host = document.createElement('main')
  document.body.append(host)
  const settle = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  async function draw(state: ReturnType<typeof timeline.stateAt>): Promise<void> {
    renderSceneState(host, state, theme)
    // A picture drawn for this frame must be decoded before the page is captured.
    await Promise.all(Array.from(host.querySelectorAll('img'), image => image.decode().catch(() => undefined)))
    await settle()
  }

  // Load every slide's fonts and pictures once, before the first frame, so no captured frame shows a fallback font or a missing picture.
  for (const slide of scenes.slides) {
    const enter = timings.find(timing => timing.index === slide.enterAt)
    if (!enter) throw new Error(`No timing found for the slide "${slide.title}"`)
    renderSceneState(host, timeline.stateAt(enter.startSeconds), theme)
    for (const section of Array.from(host.querySelectorAll<HTMLElement>('.scene'))) await prepareScene(section)
  }
  await document.fonts.ready

  const videoChoice = await chooseVideoEncoderConfig(config => VideoEncoder.isConfigSupported(config), size.width, size.height)
  const audioChoice = await chooseAudioEncoderConfig(config => AudioEncoder.isConfigSupported(config))
  let audioEncoderPath: string = audioChoice.path
  if (audioChoice.path === 'fallback') {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
    audioEncoderPath = 'aac-encoder (libavcodec LGPL)'
  }

  // Main writes the MP4 as it is produced, so a long video never sits whole in memory.
  const target = new StreamTarget(new WritableStream({
    write: chunk => window.videoRender.write(chunk.position, chunk.data),
  }), { chunked: true })
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const video = new CanvasSource(canvas, {
    codec: 'avc', fullCodecString: videoChoice.config.codec, bitrate: videoChoice.config.bitrate,
    hardwareAcceleration: videoChoice.config.hardwareAcceleration, transform: { frameRate: FPS },
  })
  const audioSource = new AudioBufferSource({ codec: 'aac', bitrate: audioChoice.config.bitrate, transform: { sampleRate: SAMPLE_RATE, numberOfChannels: 2 } })
  output.addVideoTrack(video)
  output.addAudioTrack(audioSource)
  await output.start()

  // The narration is already the full length of the video. It goes in a few seconds at a time, read from main as raw PCM,
  // so even a 60-minute track is never held whole in the page; the small audio goes in first so the muxer never holds back video.
  const totalSamples = audioFrameCount(frames / FPS, SAMPLE_RATE, FPS)
  for (const { start, count } of audioChunkRanges(totalSamples, AUDIO_CHUNK_SECONDS * SAMPLE_RATE)) {
    const pcm = await window.videoRender.readAudio(start, count)
    if (pcm.byteLength !== count * 4) throw new Error(`The narration gave ${pcm.byteLength} bytes for ${count} samples`)
    const aligned = pcm.byteOffset % 2 === 0 ? pcm : pcm.slice()
    const samples = new Int16Array(aligned.buffer, aligned.byteOffset, count * 2)
    const chunk = new AudioBuffer({ length: count, numberOfChannels: 2, sampleRate: SAMPLE_RATE })
    const left = new Float32Array(count)
    const right = new Float32Array(count)
    for (let index = 0; index < count; index++) { left[index] = samples[index * 2] / 32768; right[index] = samples[index * 2 + 1] / 32768 }
    chunk.copyToChannel(left, 0)
    chunk.copyToChannel(right, 1)
    await audioSource.add(chunk)
  }

  const drawing = canvas.getContext('2d')
  if (!drawing) throw new Error('Could not create the video canvas context')
  // A slide at rest draws the same frame for seconds on end: the canvas already holds it, so it is only handed to the encoder again.
  const memory = createFrameMemory()
  for (let frame = 0; frame < frames; frame++) {
    const time = frameTime(frame, FPS)
    const state = timeline.stateAt(time)
    if (memory.changed(state)) {
      await draw(state)
      const png = await window.videoRender.captureFrame()
      const bitmap = await createImageBitmap(new Blob([png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer], { type: 'image/png' }))
      if (bitmap.width !== size.width || bitmap.height !== size.height) {
        const captured = `${bitmap.width}x${bitmap.height}`
        bitmap.close()
        throw new Error(`Capture ${captured} does not match output ${size.width}x${size.height}`)
      }
      drawing.drawImage(bitmap, 0, 0)
      bitmap.close()
    }
    await video.add(time, 1 / FPS)
    await window.videoRender.progress(frame + 1)
  }
  await output.finalize()
  await window.videoRender.complete({ videoEncoderPath: videoChoice.path, audioEncoderPath })
}

render().catch(error => window.videoRender.fail(error instanceof Error ? error.stack ?? error.message : String(error)))
