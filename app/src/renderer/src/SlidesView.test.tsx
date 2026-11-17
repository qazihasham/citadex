// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import type { SlidesArtifact } from '../../shared/slides'
import { SlidesView } from './SlidesView'

vi.mock('./components/SlideViewer', () => ({ SlideViewer: ({ onOpenCitation, page, onPageChange }: { onOpenCitation: (citation: { n: number }) => void; page: number; onPageChange: (page: number) => void }) => <section aria-label="Slides: Methods"><span>Page {page + 1}</span><button onClick={() => onPageChange(page + 1)}>Next page</button><button onClick={() => onOpenCitation({ n: 1, id: 'source-1-1' } as never)}>Open citation</button></section> }))

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

test.each(['PPTX', 'PDF'])('exports the saved deck as %s from the header More options menu', async format => {
  const exportSlides = vi.fn(async () => null)
  vi.stubGlobal('citadex', { artifacts: { exportSlides } })
  const artifact = { id: 'deck-id', title: 'Methods', deck: { slides: [], theme: { tokens: {} } }, report: { units: [], checked: true } } as unknown as SlidesArtifact
  const user = userEvent.setup()
  render(<SlidesView artifact={artifact} sources={[]} onBack={() => {}} onOpenSource={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: `Export as ${format}` }))
  expect(exportSlides).toHaveBeenCalledWith('deck-id', format.toLowerCase())
  expect(screen.queryByRole('alert')).toBeNull()
})

test('shows an export failure and allows retrying from the menu', async () => {
  const exportSlides = vi.fn().mockRejectedValueOnce(new Error('Cannot save the file. Choose another location.')).mockResolvedValueOnce(null)
  vi.stubGlobal('citadex', { artifacts: { exportSlides } })
  const artifact = { id: 'deck-id', title: 'Methods', deck: { slides: [], theme: { tokens: {} } }, report: { units: [], checked: true } } as unknown as SlidesArtifact
  const user = userEvent.setup()
  render(<SlidesView artifact={artifact} sources={[]} onBack={() => {}} onOpenSource={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: 'Export as PPTX' }))
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.getByText('Cannot save the file. Choose another location.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: 'Export as PDF' }))
  expect(exportSlides).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('shows the deck title and not-checked verification report and opens its cited Source', async () => {
  const onBack = vi.fn()
  const onOpenSource = vi.fn()
  const artifact = {
    id: 'artifact-1', notebookId: 'notebook-1', kind: 'slides', title: 'Methods', created: '2026-03-18T12:00:00.000Z', durationSeconds: 0, sourceIds: ['source-1'],
    settings: { sourceIds: ['source-1'], slideCount: 8, snapshot: { theme: { id: 'paper', tokens: {} }, style: { id: 'soft-3d-clay' } } },
    deck: { id: 'artifact-1', title: 'Methods', theme: { tokens: {} }, style: {}, slides: [{ title: 'Methods', layout: 'Bullets', bullets: [], citations: [{ marker: '1', sourceId: 'source-1', label: 'Methods.pdf', citation: { sourceId: 'source-1', passage: { page: 4, text: 'Evidence passage' }, quote: 'Evidence passage' } }], notes: '' }] },
    report: { checked: false, units: [], cuts: [], passedAfterRepair: [] },
  } as unknown as SlidesArtifact
  const user = userEvent.setup()
  render(<SlidesView artifact={artifact} sources={[]} onBack={onBack} onOpenSource={onOpenSource} />)
  expect(screen.getByRole('heading', { name: 'Methods' })).toBeDefined()
  expect(screen.getByText(/Not checked/)).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Open citation' }))
  expect(onOpenSource).toHaveBeenCalledWith('source-1', 4, 'Evidence passage')
  await user.click(screen.getByRole('button', { name: 'Back to the Chat' }))
  expect(onBack).toHaveBeenCalledOnce()
})

test('shows checked report counts and supports page navigation', async () => {
  const user = userEvent.setup()
  const artifact = {
    id: 'artifact-1', notebookId: 'notebook-1', kind: 'slides', title: 'Methods', created: '2026-03-18T12:00:00.000Z', durationSeconds: 0, sourceIds: ['source-1'],
    settings: { sourceIds: ['source-1'], slideCount: 8, snapshot: { theme: { id: 'paper', tokens: {} }, style: { id: 'soft-3d-clay' } } },
    deck: { id: 'artifact-1', title: 'Methods', theme: { tokens: {} }, style: {}, slides: [{ title: 'Methods', layout: 'Bullets', bullets: [], citations: [], notes: '' }] },
    report: { checked: true, units: [
      { original: { id: 'repaired', kind: 'factual', text: 'Original claim.', citations: [] }, attempts: [{ text: 'Supported claim.', checks: [{ check: 'deterministic', passed: false, issues: ['Unsupported number.'] }] }], repairs: [{ from: 'Original claim.', to: 'Supported claim.' }], outcome: 'shipped' },
      { original: { id: 'cut', kind: 'connective', text: 'Cut claim.', citations: [] }, attempts: [{ text: 'Cut claim.', checks: [{ check: 'semantic', passed: false, verdict: 'unsupported', reason: 'No evidence.' }] }], repairs: [], outcome: 'cut' },
    ], cuts: ['cut'], passedAfterRepair: [] },
  } as unknown as SlidesArtifact
  render(<SlidesView artifact={artifact} sources={[]} onBack={() => {}} onOpenSource={() => {}} />)
  const report = screen.getByRole('region', { name: 'Verification report' })
  expect(within(report).getByText('2 units · 1 factual, 2 checked · 1 repaired · 1 cut')).toBeDefined()
  await user.click(within(report).getByRole('button', { name: /2 units/ }))
  expect(within(report).getByText('Original claim.')).toBeDefined()
  expect(within(report).getByText('Cut claim.')).toBeDefined()
  expect(screen.getByText('Page 1')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByText('Page 2')).toBeDefined()
})


test('one More options menu holds the exports, a separator and Make video; the header has no other menu', async () => {
  const onMakeVideo = vi.fn()
  vi.stubGlobal('citadex', { artifacts: { exportSlides: vi.fn() } })
  const artifact = { id: 'deck-id', title: 'Methods', deck: { slides: [], theme: { tokens: {} } }, report: { units: [], checked: true } } as unknown as SlidesArtifact
  const user = userEvent.setup()
  render(<SlidesView artifact={artifact} sources={[]} onBack={() => {}} onMakeVideo={onMakeVideo} onOpenSource={() => {}} />)
  const header = document.querySelector('[data-area="slides-header"]') as HTMLElement
  expect(within(header).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['More options for Methods', 'Back to the Chat'])
  await user.click(screen.getByRole('button', { name: 'More options for Methods' }))
  const menu = await screen.findByRole('menu', { name: 'More options for Methods' })
  expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Export as PPTX', 'Export as PDF', 'Make video'])
  expect(within(menu).getAllByRole('separator')).toHaveLength(1)
  await user.click(within(menu).getByRole('menuitem', { name: 'Make video' }))
  expect(onMakeVideo).toHaveBeenCalledOnce()
})
