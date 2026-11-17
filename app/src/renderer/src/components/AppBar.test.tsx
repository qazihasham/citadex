// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { AppBar, QueueButton, QueueControlProvider } from './AppBar'
import { IconButton } from './IconButton'
import { TooltipProvider } from './ui/tooltip'

afterEach(() => {
  cleanup()
  document.documentElement.style.removeProperty('--appbar-bottom')
  vi.unstubAllGlobals()
})

test('App bar publishes its measured bottom and updates it when its size changes', () => {
  let resize: ResizeObserverCallback | undefined
  class ResizeObserverMock {
    constructor(callback: ResizeObserverCallback) { resize = callback }
    observe() {}
    disconnect() {}
    unobserve() {}
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverMock)
  let bottom = 72
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ x: 0, y: 0, top: 0, left: 0, right: 100, bottom, width: 100, height: bottom, toJSON: () => ({}) }))
  const { unmount } = render(<AppBar />)
  expect(document.documentElement.style.getPropertyValue('--appbar-bottom')).toBe('72px')
  bottom = 128
  resize?.([], {} as ResizeObserver)
  expect(document.documentElement.style.getPropertyValue('--appbar-bottom')).toBe('128px')
  unmount()
  expect(document.documentElement.style.getPropertyValue('--appbar-bottom')).toBe('')
})

test('shows Queue before end actions with a count, an accessible name and an open callback', async () => {
  const user = userEvent.setup()
  const onToggleQueue = vi.fn()
  const { container } = render(<TooltipProvider><AppBar queueCount={2} queueOpen onToggleQueue={onToggleQueue} end={<IconButton icon="settings" label="Settings" />} /></TooltipProvider>)

  const queueButton = screen.getByRole('button', { name: 'Queue, 2 Jobs' })
  expect(queueButton.getAttribute('aria-expanded')).toBe('true')
  expect(container.querySelector('.app-bar-end')?.firstElementChild).toBe(queueButton)
  expect(screen.getByText('2').classList.contains('text-ink')).toBe(true)
  expect(screen.getByText('2').classList.contains('text-ink-muted')).toBe(false)
  await user.hover(queueButton)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Queue')
  await user.click(queueButton)
  expect(onToggleQueue).toHaveBeenCalledOnce()
})

test('formats empty, singular and capped Queue counts without resizing the button', () => {
  const { container, rerender } = render(<TooltipProvider><AppBar queueCount={0} onToggleQueue={() => {}} /></TooltipProvider>)
  let queueButton = screen.getByRole('button', { name: 'Queue' })
  expect(queueButton.querySelector('[aria-hidden="true"].rounded-pill')).toBeNull()
  expect(queueButton.classList.contains('size-control-md')).toBe(true)

  rerender(<TooltipProvider><AppBar queueCount={1} onToggleQueue={() => {}} /></TooltipProvider>)
  queueButton = screen.getByRole('button', { name: 'Queue, 1 Job' })
  expect(screen.getByText('1').getAttribute('aria-hidden')).toBe('true')

  rerender(<TooltipProvider><AppBar queueCount={123} onToggleQueue={() => {}} /></TooltipProvider>)
  expect(screen.getByRole('button', { name: 'Queue, 123 Jobs' })).toBe(queueButton)
  expect(screen.getByText('99+')).toBeTruthy()
  expect(container.querySelector('.app-bar-end')?.firstElementChild).toBe(queueButton)
})

test('Queue button toggles through the callback, exposes aria-expanded and aria-controls, and fills with surface-3 while open', async () => {
  const user = userEvent.setup()
  const onToggleQueue = vi.fn()
  const { rerender } = render(<TooltipProvider><AppBar queueOpen={false} onToggleQueue={onToggleQueue} /></TooltipProvider>)
  let button = screen.getByRole('button', { name: 'Queue' })
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(button.getAttribute('aria-controls')).toBe('queue-sheet')
  expect(button.classList.contains('bg-surface-3')).toBe(false)
  expect(button.getAttribute('aria-pressed')).toBeNull()
  rerender(<TooltipProvider><AppBar queueOpen onToggleQueue={onToggleQueue} /></TooltipProvider>)
  button = screen.getByRole('button', { name: 'Queue' })
  expect(button.getAttribute('aria-expanded')).toBe('true')
  expect(button.classList.contains('bg-surface-3')).toBe(true)
  expect(button.classList.contains('text-ink')).toBe(true)
  await user.click(button)
  await user.click(button)
  expect(onToggleQueue).toHaveBeenCalledTimes(2)
})

test('QueueButton reads the shared Queue control, so any screen header can place it', async () => {
  const user = userEvent.setup()
  const onToggle = vi.fn()
  const { rerender } = render(<TooltipProvider><QueueControlProvider value={{ count: 3, open: false, onToggle }}><header><QueueButton /></header></QueueControlProvider></TooltipProvider>)
  const button = screen.getByRole('button', { name: 'Queue, 3 Jobs' })
  expect(button.getAttribute('aria-expanded')).toBe('false')
  await user.click(button)
  expect(onToggle).toHaveBeenCalledOnce()
  rerender(<TooltipProvider><QueueControlProvider value={{ count: 3, open: true, onToggle }}><header><QueueButton /></header></QueueControlProvider></TooltipProvider>)
  expect(screen.getByRole('button', { name: 'Queue, 3 Jobs' }).getAttribute('aria-expanded')).toBe('true')
})

test('QueueButton renders nothing without a Queue control', () => {
  render(<QueueButton />)
  expect(screen.queryByRole('button', { name: /Queue/ })).toBeNull()
})

test('does not show Queue until an open callback is provided', () => {
  render(<AppBar queueCount={3} />)
  expect(screen.queryByRole('button', { name: /Queue/ })).toBeNull()
})
