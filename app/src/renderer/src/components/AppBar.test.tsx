// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { AppBar } from './AppBar'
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
  const onOpenQueue = vi.fn()
  const { container } = render(<TooltipProvider><AppBar queueCount={2} queueOpen onOpenQueue={onOpenQueue} end={<IconButton icon="settings" label="Settings" />} /></TooltipProvider>)

  const queueButton = screen.getByRole('button', { name: 'Queue, 2 Jobs' })
  expect(queueButton.getAttribute('aria-expanded')).toBe('true')
  expect(container.querySelector('.app-bar-end')?.firstElementChild).toBe(queueButton)
  expect(screen.getByText('2').classList.contains('text-ink')).toBe(true)
  expect(screen.getByText('2').classList.contains('text-ink-muted')).toBe(false)
  await user.hover(queueButton)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Queue')
  await user.click(queueButton)
  expect(onOpenQueue).toHaveBeenCalledOnce()
})

test('formats empty, singular and capped Queue counts without resizing the button', () => {
  const { container, rerender } = render(<TooltipProvider><AppBar queueCount={0} onOpenQueue={() => {}} /></TooltipProvider>)
  let queueButton = screen.getByRole('button', { name: 'Queue' })
  expect(queueButton.querySelector('[aria-hidden="true"].rounded-pill')).toBeNull()
  expect(queueButton.classList.contains('h-10') && queueButton.classList.contains('w-10')).toBe(true)

  rerender(<TooltipProvider><AppBar queueCount={1} onOpenQueue={() => {}} /></TooltipProvider>)
  queueButton = screen.getByRole('button', { name: 'Queue, 1 Job' })
  expect(screen.getByText('1').getAttribute('aria-hidden')).toBe('true')

  rerender(<TooltipProvider><AppBar queueCount={123} onOpenQueue={() => {}} /></TooltipProvider>)
  expect(screen.getByRole('button', { name: 'Queue, 123 Jobs' })).toBe(queueButton)
  expect(screen.getByText('99+')).toBeTruthy()
  expect(container.querySelector('.app-bar-end')?.firstElementChild).toBe(queueButton)
})

test('does not show Queue until an open callback is provided', () => {
  render(<AppBar queueCount={3} />)
  expect(screen.queryByRole('button', { name: /Queue/ })).toBeNull()
})
