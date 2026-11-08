// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Dialog } from './Dialog'
import { List, ListRow } from './ListRow'
import { Menu } from './Menu'
import { Button } from './Button'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('renders a ListRow title, meta, leading and trailing slots in a List', () => {
  render(<List><ListRow title="Research notebook" meta="Updated today" leading={<span>Leading slot</span>} trailing={<button>Row action</button>} /></List>)
  const list = screen.getByRole('list')
  expect(within(list).getByText('Research notebook')).toBeDefined()
  expect(within(list).getByText('Updated today')).toBeDefined()
  expect(within(list).getByText('Leading slot')).toBeDefined()
  expect(within(list).getByRole('button', { name: 'Row action' })).toBeDefined()
})

test('Menu navigates enabled items, skips disabled items, and restores trigger focus on Escape and outside click', async () => {
  const user = userEvent.setup()
  render(<><Menu label="Role actions" triggerIcon="more" triggerLabel="Role actions" items={[{ label: 'Edit' }, { label: 'Unavailable', disabled: true }, { label: 'Delete', danger: true }]} /><button>Outside</button></>)
  const trigger = screen.getByRole('button', { name: 'Role actions' })
  await user.click(trigger)
  const edit = screen.getByRole('menuitem', { name: 'Edit' })
  expect(document.activeElement).toBe(edit)
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }))
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)
  await user.click(trigger)
  await user.click(screen.getByRole('button', { name: 'Close menu' }))
  expect(document.activeElement).toBe(trigger)
})

test('Menu opens directly on document.body outside a List and restores trigger focus on Escape', async () => {
  const user = userEvent.setup()
  render(<List><ListRow title="Lead" trailing={<Menu label="Role actions" triggerIcon="more" items={[{ label: 'Edit' }]} />} /></List>)
  const trigger = screen.getByRole('button', { name: 'Role actions' })
  await user.click(trigger)
  expect(screen.getByRole('menu', { name: 'Role actions' }).parentElement).toBe(document.body)
  expect(screen.getByRole('button', { name: 'Close menu' }).parentElement).toBe(document.body)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('Menu opens upwards near the viewport edge, repositions on resize, and closes only for scrolling outside it', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('innerWidth', 800)
  vi.stubGlobal('innerHeight', 600)
  let triggerBounds = new DOMRect(760, 540, 40, 40)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute('role') === 'menu') return new DOMRect(0, 0, 240, 176)
    return this.getAttribute('aria-haspopup') === 'menu' ? triggerBounds : new DOMRect()
  })
  render(<Menu label="Role actions" triggerIcon="more" align="end" items={[{ label: 'Edit' }]} />)
  const trigger = screen.getByRole('button', { name: 'Role actions' })
  await user.click(trigger)
  const menu = screen.getByRole('menu')
  expect(menu.style.left).toBe('552px')
  expect(menu.style.top).toBe('356px')
  expect(menu.dataset.side).toBe('top')
  triggerBounds = new DOMRect(4, 20, 40, 40)
  fireEvent(window, new Event('resize'))
  expect(menu.style.left).toBe('8px')
  expect(menu.style.top).toBe('68px')
  expect(menu.dataset.side).toBe('bottom')
  fireEvent.scroll(menu)
  expect(screen.getByRole('menu')).toBe(menu)
  fireEvent.scroll(window)
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('Dialog traps focus, closes on Escape and Cancel, and confirms the action', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  const onConfirm = vi.fn()
  function Example() {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>Open confirmation</button><Dialog open={open} title="Delete role?" onClose={() => { onClose(); setOpen(false) }} alert footer={<><Button variant="ghost" onClick={() => { onClose(); setOpen(false) }}>Cancel</Button><Button variant="danger" onClick={onConfirm}>Delete role</Button></>}><p>This cannot be undone.</p></Dialog></>
  }
  render(<Example />)
  const opener = screen.getByRole('button', { name: 'Open confirmation' })
  await user.click(opener)
  expect(screen.getByRole('alertdialog', { name: 'Delete role?' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
  await user.keyboard('{Shift>}{Tab}{/Shift}')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delete role' }))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  expect(document.activeElement).toBe(opener)
  await user.click(opener)
  await user.click(screen.getByRole('button', { name: 'Delete role' }))
  expect(onConfirm).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2))
  expect(document.activeElement).toBe(opener)
})
