// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { VideoPlayer } from './VideoPlayer'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('plays the video and seeks with the keyboard', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  render(<VideoPlayer src="citadex-media://video" title="Research overview" chapters={[]} format="landscape" />)

  const video = document.querySelector('video')!
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(video)
  fireEvent.click(screen.getByRole('button', { name: 'Play Research overview' }))
  expect(screen.getByRole('button', { name: 'Pause Research overview' })).toBeDefined()

  const seek = screen.getByRole('slider', { name: 'Seek' })
  fireEvent.keyDown(seek, { key: 'ArrowRight' })
  expect(video.currentTime).toBe(10)

  fireEvent.click(screen.getByRole('button', { name: 'Pause Research overview' }))
  expect(pause).toHaveBeenCalledOnce()
})

test('accepts transcript seeks and reports the new time', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const onTime = vi.fn()
  render(<VideoPlayer src="citadex-media://video" title="Research overview" chapters={[]} format="landscape" seekTo={{ time: 42, play: true }} onTime={onTime} />)
  const video = document.querySelector('video')!
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(video)

  expect(video.currentTime).toBe(42)
  expect(onTime).toHaveBeenCalledWith(42)
})

test('tracks chapter playback and changes speed from the shared menu', async () => {
  const user = userEvent.setup()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const onChapter = vi.fn()
  render(<VideoPlayer src="citadex-media://video" title="Research overview" chapters={[{ time: 0, title: 'Introduction' }, { time: 30, title: 'Methods' }]} format="portrait" onChapter={onChapter} />)
  const video = document.querySelector('video')!
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(video)
  fireEvent.click(screen.getByRole('button', { name: 'Play Research overview' }))

  video.currentTime = 31
  fireEvent.timeUpdate(video)
  expect(onChapter).toHaveBeenCalledWith(1)
  expect(screen.getByRole('heading', { name: 'Methods' })).toBeDefined()

  await user.click(screen.getByRole('button', { name: /Playback speed/ }))
  await user.click(await screen.findByRole('menuitemradio', { name: /^2×$/ }))
  expect(video.playbackRate).toBe(2)
})

test('toggles full screen through its labelled control and F key', () => {
  const requestFullscreen = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: requestFullscreen })
  const exitFullscreen = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen })
  render(<VideoPlayer src="citadex-media://video" title="Research overview" chapters={[]} format="landscape" />)
  const player = screen.getByRole('region', { name: 'Video player: Research overview' })

  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
  expect(requestFullscreen).toHaveBeenCalledOnce()
  fireEvent.keyDown(player, { key: 'f' })
  expect(requestFullscreen).toHaveBeenCalledTimes(2)

  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: player })
  fireEvent(document, new Event('fullscreenchange'))
  fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }))
  expect(exitFullscreen).toHaveBeenCalledOnce()
})
