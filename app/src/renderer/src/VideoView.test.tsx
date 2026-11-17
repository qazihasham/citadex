// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { Source } from '../../shared/citadex'
import type { VideoArtifact, VideoScript, VideoSentence } from '../../shared/video'
import { ToastProvider } from './components'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { VideoView } from './VideoView'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const base = { notes: '', citations: [{ marker: '1', sourceId: 'source-1', label: 'Methods' }] }
const evidence = { sourceId: 'source-1', passage: { page: 4, text: 'The orchard clock ran for seven days.' }, quote: 'The orchard clock ran for seven days.' }
const sentence = (id: string, kind: VideoSentence['kind'], text: string, citations: VideoSentence['citations'] = []): VideoSentence =>
  ({ id, kind, text, citations, cues: [], revealSpanIds: [] })

// Slide 0 Title (welcome), 1 Bullets (two sentences), 2 Sources (silent).
// On the video clock: slide 0 enters at 0 s and "welcome" starts at 0.5 s; slide 1 enters at 2.5 s and "s1" starts 1 s later at 3.5 s;
// "s2" follows "s1" at 6.5 s; the Sources slide enters when "s2" ends, at 8.5 s.
function script(): VideoScript {
  return { deck: { id: 'deck', title: 'Clockwork orchard', theme: { id: 'paper', tokens: {} }, style: {}, slides: [
    { ...base, layout: 'Title', title: 'Clockwork orchard', bullets: [], subtitle: 'Methods' },
    { ...base, layout: 'Bullets', title: 'Findings', bullets: [{ id: 'b1', text: 'Seven days', citationMarkers: ['1'], subBullets: [] }] },
    { ...base, layout: 'Sources', title: 'Sources', bullets: [{ id: 'src1', text: 'Methods', citationMarkers: [], subBullets: [] }] },
  ] },
  settings: { sourceIds: ['source-1'], showCitations: true } as VideoScript['settings'],
  narration: [
    { slideIndex: 0, sentences: [sentence('welcome', 'connective', 'Welcome to the orchard.')] },
    { slideIndex: 1, sentences: [sentence('s1', 'factual', 'The clock ran for seven days.', [evidence]), sentence('s2', 'connective', 'That is the finding.')] },
  ],
  chapters: [
    { slideIndex: 0, title: 'Introduction', sentenceIds: ['welcome'] },
    { slideIndex: 1, title: 'Findings', sentenceIds: ['s1', 's2'] },
    { slideIndex: 2, title: 'Sources', sentenceIds: [] },
  ],
  wordCount: 12, estimatedMinutes: 0.2, report: { units: [], cuts: [], passedAfterRepair: [] } }
}

function video(overrides: Partial<VideoArtifact> = {}): VideoArtifact {
  return { id: 'video-1', notebookId: 'notebook-1', kind: 'video', title: 'Clockwork orchard', created: '2026-11-11T12:00:00.000Z', durationSeconds: 12.5, sourceIds: ['source-1'],
    script: script(),
    // Narration lines back to back from 0 s, not on the video clock.
    timings: [
      { slideIndex: 0, sentenceId: 'welcome', file: 'welcome.wav', startSeconds: 0, endSeconds: 2 },
      { slideIndex: 1, sentenceId: 's1', file: 's1.wav', startSeconds: 2, endSeconds: 5 },
      { slideIndex: 1, sentenceId: 's2', file: 's2.wav', startSeconds: 5, endSeconds: 7 },
    ],
    report: script().report, formats: { landscape: 'D:/Artifacts/video-1/video-landscape.mp4' }, ...overrides }
}

const sources = [{ id: 'source-1', title: 'Methods' } as Source]

function renderView(artifact = video(), handlers: { onBack?: () => void; onOpenSource?: (id: string, page: number, quote: string) => void } = {}) {
  render(<ToastProvider><VideoView video={artifact} sources={sources} onBack={handlers.onBack ?? (() => {})} onOpenSource={handlers.onOpenSource ?? (() => {})} /></ToastProvider>)
  const player = document.querySelector('video')!
  Object.defineProperty(player, 'duration', { configurable: true, value: 12.5 })
  fireEvent.loadedMetadata(player)
  return player
}

