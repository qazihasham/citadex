// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

test('plays, pauses, changes playback speed, and seeks with the keyboard', async () => {
  const user = userEvent.setup()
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

  await user.click(screen.getByRole('button', { name: 'Playback speed 1×. Change speed' }))
  const speedMenu = screen.getByRole('menu')
  expect(speedMenu).toBeDefined()
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(8)
  expect(screen.getByRole('menuitemradio', { name: '1×' }).getAttribute('aria-checked')).toBe('true')
  await user.click(screen.getByRole('menuitemradio', { name: '1.75×' }))
  expect(audio.playbackRate).toBe(1.75)
  expect(screen.queryByRole('menu')).toBeNull()

  const seek = screen.getByRole('slider', { name: 'Seek' })
  fireEvent.keyDown(seek, { key: 'ArrowRight' })
  expect(seek.getAttribute('aria-valuenow')).toBe('5')
  expect(audio.currentTime).toBe(5)
})

test('updates the play button when audio pauses outside the button', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)
  vi.spyOn(audio, 'play').mockResolvedValue(undefined)

  fireEvent.click(screen.getByRole('button', { name: 'Play Research overview' }))
  expect(screen.getByRole('button', { name: 'Pause Research overview' })).toBeDefined()

  fireEvent(audio, new Event('pause'))
  expect(screen.getByRole('button', { name: 'Play Research overview' })).toBeDefined()
})

test('seeks and starts playback for each external play request, including the same time twice', async () => {
  const { rerender } = render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const seekTo = { time: 42, play: true }

  rerender(<PodcastPlayer src="podcast://episode" title="Research overview" seekTo={seekTo} />)
  expect(audio.currentTime).toBe(42)
  expect(play).toHaveBeenCalledOnce()
  await screen.findByRole('button', { name: 'Pause Research overview' })

  rerender(<PodcastPlayer src="podcast://episode" title="Research overview" seekTo={{ time: 42, play: true }} />)
  expect(audio.currentTime).toBe(42)
  expect(play).toHaveBeenCalledTimes(2)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Pause Research overview' })).toBeDefined())
})

test('seek hover shows the time under the pointer and hides on leave', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 400 })
  fireEvent.loadedMetadata(audio)
  const seek = screen.getByRole('slider', { name: 'Seek' })
  const seekTrack = seek.closest('.podcast-seek') as HTMLDivElement
  vi.spyOn(seekTrack, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, right: 400, top: 0, bottom: 44, width: 400, height: 44, toJSON: () => ({}) })

  fireEvent(seekTrack, new MouseEvent('pointermove', { bubbles: true, clientX: 100 }))
  expect(screen.getByText('1:40', { selector: '[aria-hidden="true"]' })).toBeDefined()
  fireEvent(seekTrack, new MouseEvent('pointermove', { bubbles: true, clientX: 399 }))
  const endTime = screen.getByText('6:39', { selector: '[aria-hidden="true"]' })
  expect(endTime.classList.contains('whitespace-nowrap')).toBe(true)
  expect(endTime.className).not.toMatch(/\b(?:wrap-anywhere|max-w-\S+)/)
  fireEvent.pointerLeave(seekTrack)
  expect(screen.queryByText('6:39', { selector: '[aria-hidden="true"]' })).toBeNull()
})
