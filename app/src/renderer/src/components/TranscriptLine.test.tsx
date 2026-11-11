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

test('renders a space between consecutive units', () => {
  render(<ol><TranscriptLine host="Maya" units={[{ text: 'A.' }, { text: 'B.' }]} start={12} active={false} onSeek={() => {}} /></ol>)
  expect(screen.getByRole('listitem').querySelector('p')?.textContent).toBe('A. B.')
})
