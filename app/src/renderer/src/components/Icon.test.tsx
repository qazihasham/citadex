// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Icon } from './Icon'

test('renders a decorative icon hidden from assistive technology', () => {
  const { container } = render(<Icon name="plus" />)
  expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
})

test('exposes a labelled icon as an image', () => {
  render(<Icon name="close" label="Close" />)
  expect(screen.getByRole('img', { name: 'Close' })).toBeDefined()
})

test('uses the shared Citadex icon stroke width for every icon', () => {
  const { container } = render(<Icon name="settings" />)
  expect(container.querySelector('svg')?.getAttribute('stroke-width')).toBe('1.75')
})

test.each([
  ['notebook', 'lucide-notebook-text'],
  ['book', 'lucide-book-open'],
] as const)('renders the specified glyph for %s', (name, glyphClass) => {
  const { container } = render(<Icon name={name} />)
  expect(container.querySelector('svg')?.classList.contains(glyphClass)).toBe(true)
})
