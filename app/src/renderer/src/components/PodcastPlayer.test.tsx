// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import { afterEach, expect, test, vi } from 'vitest'
import { PodcastPlayer } from './PodcastPlayer'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('shows a disabled loading play control until audio metadata is ready', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  expect(screen.getByRole('button', { name: 'Play Research overview' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('img', { name: 'Loading audio' })).toBeDefined()
})

test('reads metadata already available on mount and when the audio source changes', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
  const duration = vi.spyOn(HTMLMediaElement.prototype, 'duration', 'get').mockReturnValue(6.8)
  const { rerender } = render(<PodcastPlayer src="citadex-media://voices/ryan/preview.wav" title="Research overview" />)

  expect(screen.getByText('0:00 / 0:06')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Play Research overview' }).hasAttribute('disabled')).toBe(false)
  expect(screen.queryByRole('img', { name: 'Loading audio' })).toBeNull()

  duration.mockReturnValue(12.8)
  rerender(<PodcastPlayer src="citadex-media://voices/siren/preview.wav" title="Research overview" />)
  expect(screen.getByText('0:00 / 0:12')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Play Research overview' }).hasAttribute('disabled')).toBe(false)
})

test.each([false, true])('shows a failure caption and disables playback after an audio error (metadata loaded: %s)', (metadataLoaded) => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const audio = document.querySelector('audio')!
  if (metadataLoaded) {
    Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
    fireEvent.loadedMetadata(audio)
  }

  fireEvent.error(audio)

  expect(screen.getByText("Can't play this audio.")).toBeDefined()
  expect(screen.queryByRole('img', { name: 'Loading audio' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Play Research overview' }).hasAttribute('disabled')).toBe(true)
  const seek = screen.getByRole('slider', { name: 'Seek' })
  expect(seek.tabIndex).toBe(-1)
  fireEvent.keyDown(seek, { key: 'ArrowRight' })
  expect(audio.currentTime).toBe(0)
})

test('plays, pauses, changes playback speed, and seeks with the keyboard', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)
  const play = vi.spyOn(audio, 'play').mockResolvedValue(undefined)
  const pause = vi.spyOn(audio, 'pause').mockImplementation(() => {})

  fireEvent.click(screen.getByRole('button', { name: 'Play Research overview' }))
  expect(play).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Pause Research overview' }))
  expect(pause).toHaveBeenCalledOnce()

  fireEvent.click(screen.getByRole('button', { name: 'Playback speed 1×. Change speed' }))
  expect(audio.playbackRate).toBe(1.25)

  const seek = screen.getByRole('slider', { name: 'Seek' })
  fireEvent.keyDown(seek, { key: 'ArrowRight' })
  expect(seek.getAttribute('aria-valuenow')).toBe('5')
  expect(audio.currentTime).toBe(5)
})
