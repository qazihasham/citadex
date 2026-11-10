// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ChatMessage } from './ChatMessage'
import { Button } from './Button'
import { CitationChip } from './CitationChip'
import { TooltipProvider } from './ui/tooltip'
import { renderWithTooltipProvider as render } from './test-utils'

const citation = { id: 'source-1-p5', n: 1, quote: 'Learning improved after spaced practice.', sourceTitle: 'Learning and memory', page: 'p. 5' }

afterEach(cleanup)

test('Your note citation keeps its mark on hover and keyboard focus and opens with Enter', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const ownCitation = { ...citation, yourNote: true }
  render(<CitationChip citation={ownCitation} onOpen={onOpen} />)
  const chip = screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5, your note' })
  await user.hover(chip)
  expect(await screen.findByText('Your note · Learning and memory')).toBeDefined()
  expect(screen.getByRole('img', { name: 'Your note' })).toBeDefined()
  await user.unhover(chip)
  await user.tab()
  expect(document.activeElement).toBe(chip)
  expect(await screen.findByText('Your note · Learning and memory')).toBeDefined()
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(chip)
  expect(screen.queryByText('Your note · Learning and memory')).toBeNull()
  await user.keyboard('{Enter}')
  expect(onOpen).toHaveBeenCalledWith(ownCitation)
})

test('answer actions are available by keyboard only when the answer is done', async () => {
  const user = userEvent.setup()
  const onSave = vi.fn()
  const actions = <Button variant="ghost" size="sm" icon="note" onClick={onSave}>Save to note</Button>
  const { rerender } = render(<ChatMessage role="answer" state="steps" actions={actions} />)
  expect(screen.queryByRole('button', { name: 'Save to note' })).toBeNull()
  rerender(<ChatMessage role="answer" state="done" units={[{ text: 'A checked answer.' }]} actions={actions} />)
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save to note' }))
  await user.keyboard('{Enter}')
  expect(onSave).toHaveBeenCalledOnce()
  rerender(<ChatMessage role="answer" state="failed" actions={actions} />)
  expect(screen.queryByRole('button', { name: 'Save to note' })).toBeNull()
})

test('answer steps stay in order and mark the running step', () => {
  render(<ChatMessage role="answer" state="steps" steps={[
    { label: 'Finding passages', status: 'done' },
    { label: 'Writing', status: 'running' },
    { label: 'Checking 1 claim', status: 'pending' },
  ]} />)
  const steps = screen.getAllByRole('listitem')
  expect(steps.map(step => step.textContent)).toEqual(['Finding passages', 'Writing', 'Checking 1 claim'])
  expect(steps[1].getAttribute('aria-current')).toBe('step')
})

test('removed sentences expand to show each sentence and reason', async () => {
  const user = userEvent.setup()
  render(<ChatMessage role="answer" state="done" units={[{ text: 'The supported answer.' }]} removed={[{ text: 'An unsupported claim.', reason: 'No Source supports this claim.' }]} />)
  const trigger = screen.getByRole('button', { name: '1 sentence removed: not supported by your Sources' })
  expect(screen.queryByText('An unsupported claim.')).toBeNull()
  await user.click(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText('An unsupported claim.')).toBeTruthy()
  expect(screen.getByText((_, element) => element?.tagName === 'LI' && element.textContent?.includes('No Source supports this claim.') === true)).toBeTruthy()
})

test('citation preview opens on keyboard focus and shows quote, Source title and page', async () => {
  const user = userEvent.setup()
  render(<TooltipProvider><CitationChip citation={citation} onOpen={() => {}} /></TooltipProvider>)
  await user.tab()
  expect(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' })).toBeTruthy()
  expect(await screen.findByText(citation.quote)).toBeTruthy()
  expect(screen.getByText('Learning and memory')).toBeTruthy()
  expect(screen.getByText('p. 5')).toBeTruthy()
})

test('citation preview opens after hovering the chip', async () => {
  const user = userEvent.setup()
  render(<CitationChip citation={citation} onOpen={() => {}} />)
  await user.hover(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  expect(await screen.findByText(citation.quote)).toBeTruthy()
})

test('citation quotes typeset maths', async () => {
  const user = userEvent.setup()
  render(<CitationChip citation={{ ...citation, quote: 'Energy is $E=mc^2$.' }} onOpen={() => {}} />)
  await user.hover(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  const quote = await screen.findByText(/Energy is/)
  expect(quote.closest('blockquote')?.querySelector('math')).toBeTruthy()
})

test('citation click opens the cited passage', async () => {
  const onOpen = vi.fn()
  const user = userEvent.setup()
  render(<CitationChip citation={citation} onOpen={onOpen} />)
  await user.click(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  expect(onOpen).toHaveBeenCalledWith(citation)
})

test('figure citation preview shows the figure and accessible page description', async () => {
  const user = userEvent.setup()
  const figureCitation = { ...citation, figureId: 'figure-9' }
  render(<CitationChip citation={figureCitation} onOpen={() => {}} />)
  await user.hover(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  expect((await screen.findByText('Figure on page 5')).parentElement?.querySelector('img')).toHaveProperty('src', 'citadex-media://figures/figure-9')
  expect(await screen.findByText('Figure on page 5')).toBeTruthy()
  expect(screen.getByText(citation.quote)).toBeTruthy()
})

test('figure preview releases its reserved height after the image loads', async () => {
  const user = userEvent.setup()
  render(<CitationChip citation={{ ...citation, figureId: 'figure-9' }} onOpen={() => {}} />)
  await user.hover(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  await screen.findByText('Figure on page 5')

  const frame = screen.getByText('Figure on page 5').parentElement!
  expect(frame.classList.contains('figure-preview-loading')).toBe(true)

  fireEvent.load(frame.querySelector('img')!)

  expect(frame.classList.contains('figure-preview-loading')).toBe(false)
})

test('citation without a figure remains quote only', async () => {
  const user = userEvent.setup()
  render(<CitationChip citation={citation} onOpen={() => {}} />)
  await user.hover(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  expect(await screen.findByText(citation.quote)).toBeTruthy()
  expect(document.querySelector('img')).toBeNull()
  expect(screen.queryByText('Figure on page 5')).toBeNull()
})

test('broken figure image hides its preview and keeps the quote', async () => {
  const user = userEvent.setup()
  render(<CitationChip citation={{ ...citation, figureId: 'missing-figure' }} onOpen={() => {}} />)
  await user.hover(screen.getByRole('button', { name: 'Citation 1: Learning and memory, p. 5' }))
  await screen.findByText('Figure on page 5')
  fireEvent.error(document.querySelector('img')!)
  expect(await screen.findByText(citation.quote)).toBeTruthy()
  expect(document.querySelector('img')).toBeNull()
})


