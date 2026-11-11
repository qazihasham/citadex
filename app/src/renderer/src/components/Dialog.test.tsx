// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { Dialog } from './Dialog'

afterEach(cleanup)

test.each([
  { size: 'sm', width: 'max-w-dialog-sm' },
  { size: 'md', width: 'max-w-dialog-md' },
  { size: 'lg', width: 'max-w-dialog-lg' },
  { size: undefined, width: 'max-w-dialog-md' },
] as const)('Dialog size $size uses $width', ({ size, width }) => {
  render(<Dialog open title="Sized Dialog" size={size}><p>Content</p></Dialog>)
  const dialog = screen.getByRole('dialog', { name: 'Sized Dialog' })
  expect(dialog.getAttribute('data-area')).toBe('dialog')
  expect([...dialog.classList].filter((className) => className.startsWith('max-w-dialog-'))).toEqual([width])
  expect(dialog.style.maxWidth).toBe('')
})
