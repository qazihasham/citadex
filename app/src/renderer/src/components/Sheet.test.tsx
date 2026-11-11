// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { Dialog } from './Dialog'
import { Button } from './Button'

afterEach(cleanup)

test('Sheet aligns its header, body and footer with compact Dialog spacing and typography', () => {
  render(<Dialog open title="Edit role" onClose={() => {}} footer={<Button>Save role</Button>}><p>Role instructions</p></Dialog>)
  const dialog = screen.getByRole('dialog', { name: 'Edit role' })
  const header = dialog.querySelector('header')!
  const body = screen.getByText('Role instructions').parentElement!
  const footer = dialog.querySelector('footer')!
  for (const region of [header, body, footer]) {
    expect(region.classList.contains('px-4')).toBe(true)
    expect(region.classList.contains('compact:dialog-inset')).toBe(true)
  }
  expect(header.classList.contains('py-4')).toBe(true)
  expect(body.classList.contains('gap-dialog-gap')).toBe(true)
  expect(body.classList.contains('compact:pb-dialog-inset')).toBe(true)
  expect(footer.classList.contains('py-3')).toBe(true)
  expect(footer.classList.contains('flex-wrap')).toBe(false)
  expect(footer.classList.contains('max-compact:flex-col')).toBe(true)
  expect(footer.classList.contains('max-compact:items-stretch')).toBe(true)
  expect(screen.getByRole('heading', { name: 'Edit role' }).classList.contains('text-dialog-title')).toBe(true)
  const close = screen.getByRole('button', { name: 'Close' })
  expect(close.classList.contains('size-control-sm')).toBe(true)
  expect(close.classList.contains('min-h-0')).toBe(true)
  expect(close.classList.contains('-mr-2')).toBe(true)
  expect(close.classList.contains('bg-surface-2')).toBe(false)
  expect(dialog.classList.contains('dialog-surface')).toBe(true)
  expect(dialog.querySelector('section')?.classList.contains('dialog-surface')).toBe(true)
})
