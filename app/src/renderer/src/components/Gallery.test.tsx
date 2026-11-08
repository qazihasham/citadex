// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import { afterEach, expect, test } from 'vitest'
import { Gallery } from './Gallery'

afterEach(cleanup)

test('lists all six component modules in the gallery', () => {
  render(<Gallery />)
  for (const name of ['Icon', 'Spinner', 'Button', 'IconButton', 'TextField', 'Select', 'SegmentedControl', 'Panel', 'PanelSection', 'ListRow']) {
    expect(screen.getByRole('heading', { name })).toBeDefined()
  }
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'Sources' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'Artifacts' })).toBeDefined()
  expect(screen.getByRole('group', { name: 'Host count' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Hosts 4' }).getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByText('Cognitive science')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Delete role' })).toBeDefined()
})
