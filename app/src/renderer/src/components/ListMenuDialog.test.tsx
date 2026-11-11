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

test('Sheet header shows the tool AppIcon alongside its title', () => {
  render(<Dialog open title="Deep Dive Audio" icon="play" color="cobalt"><p>Choose a length.</p></Dialog>)
  const heading = screen.getByRole('heading', { name: 'Deep Dive Audio' })
  expect(heading.querySelector('.bg-cobalt svg.lucide-play')).not.toBeNull()
})

test('compact Chats identify only the current Chat and keep its options reachable', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const { rerender } = render(<List density="compact" aria-label="Chats"><ListRow density="compact" title="Current Chat" current onOpen={onOpen} trailing={<button>Chat options</button>} /><ListRow density="compact" title="Another Chat" onOpen={onOpen} /></List>)
  expect(screen.getByRole('navigation', { name: 'Chats' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Current Chat', current: 'page' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Another Chat' }).hasAttribute('aria-current')).toBe(false)
  await user.tab()
  await user.keyboard('{Enter}')
  expect(onOpen).toHaveBeenCalledOnce()
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Chat options' }))
  rerender(<List density="compact" aria-label="Chats"><ListRow density="compact" title="Current Chat" onOpen={onOpen} /><ListRow density="compact" title="Another Chat" current onOpen={onOpen} /></List>)
  expect(screen.getByRole('button', { name: 'Another Chat', current: 'page' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Current Chat' }).hasAttribute('aria-current')).toBe(false)
})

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
  render(<><Menu label="More options for Role actions" triggerIcon="more" triggerContext="Role actions" items={[{ label: 'Edit' }, { label: 'Unavailable', disabled: true }, { label: 'Delete', danger: true }]} /><button>Outside</button></>)
  const trigger = screen.getByRole('button', { name: 'More options for Role actions' })
  await user.click(trigger)
  const edit = screen.getByRole('menuitem', { name: 'Edit' })
  expect(document.body.hasAttribute('data-scroll-locked')).toBe(false)
  expect(screen.getByRole('menu').className).toContain('menu-surface')
  expect(edit.className).toContain('menu-row')
  expect(edit.className).not.toMatch(/(?:^|\s)(?:bg-hover|hover:bg-hover|focus:bg-hover)(?:\s|$)/)
  expect(edit.className).not.toMatch(/\b(?:min-h-11|text-label|p-2|min-w-60)\b/)
  expect(edit.hasAttribute('data-highlighted')).toBe(false)
  expect(document.activeElement).toBe(screen.getByRole('menu'))
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(edit)
  expect(edit.hasAttribute('data-highlighted')).toBe(true)
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }))
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)
  await user.click(trigger)
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('menu')).toBeNull()
})

test('Menu opened by Enter highlights its first row', async () => {
  const user = userEvent.setup()
  render(<Menu label="More options for Role actions" triggerIcon="more" triggerContext="Role actions" items={[{ label: 'Rename' }, { label: 'Delete', danger: true }]} />)
  const trigger = screen.getByRole('button', { name: 'More options for Role actions' })
  trigger.focus()
  await user.keyboard('{Enter}')
  const firstRow = screen.getByRole('menuitem', { name: 'Rename' })
  expect(firstRow.hasAttribute('data-highlighted')).toBe(true)
  expect(document.activeElement).toBe(firstRow)
})

test('More options Menu names its trigger and list while keeping a generic tooltip', async () => {
  const user = userEvent.setup()
  render(<Menu label="Golden set actions" triggerIcon="more" triggerContext="Golden set" items={[{ label: 'Edit' }]} />)
  const trigger = screen.getByRole('button', { name: 'More options for Golden set' })
  trigger.focus()
  await waitFor(() => expect(screen.getByRole('tooltip').textContent).toBe('More options'))
  await user.click(trigger)
  expect(screen.getByRole('menu', { name: 'More options for Golden set' })).toBeDefined()
})

test('Menu opens directly on document.body outside a List and restores trigger focus on Escape', async () => {
  const user = userEvent.setup()
  render(<List><ListRow title="Lead" trailing={<Menu label="More options for Role actions" triggerIcon="more" triggerContext="Role actions" items={[{ label: 'Edit' }]} />} /></List>)
  const trigger = screen.getByRole('button', { name: 'More options for Role actions' })
  await user.click(trigger)
  expect(document.body.contains(screen.getByRole('menu', { name: 'More options for Role actions' }))).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('Menu closes after selecting an action', async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  render(<Menu label="More options for Role actions" triggerIcon="more" triggerContext="Role actions" items={[{ label: 'Edit', onSelect }]} />)
  await user.click(screen.getByRole('button', { name: 'More options for Role actions' }))
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  expect(onSelect).toHaveBeenCalledOnce()
  expect(screen.queryByRole('menu')).toBeNull()
})

test('Menu checkable rows stay open without single selection', async () => {
  const user = userEvent.setup()
  render(<Menu label="More options for Options" triggerIcon="more" triggerContext="Options" items={[{ label: 'Enabled', checked: true }]} />)
  await user.click(screen.getByRole('button', { name: 'More options for Options' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: 'Enabled' }))
  expect(screen.getByRole('menu', { name: 'More options for Options' })).toBeDefined()
})

test('Menu positions itself using Radix collision handling', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('innerWidth', 800)
  vi.stubGlobal('innerHeight', 600)
  render(<Menu label="More options for Role actions" triggerIcon="more" triggerContext="Role actions" align="end" items={[{ label: 'Edit' }]} />)
  const trigger = screen.getByRole('button', { name: 'More options for Role actions' })
  await user.click(trigger)
  const menu = screen.getByRole('menu')
  expect(menu.hasAttribute('data-side')).toBe(true)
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
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
  await user.keyboard('{Tab}')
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

test('Dialog focuses the element marked with data-autofocus when it opens', async () => {
  const user = userEvent.setup()
  function Example() {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>Open dialog</button><Dialog open={open} title="Search your Library" onClose={() => setOpen(false)}><input aria-label="Search your Library" data-autofocus /></Dialog></>
  }
  render(<Example />)
  await user.click(screen.getByRole('button', { name: 'Open dialog' }))
  const target = document.querySelector('[data-autofocus]')
  expect(target).not.toBeNull()
  expect(document.activeElement).toBe(target)
})

test('Dialog hides background content from assistive technology while it is open', async () => {
  const user = userEvent.setup()
  function Example() {
    const [open, setOpen] = useState(false)
    return <><main><button onClick={() => setOpen(true)}>Open dialog</button></main><Dialog open={open} title="Edit role" onClose={() => setOpen(false)}><p>Role details</p></Dialog></>
  }
  render(<Example />)
  await user.click(screen.getByRole('button', { name: 'Open dialog' }))
  expect(screen.queryByRole('main')).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Edit role' })).toBeDefined()
})
