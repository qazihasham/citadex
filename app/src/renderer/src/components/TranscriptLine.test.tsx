// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { TranscriptLine } from './TranscriptLine'

afterEach(cleanup)

test('seeks to the line start and marks the active line accessibly', () => {
  const onSeek = vi.fn()
  render(<ol><TranscriptLine host="Maya" units={[{ text: 'A finding.' }]} start={12} active onSeek={onSeek} /></ol>)
  const line = screen.getByRole('listitem')
  expect(line.getAttribute('aria-current')).toBe('true')
  expect(line.className).toContain('border-l-2')
  fireEvent.click(screen.getByRole('button', { name: 'Play from 0:12, Maya' }))
  expect(onSeek).toHaveBeenCalledWith(12)
})

test('clicking the line text seeks from the line start', () => {
  const onSeek = vi.fn()
  render(<ol><TranscriptLine host="Maya" units={[{ text: 'A finding.' }]} start={12} active={false} onSeek={onSeek} /></ol>)

  fireEvent.click(screen.getByText('A finding.'))

  expect(onSeek).toHaveBeenCalledWith(12)
})

test('clicking a CitationChip opens its citation without seeking', () => {
  const onSeek = vi.fn()
  const onOpenCitation = vi.fn()
  const citation = { id: 'source-1', n: 1, quote: 'A finding.', sourceTitle: 'Source', page: 'p. 1' }
  render(<ol><TranscriptLine host="Maya" units={[{ text: 'A finding.', citations: [citation] }]} start={12} active={false} onSeek={onSeek} onOpenCitation={onOpenCitation} /></ol>)

  fireEvent.click(screen.getByRole('button', { name: 'Citation 1: Source, p. 1' }))

  expect(onOpenCitation).toHaveBeenCalledWith(citation)
  expect(onSeek).not.toHaveBeenCalled()
})

test('clicking selected text does not seek', () => {
  const onSeek = vi.fn()
  render(<ol><TranscriptLine host="Maya" units={[{ text: 'A finding.' }]} start={12} active={false} onSeek={onSeek} /></ol>)
  const text = screen.getByText('A finding.')
  const range = document.createRange()
  range.selectNodeContents(text)
  window.getSelection()?.addRange(range)

  fireEvent.click(text)

  expect(onSeek).not.toHaveBeenCalled()
  window.getSelection()?.removeAllRanges()
})

test('renders a space between consecutive units', () => {
  render(<ol><TranscriptLine host="Maya" units={[{ text: 'A.' }, { text: 'B.' }]} start={12} active={false} onSeek={() => {}} /></ol>)
  expect(screen.getByRole('listitem').querySelector('p')?.textContent).toBe('A. B.')
})
