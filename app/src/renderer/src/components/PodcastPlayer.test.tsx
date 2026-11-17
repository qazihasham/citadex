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

test('shows skip, volume, and transcript controls with the full speed list', async () => {
  const user = userEvent.setup()
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)

  expect(screen.getByRole('button', { name: 'Back to start' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Back 10 seconds' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Forward 10 seconds' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Mute' })).toBeDefined()
  expect(screen.getByRole('slider', { name: 'Volume' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Transcript' }).getAttribute('aria-pressed')).toBe('true')

  await user.click(screen.getByRole('button', { name: /Playback speed/ }))
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(10)
  expect(screen.getByRole('menuitemradio', { name: '0.25×' })).toBeDefined()
  expect(screen.getByRole('menuitemradio', { name: '2.5×' })).toBeDefined()
})

test('puts the compact controls in the More menu and nests the speed choices', async () => {
  const user = userEvent.setup()
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  await user.click(screen.getByRole('button', { name: 'More options' }))
  expect(screen.getByRole('menuitem', { name: 'Back to start' })).toBeDefined()
  await user.hover(screen.getByRole('menuitem', { name: 'Speed · 1×' }))
  expect(await screen.findByRole('menu', { name: 'Speed · 1×' })).toBeDefined()
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(10)
})

test('shortcut tooltips render Kbd and shortcut controls expose aria-keyshortcuts', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const back = screen.getByRole('button', { name: 'Back 10 seconds' })
  expect(back.getAttribute('aria-keyshortcuts')).toBe('ArrowLeft J')
  fireEvent.focus(back)
  const hint = screen.getByText(String.fromCharCode(0x2190) + ' / J')
  expect(hint.tagName).toBe('KBD')
  expect(screen.getByRole('slider', { name: 'Seek' }).getAttribute('aria-keyshortcuts')).toContain('ArrowLeft')
  expect(screen.getByRole('slider', { name: 'Volume' }).getAttribute('aria-keyshortcuts')).toBe('ArrowUp ArrowDown')
})

test('applies view shortcuts and leaves text fields and modified keys alone', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const player = screen.getByRole('region', { name: 'Podcast player: Research overview' })
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)

  fireEvent.keyDown(player, { key: 'l' })
  expect(audio.currentTime).toBe(10)
  fireEvent.keyDown(player, { key: '5' })
  expect(audio.currentTime).toBe(60)
  fireEvent.keyDown(player, { key: 'ArrowUp' })
  expect(screen.getByRole('slider', { name: 'Volume' }).getAttribute('aria-valuenow')).toBe('1')
  fireEvent.keyDown(player, { key: 'm' })
  expect(audio.muted).toBe(true)
  fireEvent.keyDown(player, { key: 't' })
  expect(screen.getByRole('button', { name: 'Transcript' }).getAttribute('aria-pressed')).toBe('false')

  const input = document.createElement('input')
  player.append(input)
  fireEvent.keyDown(input, { key: 'l' })
  expect(audio.currentTime).toBe(60)
  fireEvent.keyDown(player, { key: 'l', ctrlKey: true })
  expect(audio.currentTime).toBe(60)
})

test('restores and saves speed, volume, and transcript preferences through Settings', async () => {
  const settings = {
    get: vi.fn(async (key: string) => ({ 'player.speed': '1.5', 'player.volume': '0.65', 'player.transcriptShown': 'false' }[key] ?? null)),
    set: vi.fn(async () => {}),
  }
  Object.defineProperty(window, 'citadex', { configurable: true, value: { settings } })
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)

  await waitFor(() => expect(screen.getByRole('button', { name: 'Playback speed 1.5×. Change speed' })).toBeDefined())
  await waitFor(() => expect(audio.playbackRate).toBe(1.5))
  expect(screen.getByRole('slider', { name: 'Volume' }).getAttribute('aria-valuetext')).toBe('65%')
  expect(screen.getByRole('button', { name: 'Transcript' }).getAttribute('aria-pressed')).toBe('false')
  expect(settings.get).toHaveBeenCalledWith('player.speed')
  expect(settings.get).toHaveBeenCalledWith('player.volume')
  expect(settings.get).toHaveBeenCalledWith('player.transcriptShown')

  fireEvent.keyDown(screen.getByRole('region', { name: 'Podcast player: Research overview' }), { key: 'l' })
  await waitFor(() => expect(settings.set).toHaveBeenCalledWith('player.speed', '1.5'))
  expect(settings.set).toHaveBeenCalledWith('player.volume', '0.65')
  Object.defineProperty(window, 'citadex', { configurable: true, value: undefined })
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
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(10)
  expect(screen.getByRole('menuitemradio', { name: '1×' }).getAttribute('aria-checked')).toBe('true')
  await user.click(screen.getByRole('menuitemradio', { name: '1.75×' }))
  expect(audio.playbackRate).toBe(1.75)
  expect(screen.queryByRole('menu')).toBeNull()

  const seek = screen.getByRole('slider', { name: 'Seek' })
  fireEvent.keyDown(seek, { key: 'ArrowRight' })
  expect(seek.getAttribute('aria-valuenow')).toBe('10')
  expect(audio.currentTime).toBe(10)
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

test('the transcript toggle keeps one label and shows its state with aria-pressed', async () => {
  const user = userEvent.setup()
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  const toggle = screen.getByRole('button', { name: 'Transcript' })
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  await user.click(toggle)
  expect(screen.getByRole('button', { name: 'Transcript' }).getAttribute('aria-pressed')).toBe('false')
  expect(screen.queryByRole('button', { name: /^(Hide|Show) transcript$/ })).toBeNull()
})

test('the narrow menu is named More options and keeps its Hide transcript row', async () => {
  const user = userEvent.setup()
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  await user.click(screen.getByRole('button', { name: 'More options' }))
  expect(screen.getByRole('menu', { name: 'More options' })).toBeDefined()
  expect(screen.queryByRole('menu', { name: 'More player controls' })).toBeNull()
  expect(screen.getByRole('menuitemcheckbox', { name: 'Hide transcript' })).toBeDefined()
})

test('a media error shows a danger Alert instead of muted text', () => {
  render(<PodcastPlayer src="podcast://episode" title="Research overview" />)
  fireEvent.error(document.querySelector('audio')!)
  const alert = screen.getByRole('alert')
  expect(alert.className).toContain('border-danger')
  expect(alert.textContent).toContain("Can't play this audio.")
})

test('the video picture sizes itself with the video-max-w and video-max-h tokens, not inline calc', () => {
  render(<PodcastPlayer video src="citadex-media://x.mp4" title="Clip" />)
  const picture = document.querySelector('.video-player-picture') as HTMLElement
  expect(picture.className).toContain('max-w-video')
  expect(picture.className).toContain('max-h-video')
  expect(picture.getAttribute('style') ?? '').not.toContain('calc(')
})