test('plays the saved landscape MP4 through the media protocol, with the title and a Back button', async () => {
  const onBack = vi.fn()
  const player = renderView(video({ formats: { landscape: 'D:/a/l.mp4', portrait: 'D:/a/p.mp4' } }), { onBack })
  expect(player.getAttribute('src')).toBe('citadex-media://artifacts/video-1/video-landscape.mp4')
  expect(screen.getByRole('region', { name: 'Video player: Clockwork orchard' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'Clockwork orchard', level: 2 })).toBeDefined()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Back to the Chat' }))
  expect(onBack).toHaveBeenCalledOnce()
})

test('a video saved only in portrait plays that file', () => {
  const player = renderView(video({ formats: { portrait: 'D:/a/p.mp4' } }))
  expect(player.getAttribute('src')).toBe('citadex-media://artifacts/video-1/video-portrait.mp4')
})

test('one chapter per slide, at the slide\'s enter time on the video clock', () => {
  const player = renderView()
  const chapterHeading = () => within(screen.getByRole('region', { name: 'Video player: Clockwork orchard' })).getByRole('heading').textContent
  expect(chapterHeading()).toBe('Introduction')
  fireEvent.keyDown(screen.getByRole('list', { name: 'Transcript' }), { key: 'N', shiftKey: true })
  expect(player.currentTime).toBe(2.5)
  fireEvent.timeUpdate(player)
  expect(chapterHeading()).toBe('Findings')
  fireEvent.keyDown(screen.getByRole('list', { name: 'Transcript' }), { key: 'N', shiftKey: true })
  expect(player.currentTime).toBe(8.5)
  fireEvent.timeUpdate(player)
  expect(chapterHeading()).toBe('Sources')
})

test('the transcript has a line per sentence at its start on the video clock, and a heading per chapter that has narration', () => {
  renderView()
  const transcript = screen.getByRole('list', { name: 'Transcript' })
  const lines = within(transcript).getAllByRole('button', { name: /^Play from/ })
  expect(lines.map(line => line.getAttribute('aria-label'))).toEqual(['Play from 0:00, Presenter', 'Play from 0:03, Presenter', 'Play from 0:06, Presenter'])
  expect(within(transcript).getByText('Welcome to the orchard.')).toBeDefined()
  expect(within(transcript).getByText('The clock ran for seven days.')).toBeDefined()
  expect(within(transcript).getByText('That is the finding.')).toBeDefined()
  expect(within(transcript).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual(['Introduction', 'Findings'])
})

test('clicking a line seeks the video to that sentence on the video clock and plays', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const player = renderView()
  fireEvent.click(screen.getByRole('button', { name: 'Play from 0:06, Presenter' }))
  expect(player.currentTime).toBe(6.5)
  expect(play).toHaveBeenCalled()
})

test('the transcript follows playback: the sentence being spoken is current and scrolls into view, unless the owner scrolled recently', () => {
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  const player = renderView()
  const current = () => within(screen.getByRole('list', { name: 'Transcript' })).queryAllByRole('listitem').filter(item => item.getAttribute('aria-current') === 'true').map(item => item.textContent)
  expect(current()).toEqual([])
  player.currentTime = 4
  fireEvent.timeUpdate(player)
  expect(current()).toHaveLength(1)
  expect(current()[0]).toContain('The clock ran for seven days.')
  expect(scrollIntoView).toHaveBeenCalledOnce()
  player.currentTime = 7
  fireEvent.timeUpdate(player)
  expect(current()[0]).toContain('That is the finding.')
  expect(scrollIntoView).toHaveBeenCalledTimes(2)
  // Between sentences (the slide pause) nothing is current.
  player.currentTime = 2.7
  fireEvent.timeUpdate(player)
  expect(current()).toEqual([])
  // A manual scroll pauses following.
  fireEvent.wheel(screen.getByRole('list', { name: 'Transcript' }).parentElement!.parentElement!)
  player.currentTime = 1
  fireEvent.timeUpdate(player)
  expect(current()[0]).toContain('Welcome to the orchard.')
  expect(scrollIntoView).toHaveBeenCalledTimes(2)
})

test('a citation chip opens the Source passage', async () => {
  const onOpenSource = vi.fn()
  renderView(video(), { onOpenSource })
  await userEvent.setup().click(within(screen.getByRole('list', { name: 'Transcript' })).getByRole('button', { name: /Methods/ }))
  expect(onOpenSource).toHaveBeenCalledWith('source-1', 4, 'The orchard clock ran for seven days.')
})

