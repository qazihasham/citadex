// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { SourceViewer } from './SourceViewer'
import { renderWithTooltipProvider } from './test-utils'

afterEach(cleanup)

test('text view groups blocks by location and marks the matching quote', () => {
  renderWithTooltipProvider(<SourceViewer title="Wearable sensors" kind="text" onBack={() => {}} blocks={[
    { location: 'Page 1', text: 'We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns.' },
    { location: 'Page 2', text: 'Common types of wearable sensors include accelerometers, gyroscopes and heart rate monitors.' },
  ]} page={1} quote="We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns." />)

  expect(document.querySelector('[data-area="source-viewer"]')).not.toBeNull()
  expect(screen.getByRole('heading', { name: 'Page 1' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Page 2' })).toBeTruthy()
  expect(screen.getByLabelText('Cited passage').textContent).toContain('We also identify key challenges')
})

test('text view keeps an unmatched citation quote visible in an alert', () => {
  renderWithTooltipProvider(<SourceViewer title="Wearable sensors" kind="text" onBack={() => {}} blocks={[{ location: 'Page 1', text: 'The page has different text.' }]} quote="A quoted passage from the citation." />)

  expect(screen.getByRole('alert').textContent).toContain('A quoted passage from the citation.')
})

test('text Sources without locations show passages without a location heading', () => {
  renderWithTooltipProvider(<SourceViewer title="Notes" kind="text" onBack={() => {}} blocks={[{ location: '', text: 'Text from a DOCX Source.' }]} />)

  expect(screen.getByText('Text from a DOCX Source.')).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Notes' }).querySelector('h2')).toBeNull()
})

test('the PDF header gives Back and the title their own row above page and zoom controls', () => {
  renderWithTooltipProvider(<SourceViewer title="Large language models for research" kind="pdf" onBack={() => {}} />)

  const titleRow = screen.getByRole('heading', { name: 'Large language models for research' }).parentElement!
  expect(within(titleRow).getByRole('button', { name: 'Back to chat' })).toBeTruthy()
  expect(within(titleRow).queryByRole('toolbar', { name: 'Source viewer' })).toBeNull()
  const toolbar = screen.getByRole('toolbar', { name: 'Source viewer' })
  expect(toolbar.parentElement).toBe(titleRow.parentElement)
  expect(within(toolbar).getByRole('button', { name: 'Next page' })).toBeTruthy()
  expect(within(toolbar).getByRole('button', { name: 'Zoom in' })).toBeTruthy()
})

test('Figures hides the page and zoom controls while retaining their header space', async () => {
  const user = userEvent.setup()
  renderWithTooltipProvider(<SourceViewer title="A Source" kind="pdf" onBack={() => {}} />)
  const toolbar = screen.getByRole('toolbar', { name: 'Source viewer' })
  expect(screen.getByRole('button', { name: 'Next page' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Zoom level' })).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'Figures' }))
  expect(screen.queryByRole('toolbar', { name: 'Source viewer' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Previous page' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull()
  expect(screen.queryByRole('textbox', { name: 'Zoom level' })).toBeNull()
  expect(toolbar.isConnected).toBe(true)
  expect(toolbar.classList.contains('invisible')).toBe(true)
  expect(toolbar.hasAttribute('inert')).toBe(true)
  expect(toolbar.classList.contains('min-h-14')).toBe(true)

  await user.click(screen.getByRole('button', { name: 'Pages' }))
  expect(screen.getByRole('toolbar', { name: 'Source viewer' })).toBe(toolbar)
  expect(toolbar.classList.contains('invisible')).toBe(false)
  expect(toolbar.hasAttribute('inert')).toBe(false)
  expect(screen.getByRole('textbox', { name: 'Zoom level' })).toBeTruthy()
})

test('PDF figures load when opened and selecting one returns to its page', async () => {
  const figures = vi.fn().mockResolvedValue([{ id: 'figure-1', sourceId: 'source-1', sortOrder: 0, page: 7, bbox: [], caption: 'Study overview', src: 'citadex-media://figures/figure-1' }])
  Object.defineProperty(window, 'citadex', { configurable: true, value: { library: { figures } } })
  const user = userEvent.setup()
  const { rerender } = renderWithTooltipProvider(<SourceViewer title="A Source" kind="pdf" sourceId="source-1" onBack={() => {}} />)

  await user.click(screen.getByRole('button', { name: 'Figures' }))
  expect(await screen.findByRole('button', { name: 'Figure on page 7: Study overview' })).toBeTruthy()
  expect(figures).toHaveBeenCalledWith('source-1')
  await user.click(screen.getByRole('button', { name: 'Figure on page 7: Study overview' }))
  expect(screen.getByRole('button', { name: 'Pages' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Page 7 of …')).toBeTruthy()
  rerender(<SourceViewer title="Another Source" kind="pdf" sourceId="source-2" onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Figures' }))
  await screen.findByRole('button', { name: 'Figure on page 7: Study overview' })
  expect(figures).toHaveBeenCalledWith('source-2')
})

test('PDF figures show Finding during active Enrichment and the empty message when it finishes', async () => {
  Object.defineProperty(window, 'citadex', { configurable: true, value: { library: { figures: vi.fn().mockResolvedValue([]) } } })
  const user = userEvent.setup()
  const { rerender } = renderWithTooltipProvider(<SourceViewer title="A Source" kind="pdf" sourceId="source-1" enrichment={{ state: 'queued', step: null, done: null, total: null }} onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Figures' }))
  expect(await screen.findByText('Finding figures…')).toBeTruthy()
  rerender(<SourceViewer title="A Source" kind="pdf" sourceId="source-1" enrichment={{ state: 'done', step: null, done: null, total: null }} onBack={() => {}} />)
  expect(await screen.findByText('No figures found in this Source.')).toBeTruthy()
})

test('text blocks render maths from Source text', () => {
  const { container } = renderWithTooltipProvider(<SourceViewer title="A Source" kind="text" onBack={() => {}} blocks={[{ location: 'Page 1', text: 'Energy is $E=mc^2$.' }]} />)
  expect(container.querySelector('math')).toBeTruthy()
})

test('a cited equation in a text Source stays typeset inside the marked passage', () => {
  const { container } = renderWithTooltipProvider(<SourceViewer title="A Source" kind="text" onBack={() => {}} blocks={[{ location: 'Page 1', text: 'Energy is $E=mc^2$.' }]} quote="Energy is $E=mc^2$." />)
  const passage = screen.getByLabelText('Cited passage')
  expect(passage.querySelector('math')).toBeTruthy()
  expect(container.querySelector('math')).toBeTruthy()
})
