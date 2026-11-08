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
