// @vitest-environment jsdom
import { cleanup, screen, fireEvent, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { renderWithTooltipProvider as render } from './test-utils'
import { Dialog } from './Dialog'
import { Button } from './Button'
import { Sheet } from './Sheet'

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

test('side Sheet opens without a scrim, exposes header actions, and returns focus after close', async () => {
  const onClose = vi.fn()
  function DrawerHarness() {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>Open Queue</button>{open && <Sheet side="end" open={open} title="Queue" onClose={() => { onClose(); setOpen(false) }} headerActions={<button>Pause queue</button>}><p>Running jobs</p></Sheet>}</>
  }
  render(<DrawerHarness />)
  const trigger = screen.getByRole('button', { name: 'Open Queue' })
  trigger.focus()
  fireEvent.click(trigger)
  const drawer = await screen.findByRole('dialog', { name: 'Queue' })
  expect(drawer.getAttribute('aria-modal')).toBe('false')
  expect(screen.queryByRole('button', { name: 'Pause queue' })).not.toBeNull()
  expect(document.body.querySelector('[data-slot="sheet-overlay"]')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(drawer))
  fireEvent.keyDown(drawer, { key: 'Escape' })
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  await waitFor(() => expect(document.activeElement).toBe(trigger))
})

test('side Sheet close button closes and drawer styling follows compact and reduced-motion rules', async () => {
  const onClose = vi.fn()
  render(<Sheet side="end" open title="Queue" onClose={onClose}><p>Queued jobs</p></Sheet>)
  const drawer = await screen.findByRole('dialog', { name: 'Queue' })
  expect(drawer.className).toContain('max-w-drawer')
  expect(drawer.className).toContain('w-full')
  expect(drawer.className).toContain('max-compact:max-w-none')
  expect(drawer.className).toContain('drawer-motion')
  expect(drawer.className).toContain('drawer-position')
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(onClose).toHaveBeenCalledOnce()
})

test('side Sheet stays open while an outside button receives focus and clicks', async () => {
  const user = userEvent.setup()
  const onOutsideClick = vi.fn()
  const onClose = vi.fn()
  function DrawerHarness() {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>Open Queue</button><button onClick={onOutsideClick}>Outside action</button><Sheet side="end" open={open} title="Queue" onClose={() => { onClose(); setOpen(false) }} /></>
  }
  render(<DrawerHarness />)
  await user.click(screen.getByRole('button', { name: 'Open Queue' }))
  const drawer = await screen.findByRole('dialog', { name: 'Queue' })
  const outside = screen.getByRole('button', { name: 'Outside action' })
  await user.click(outside)
  expect(onOutsideClick).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(outside)
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog', { name: 'Queue' })).toBe(drawer)
})

test('side Sheet is generic and is labelled only by its title', () => {
  render(<Sheet side="end" open title="Review" onClose={() => {}} />)
  const drawer = screen.getByRole('dialog', { name: 'Review' })
  const title = screen.getByRole('heading', { name: 'Review' })
  expect(drawer.getAttribute('aria-labelledby')).toBe(title.id)
  expect(drawer.hasAttribute('aria-label')).toBe(false)
  expect(drawer.hasAttribute('data-area')).toBe(false)
})