test('shows the Verification report, closed, with counts', () => {
  const report = { units: [
    { original: sentence('s1', 'factual', 'The clock ran for seven days.', [evidence]), attempts: [], repairs: [], outcome: 'shipped' },
    { original: sentence('welcome', 'connective', 'Welcome to the orchard.'), attempts: [], repairs: [], outcome: 'shipped' },
  ], cuts: [], passedAfterRepair: [] } as unknown as VideoArtifact['report']
  renderView(video({ report }))
  expect(screen.getByText(/2 Units/i)).toBeDefined()
})

test('Export MP4 exports the saved MP4 and shows nothing when the owner cancels the save dialog', async () => {
  const exportVideo = vi.fn(async () => null)
  vi.stubGlobal('citadex', { artifacts: { exportVideo } })
  renderView()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Export MP4' }))
  expect(exportVideo).toHaveBeenCalledWith('video-1', 'landscape')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a successful export shows no error and the menu is usable again', async () => {
  const exportVideo = vi.fn(async () => 'D:/Videos/Clockwork orchard.mp4')
  vi.stubGlobal('citadex', { artifacts: { exportVideo } })
  renderView()
  const user = userEvent.setup()
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Export MP4' }))
    await waitFor(() => expect(exportVideo).toHaveBeenCalledTimes(attempt + 1))
  }
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a failed export shows an Alert with the reason, which can be dismissed, and exporting again works', async () => {
  const exportVideo = vi.fn().mockRejectedValueOnce(new Error('Cannot save the file. Choose another location.')).mockResolvedValueOnce(null)
  vi.stubGlobal('citadex', { artifacts: { exportVideo } })
  renderView()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Export MP4' }))
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('Export failed')
  expect(alert.textContent).toContain('Cannot save the file. Choose another location.')
  await user.click(within(alert).getByRole('button', { name: /dismiss/i }))
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Export MP4' }))
  await waitFor(() => expect(exportVideo).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('with two formats saved the menu has one item per format, and the landscape one is shown', async () => {
  const exportVideo = vi.fn(async () => null)
  vi.stubGlobal('citadex', { artifacts: { exportVideo } })
  renderView(video({ formats: { landscape: 'D:/a/l.mp4', portrait: 'D:/a/p.mp4' } }))
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toEqual(['Export MP4 (16:9)', 'Export MP4 (9:16)'])
  await user.click(screen.getByRole('menuitem', { name: 'Export MP4 (9:16)' }))
  expect(exportVideo).toHaveBeenCalledWith('video-1', 'portrait')
})

const both = { landscape: 'D:/a/l.mp4', portrait: 'D:/a/p.mp4' }

test('with one format saved the menu offers the other, which starts the Job and says so in a Toast', async () => {
  const startVideoFormat = vi.fn(async () => ({}))
  vi.stubGlobal('citadex', { jobs: { startVideoFormat }, artifacts: { exportVideo: vi.fn() } })
  renderView()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toEqual(['Export MP4', 'Make 9:16 version'])
  await user.click(screen.getByRole('menuitem', { name: 'Make 9:16 version' }))
  expect(startVideoFormat).toHaveBeenCalledWith('notebook-1', { artifactId: 'video-1', format: '9:16' })
  expect((await screen.findAllByText(/Making the 9:16 version/)).length).toBeGreaterThan(0)
  // No switch until there is something to switch to.
  expect(screen.queryByRole('group', { name: 'Video format' })).toBeNull()
})

test('a video saved only in 9:16 offers the 16:9 version', async () => {
  const startVideoFormat = vi.fn(async () => ({}))
  vi.stubGlobal('citadex', { jobs: { startVideoFormat }, artifacts: { exportVideo: vi.fn() } })
  renderView(video({ formats: { portrait: 'D:/a/p.mp4' } }))
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Make 16:9 version' }))
  expect(startVideoFormat).toHaveBeenCalledWith('notebook-1', { artifactId: 'video-1', format: '16:9' })
  expect((await screen.findAllByText(/Making the 16:9 version/)).length).toBeGreaterThan(0)
})

test('a Job that cannot start shows the danger Toast, and the version can be asked for again', async () => {
  const startVideoFormat = vi.fn().mockRejectedValueOnce(new Error('The Queue is unavailable')).mockResolvedValueOnce({})
  vi.stubGlobal('citadex', { jobs: { startVideoFormat }, artifacts: { exportVideo: vi.fn() } })
  renderView()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Make 9:16 version' }))
  expect((await screen.findAllByText(/Could not start the 9:16 version. Try again./)).length).toBeGreaterThan(0)
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Make 9:16 version' }))
  await waitFor(() => expect(startVideoFormat).toHaveBeenCalledTimes(2))
  expect((await screen.findAllByText(/Making the 9:16 version/)).length).toBeGreaterThan(0)
})

test('asking for a version that is already being made says so instead of failing', async () => {
  const startVideoFormat = vi.fn().mockRejectedValue(new Error("Error invoking remote method 'jobs:start-video-format': TypeError: This version is already being made"))
  vi.stubGlobal('citadex', { jobs: { startVideoFormat }, artifacts: { exportVideo: vi.fn() } })
  renderView()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Make 9:16 version' }))
  expect((await screen.findAllByText(/The 9:16 version is already being made/)).length).toBeGreaterThan(0)
  expect(screen.queryByText(/Could not start/)).toBeNull()
})

test('the header holds only Back and one More options menu; the format switch sits above the player, not in the header', async () => {
  renderView(video({ formats: both }))
  const header = document.querySelector('[data-area="video-header"]') as HTMLElement
  expect(within(header).getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.textContent)).toEqual(['More options for Clockwork orchard', 'Back to the Chat'])
  const control = screen.getByRole('group', { name: 'Video format' })
  expect(header.contains(control)).toBe(false)
  const player = screen.getByRole('region', { name: /Video player/ })
  expect(control.compareDocumentPosition(player) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(header.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(control.closest('.self-start')).not.toBeNull()
})

test('the menu lists Make 9:16 after a separator when only one format exists', async () => {
  vi.stubGlobal('citadex', { jobs: { startVideoFormat: vi.fn() }, artifacts: { exportVideo: vi.fn() } })
  renderView()
  await userEvent.setup().click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  const menu = await screen.findByRole('menu', { name: 'More options for Clockwork orchard' })
  expect(within(menu).getAllByRole('separator')).toHaveLength(1)
  expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Export MP4', 'Make 9:16 version'])
})

test('with both formats there is no Make item, and a 16:9 / 9:16 switch picks the format that plays', async () => {
  renderView(video({ formats: both }))
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'More options for Clockwork orchard' }))
  expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toEqual(['Export MP4 (16:9)', 'Export MP4 (9:16)'])
  await user.keyboard('{Escape}')
  const control = screen.getByRole('group', { name: 'Video format' })
  const [landscape, portrait] = within(control).getAllByRole('button')
  expect([landscape.textContent, portrait.textContent]).toEqual(['16:9', '9:16'])
  expect([landscape.getAttribute('aria-pressed'), portrait.getAttribute('aria-pressed')]).toEqual(['true', 'false'])
  expect(document.querySelector('video')!.getAttribute('src')).toBe('citadex-media://artifacts/video-1/video-landscape.mp4')
  await user.click(portrait)
  expect(document.querySelector('video')!.getAttribute('src')).toBe('citadex-media://artifacts/video-1/video-portrait.mp4')
  expect(within(control).getAllByRole('button').map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  await user.click(within(control).getAllByRole('button')[0])
  expect(document.querySelector('video')!.getAttribute('src')).toBe('citadex-media://artifacts/video-1/video-landscape.mp4')
})

test('switching the format keeps the current time', async () => {
  const player = renderView(video({ formats: both }))
  player.currentTime = 4
  fireEvent.timeUpdate(player)
  await userEvent.setup().click(within(screen.getByRole('group', { name: 'Video format' })).getByRole('button', { name: '9:16' }))
  expect(player.getAttribute('src')).toContain('video-portrait.mp4')
  // The new file loads from its start; once it knows its length the view returns to where the owner was.
  player.currentTime = 0
  Object.defineProperty(player, 'duration', { configurable: true, value: 12.5 })
  fireEvent.loadedMetadata(player)
  expect(player.currentTime).toBe(4)
  fireEvent.timeUpdate(player)
  expect(screen.getByRole('button', { name: 'Play from 0:03, Presenter' })).toBeDefined()
  // Loading metadata again later (a seek, a reload) does not pull the video back.
  player.currentTime = 9
  fireEvent.loadedMetadata(player)
  expect(player.currentTime).toBe(9)
})
