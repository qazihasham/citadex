// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Podcast } from '../../shared/citadex'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { PodcastView } from './PodcastView'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const podcast: Podcast = {
  id: 'podcast-1', notebookId: 'notebook-1', kind: 'podcast', title: 'Research overview', created: '2026-11-11T00:00:00.000Z',
  durationSeconds: 120, sourceIds: [], lineUp: { hosts: [] }, audioUrl: 'podcast://episode',
  lines: [{ slot: 1, voiceName: 'Maya', start: 42, end: 60, units: [{ id: 'unit-1', kind: 'connective', text: 'A finding.', citations: [] }] }],
  report: { units: [], cuts: [], passedAfterRepair: [] },
}

test('keeps the player outside the scrolling transcript area', () => {
  render(<PodcastView podcast={podcast} sources={[]} actions={null} onBack={() => {}} onOpenSource={() => {}} />)
  const transcript = screen.getByRole('list', { name: 'Transcript' })
  const scrollingArea = transcript.parentElement?.parentElement

  expect(scrollingArea?.className).toContain('overflow-y-auto')
  expect(within(scrollingArea as HTMLElement).queryByRole('region', { name: 'Podcast player: Research overview' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Podcast player: Research overview' })).toBeDefined()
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
