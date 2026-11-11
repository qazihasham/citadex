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

test('a long string title is rendered as truncated text', () => {
  const title = 'x'.repeat(120)
  render(<Dialog open title={title}><p>Content</p></Dialog>)
  const heading = screen.getByRole('heading', { name: title })
  const truncatedTitle = heading.querySelector('span')!
  expect(truncatedTitle.classList.contains('truncate')).toBe(true)
  expect(truncatedTitle.classList.contains('wrap-anywhere')).toBe(true)
})

test('opening a non-alert Dialog focuses the Dialog and does not open the Close tooltip', () => {
  render(<Dialog open title="Focus test" onClose={() => {}}><p>Content</p></Dialog>)
  const dialog = screen.getByRole('dialog', { name: 'Focus test' })
  expect(document.activeElement).toBe(dialog)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

test('an alert Dialog focuses Cancel', () => {
  render(<Dialog open alert title="Confirm" onClose={() => {}} footer={<button>Cancel</button>}><p>Content</p></Dialog>)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
})

test('data-autofocus wins over the default Dialog focus', () => {
  render(<Dialog open title="Focus test"><button data-autofocus>Preferred</button></Dialog>)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Preferred' }))
})
