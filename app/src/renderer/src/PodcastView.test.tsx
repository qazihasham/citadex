// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Podcast } from '../../shared/citadex'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { PodcastView } from './PodcastView'
import { VideoPlayer } from './components/VideoPlayer'

afterEach(() => {
  vi.useRealTimers()
  cleanup()
  vi.restoreAllMocks()
})

const podcast: Podcast = {
  id: 'podcast-1', notebookId: 'notebook-1', kind: 'podcast', title: 'Research overview', created: '2026-11-11T00:00:00.000Z',
  durationSeconds: 120, sourceIds: [], lineUp: { hosts: [] }, audioUrl: 'podcast://episode',
  lines: [{ slot: 1, voiceName: 'Maya', start: 42, end: 60, units: [{ id: 'unit-1', kind: 'connective', text: 'A finding.', citations: [] }] }],
  report: { units: [], cuts: [], passedAfterRepair: [] },
}

function preparePodcastView(actions: ReactNode = null) {
  render(<PodcastView podcast={podcast} sources={[]} actions={actions} onBack={() => {}} onOpenSource={() => {}} />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)
  audio.currentTime = 50
  fireEvent.timeUpdate(audio)
  return { audio, viewSurface: screen.getByRole('list', { name: 'Transcript' }) }
}

