// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach } from 'vitest'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { TooltipProvider } from './ui/tooltip'

afterEach(cleanup)

test('renders button variants, sizes, icon and invokes click by keyboard', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<TooltipProvider><Button variant="primary" size="lg" icon="plus" onClick={onClick}>Add source</Button></TooltipProvider>)
  await user.tab()
  await user.keyboard('{Enter}')
  expect(onClick).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: 'Add source' }).getAttribute('data-variant')).toBe('primary')
})

test('warning buttons use the quiet warning treatment without a hover fill', () => {
  render(<Button variant="warning">Keep Notebooks</Button>)
  const button = screen.getByRole('button', { name: 'Keep Notebooks' })
  expect(button.classList.contains('bg-warning-soft')).toBe(true)
  expect(button.classList.contains('text-warning')).toBe(true)
  expect(button.classList.contains('hover:bg-warning-soft')).toBe(false)
})

test('loading buttons are busy and disabled', () => {
  render(<Button loading>Save</Button>)
  expect(screen.getByRole('button', { name: /Save/ }).getAttribute('aria-busy')).toBe('true')
  expect(screen.getByRole('img', { name: 'Working' })).toBeDefined()
})

test('disabled buttons do not invoke their action', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<Button disabled onClick={onClick}>Save</Button>)
  await user.click(screen.getByRole('button', { name: /Save/ }))
  expect(onClick).not.toHaveBeenCalled()
})

test('renders link buttons with their destination', () => {
  render(<Button href="/library" variant="ghost">Open Library</Button>)
  expect(screen.getByRole('link', { name: 'Open Library' }).getAttribute('href')).toBe('/library')
})

test('icon buttons use their label for the accessible name and focus tooltip', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<TooltipProvider><IconButton icon="close" label="Close panel" pressed onClick={onClick} /></TooltipProvider>)
  const button = screen.getByRole('button', { name: 'Close panel' })
  expect(button.getAttribute('aria-pressed')).toBe('true')
  await user.tab()
  expect(screen.getByRole('tooltip').textContent).toBe('Close panel')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('tooltip')).toBeNull()
  await user.click(button)
  expect(onClick).toHaveBeenCalledOnce()
})

test('icon button context keeps the tooltip generic and names the thing it acts on', async () => {
  const user = userEvent.setup()
  render(<TooltipProvider><IconButton icon="more" label="More options" context="Golden set" /></TooltipProvider>)
  expect(screen.getByRole('button', { name: 'More options for Golden set' })).toBeDefined()
  await user.tab()
  expect(screen.getByRole('tooltip').textContent).toBe('More options')
})

test('disabled icon buttons cannot be activated', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<TooltipProvider><IconButton icon="trash" label="Delete source" disabled onClick={onClick} /></TooltipProvider>)
  await user.click(screen.getByRole('button', { name: 'Delete source' }))
  expect(onClick).not.toHaveBeenCalled()
})
