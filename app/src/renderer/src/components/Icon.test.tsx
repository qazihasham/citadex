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
  expect(container.querySelector('svg')?.getAttribute('stroke-width')).toBe('var(--icon-stroke)')
})

test.each([
  [16, 'size-4'],
  [18, 'size-icon'],
  [20, 'size-5'],
  [24, 'size-6'],
] as const)('sizes a %s icon through its token utility', (size, utility) => {
  const { container } = render(<Icon name="settings" size={size} />)
  const icon = container.querySelector('svg')
  expect(icon?.classList.contains(utility)).toBe(true)
  expect(icon?.getAttribute('width')).toBe('100%')
  expect(icon?.getAttribute('height')).toBe('100%')
})

test.each([
  ['notebook', 'lucide-notebook-text'],
  ['book', 'lucide-book-open'],
  ['note', 'lucide-notebook-pen'],
  ['queue', 'lucide-list-ordered'],
  ['drag', 'lucide-grip-vertical'],
  ['expand', 'lucide-maximize-2'],
  ['video', 'lucide-clapperboard'],
  ['palette', 'lucide-palette'],
  ['download', 'lucide-download'],
  ['fullscreen', 'lucide-expand'],
  ['chevron-left', 'lucide-chevron-left'],
] as const)('renders the specified glyph for %s', (name, glyphClass) => {
  const { container } = render(<Icon name={name} />)
  expect(container.querySelector('svg')?.classList.contains(glyphClass)).toBe(true)
})
