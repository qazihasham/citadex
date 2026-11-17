// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { TranscriptChapter } from './TranscriptChapter'

afterEach(cleanup)

test('is a list item holding a level-3 heading with the chapter title', () => {
  render(<ol><TranscriptChapter title="Findings" /></ol>)
  const item = screen.getByRole('listitem')
  const heading = screen.getByRole('heading', { level: 3, name: 'Findings' })
  expect(item.contains(heading)).toBe(true)
})

test('is not a control, is not focusable and never carries the active state', () => {
  render(<ol><TranscriptChapter title="Findings" /></ol>)
  const item = screen.getByRole('listitem')
  expect(item.querySelector('button, a, [tabindex], [role="button"]')).toBeNull()
  expect(item.hasAttribute('tabindex')).toBe(false)
  expect(item.hasAttribute('aria-current')).toBe(false)
})