test('keeps the player outside the scrolling transcript area', () => {
  render(<PodcastView podcast={podcast} sources={[]} actions={null} onBack={() => {}} onOpenSource={() => {}} />)
  const transcript = screen.getByRole('list', { name: 'Transcript' })
  const scrollingArea = transcript.parentElement?.parentElement

  expect(scrollingArea?.className).toContain('overflow-y-auto')
  expect(within(scrollingArea as HTMLElement).queryByRole('region', { name: 'Podcast player: Research overview' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Podcast player: Research overview' })).toBeDefined()
})

test('the player toggle hides and restores the podcast transcript', () => {
  render(<PodcastView podcast={podcast} sources={[]} actions={null} onBack={() => {}} onOpenSource={() => {}} />)
  expect(screen.getByRole('list', { name: 'Transcript' })).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Hide transcript' }))
  expect(screen.queryByRole('list', { name: 'Transcript' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Show transcript' }))
  expect(screen.getByRole('list', { name: 'Transcript' })).toBeDefined()
})

test('all playback and seeking shortcuts work from the transcript view', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const { audio, viewSurface } = preparePodcastView()

  fireEvent.keyDown(viewSurface, { key: ' ' })
  fireEvent.keyDown(viewSurface, { key: 'k' })
  expect(play).toHaveBeenCalledOnce()
  expect(pause).toHaveBeenCalledOnce()

  fireEvent.keyDown(viewSurface, { key: 'ArrowLeft' })
  expect(audio.currentTime).toBe(40)
  fireEvent.keyDown(viewSurface, { key: 'ArrowRight' })
  expect(audio.currentTime).toBe(50)
  fireEvent.keyDown(viewSurface, { key: 'j' })
  expect(audio.currentTime).toBe(40)
  fireEvent.keyDown(viewSurface, { key: 'l' })
  expect(audio.currentTime).toBe(50)
  fireEvent.keyDown(viewSurface, { key: 'Home' })
  expect(audio.currentTime).toBe(0)
  fireEvent.keyDown(viewSurface, { key: 'End' })
  expect(audio.currentTime).toBe(120)
  fireEvent.keyDown(viewSurface, { key: '0' })
  expect(audio.currentTime).toBe(0)
  for (const digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
    fireEvent.keyDown(viewSurface, { key: digit })
    expect(audio.currentTime).toBe(Number(digit) * 12)
  }
})

test('volume shortcuts clamp at 0 and 100 percent and unmute on adjustment', () => {
  const { audio, viewSurface } = preparePodcastView()
  const volume = screen.getByRole('slider', { name: 'Volume' })

  fireEvent.keyDown(viewSurface, { key: 'ArrowUp' })
  expect(volume.getAttribute('aria-valuenow')).toBe('1')
  expect(screen.queryByText('Volume 100%')).toBeNull()
  fireEvent.keyDown(viewSurface, { key: 'ArrowDown' })
  expect(volume.getAttribute('aria-valuenow')).toBe('0.95')
  expect(screen.getByText('Volume 95%')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
  expect(audio.muted).toBe(true)
  fireEvent.keyDown(viewSurface, { key: 'ArrowUp' })
  expect(volume.getAttribute('aria-valuenow')).toBe('1')
  expect(audio.muted).toBe(false)
  for (let step = 0; step < 20; step += 1) fireEvent.keyDown(viewSurface, { key: 'ArrowDown' })
  expect(volume.getAttribute('aria-valuenow')).toBe('0')
  fireEvent.keyDown(viewSurface, { key: 'ArrowDown' })
  expect(volume.getAttribute('aria-valuenow')).toBe('0')
})

test('speed shortcuts cycle through every boundary and transcript shortcut toggles the view', () => {
  const { viewSurface } = preparePodcastView()
  const speed = () => screen.getByRole('button', { name: /Playback speed/ })

  fireEvent.keyDown(viewSurface, { key: '.', shiftKey: true })
  expect(speed().textContent).toBe('1.25×')
  fireEvent.keyDown(viewSurface, { key: ',', shiftKey: true })
  expect(speed().textContent).toBe('1×')
  for (let step = 0; step < 9; step += 1) fireEvent.keyDown(viewSurface, { key: '.', shiftKey: true })
  expect(speed().textContent).toBe('3×')
  fireEvent.keyDown(viewSurface, { key: '.', shiftKey: true })
  expect(speed().textContent).toBe('3×')
  for (let step = 0; step < 10; step += 1) fireEvent.keyDown(viewSurface, { key: ',', shiftKey: true })
  expect(speed().textContent).toBe('0.25×')
  fireEvent.keyDown(viewSurface, { key: ',', shiftKey: true })
  expect(speed().textContent).toBe('0.25×')

  fireEvent.keyDown(viewSurface, { key: 't' })
  expect(screen.queryByRole('list', { name: 'Transcript' })).toBeNull()
  fireEvent.keyDown(screen.getByRole('region', { name: 'Podcast player: Research overview' }), { key: 't' })
  expect(screen.getByRole('list', { name: 'Transcript' })).toBeDefined()
})

test('keyboard readouts use the idle token and disappear after its duration', () => {
  vi.useFakeTimers()
  const { viewSurface } = preparePodcastView()
  const player = screen.getByRole('region', { name: 'Podcast player: Research overview' })
  player.style.setProperty('--dur-controls-idle', '2000ms')

  fireEvent.keyDown(viewSurface, { key: 'ArrowDown' })
  const volumeReadout = screen.getByText('Volume 95%')
  expect(volumeReadout.getAttribute('aria-live')).toBe('polite')
  act(() => vi.advanceTimersByTime(2000))
  expect(screen.queryByText('Volume 95%')).toBeNull()
  fireEvent.keyDown(viewSurface, { key: '.', shiftKey: true })
  const speedReadout = screen.getByText('1.25×', { selector: '[aria-live="polite"]' })
  expect(speedReadout.getAttribute('aria-live')).toBe('polite')
  act(() => vi.advanceTimersByTime(2000))
  expect(screen.queryByText('1.25×', { selector: '[aria-live="polite"]' })).toBeNull()
  vi.useRealTimers()
})

test('ignores editable fields, open Menus and Dialogs, and modifier keys', async () => {
  const user = userEvent.setup()
  const { audio, viewSurface } = preparePodcastView(<div role="dialog" aria-label="Example dialog" />)
  const player = screen.getByRole('region', { name: 'Podcast player: Research overview' })
  const originalTime = audio.currentTime
  for (const field of [document.createElement('input'), document.createElement('textarea'), document.createElement('div')]) {
    if (field instanceof HTMLDivElement) field.setAttribute('contenteditable', 'true')
    player.append(field)
    fireEvent.keyDown(field, { key: 'l' })
  }
  expect(audio.currentTime).toBe(originalTime)
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey'] as const) fireEvent.keyDown(viewSurface, { key: 'l', [modifier]: true })
  expect(audio.currentTime).toBe(originalTime)

  await user.click(screen.getByRole('button', { name: /Playback speed/ }))
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'l' })
  expect(audio.currentTime).toBe(originalTime)
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Example dialog' }), { key: 'l' })
  expect(audio.currentTime).toBe(originalTime)
})

test('focused controls keep Space and Slider arrows for their own behavior', async () => {
  const user = userEvent.setup()
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const { audio } = preparePodcastView()
  const playButton = screen.getByRole('button', { name: 'Play Research overview' })
  playButton.focus()
  await user.keyboard(' ')
  expect(play).toHaveBeenCalledOnce()
  expect(audio.currentTime).toBe(50)

  const seek = screen.getByRole('slider', { name: 'Seek' })
  fireEvent.keyDown(seek, { key: 'ArrowRight' })
  expect(audio.currentTime).toBe(60)
  const volume = screen.getByRole('slider', { name: 'Volume' })
  fireEvent.keyDown(volume, { key: 'ArrowDown' })
  expect(volume.getAttribute('aria-valuenow')).toBe('0.95')
})

test('mute always starts off on a newly opened player', () => {
  const first = preparePodcastView()
  fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
  expect(first.audio.muted).toBe(true)
  cleanup()
  render(<PodcastView podcast={podcast} sources={[]} actions={null} onBack={() => {}} onOpenSource={() => {}} />)
  expect(document.querySelector('audio')?.muted).toBe(false)
})

test('video shortcuts work from the transcript area for full screen and chapters', () => {
  const requestFullscreen = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: requestFullscreen })
  const exitFullscreen = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen })
  render(<div data-player-shortcut-scope><VideoPlayer src="citadex-media://video" title="Research video" chapters={[{ time: 0, title: 'Introduction' }, { time: 30, title: 'Methods' }, { time: 60, title: 'Results' }]} format="landscape" /><p data-testid="video-transcript">Video transcript</p></div>)
  const video = document.querySelector('video')!
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(video)
  const transcript = screen.getByTestId('video-transcript')
  const player = screen.getByRole('region', { name: 'Video player: Research video' })

  fireEvent.keyDown(transcript, { key: 'f' })
  expect(requestFullscreen).toHaveBeenCalledOnce()
  fireEvent.keyDown(transcript, { key: 'n', shiftKey: true })
  expect(video.currentTime).toBe(30)
  fireEvent.keyDown(transcript, { key: 'n', shiftKey: true })
  expect(video.currentTime).toBe(60)
  fireEvent.keyDown(transcript, { key: 'p', shiftKey: true })
  expect(video.currentTime).toBe(30)
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: player })
  fireEvent.keyDown(transcript, { key: 'Escape' })
  expect(exitFullscreen).toHaveBeenCalledOnce()
})

test('plays from a transcript line while paused and still pauses', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  render(<PodcastView podcast={podcast} sources={[]} actions={null} onBack={() => {}} onOpenSource={() => {}} />)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { configurable: true, value: 120 })
  fireEvent.loadedMetadata(audio)

  const playFromLine = screen.getByRole('button', { name: 'Play from 0:42, Maya' })
  fireEvent.click(playFromLine)
  expect(audio.currentTime).toBe(42)
  expect(play).toHaveBeenCalledOnce()
  await screen.findByRole('button', { name: 'Pause Research overview' })

  fireEvent.click(playFromLine)
  expect(audio.currentTime).toBe(42)
  expect(play).toHaveBeenCalledTimes(2)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Pause Research overview' })).toBeDefined())

  fireEvent.click(screen.getByRole('button', { name: 'Pause Research overview' }))
  expect(pause).toHaveBeenCalledOnce()
})
