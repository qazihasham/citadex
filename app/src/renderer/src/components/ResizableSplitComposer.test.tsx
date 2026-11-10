// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Composer } from './Composer'
import { Panel } from './Panel'
import { ResizableSplit } from './ResizableSplit'
import { TooltipProvider } from './ui/tooltip'

let stackMedia: EventTarget & { matches: boolean; media: string }

beforeEach(() => {
  document.documentElement.style.setProperty('--breakpoint-panel-stack', '900px')
  stackMedia = Object.assign(new EventTarget(), { matches: false, media: '(width < 900px)' })
  vi.stubGlobal('matchMedia', vi.fn(() => stackMedia))
  vi.stubGlobal('ResizeObserver', class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  const rectFor = (element: HTMLElement) => {
    if (element.hasAttribute('data-panel')) return new DOMRect(0, element.id === 'top' ? 0 : 342, 360, element.id === 'top' ? 330 : 270)
    if (element.hasAttribute('data-separator')) return new DOMRect(0, 330, 360, 12)
    return new DOMRect(0, 0, 360, 612)
  }
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return rectFor(this) })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return rectFor(this).height })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return rectFor(this).width })
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return rectFor(this).top })
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return rectFor(this).left })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.style.removeProperty('--breakpoint-panel-stack')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('renders each section once and switches to stacked sections below the CSS breakpoint', () => {
  render(<ResizableSplit storageKey="responsive-split" top={<div>Source list</div>} bottom={<div>Chat list</div>} />)
  expect(screen.getAllByText('Source list')).toHaveLength(1)
  expect(screen.getAllByText('Chat list')).toHaveLength(1)
  expect(screen.getByRole('separator', { name: 'Resize Sources and Chats' })).toBeDefined()
  expect(window.matchMedia).toHaveBeenCalledWith('(width < 900px)')

  act(() => {
    stackMedia.matches = true
    stackMedia.dispatchEvent(new Event('change'))
  })
  expect(screen.queryByRole('separator')).toBeNull()
  expect(screen.getAllByText('Source list')).toHaveLength(1)
  expect(screen.getAllByText('Chat list')).toHaveLength(1)
})

test('keyboard resizing changes the top share and restores the saved size after remount', async () => {
  const user = userEvent.setup()
  const renderSplit = () => render(<Panel title="Sources"><ResizableSplit storageKey="notebook-sources" top={<div>Source list</div>} bottom={<div>Chat list</div>} /></Panel>)
  const first = renderSplit()
  const separator = screen.getByRole('separator', { name: 'Resize Sources and Chats' })

  expect(separator.getAttribute('aria-valuenow')).toBe('55')
  await user.click(separator)
  await user.keyboard('{ArrowDown}')
  expect(separator.getAttribute('aria-valuenow')).toBe('60')
  first.unmount()

  renderSplit()
  expect(screen.getByRole('separator', { name: 'Resize Sources and Chats' }).getAttribute('aria-valuenow')).toBe('60')
})

test('Sources and Chats follows small pointer moves and saves its split once after release', async () => {
  const user = userEvent.setup()
  render(<ResizableSplit storageKey="drag-split" top={<div>Source list</div>} bottom={<div>Chat list</div>} />)
  const separator = screen.getByRole('separator', { name: 'Resize Sources and Chats' })
  const writes = vi.spyOn(Storage.prototype, 'setItem')
  await user.pointer({ keys: '[MouseLeft>]', target: separator, coords: { clientX: 180, clientY: 336 } })
  await user.pointer({ target: separator, coords: { clientX: 180, clientY: 342 } })
  expect(separator.getAttribute('aria-valuenow')).toBe('56')
  await user.pointer({ target: separator, coords: { clientX: 180, clientY: 360 } })
  expect(separator.getAttribute('aria-valuenow')).toBe('59')
  expect(writes).not.toHaveBeenCalled()
  await user.pointer({ keys: '[/MouseLeft]', target: separator, coords: { clientX: 180, clientY: 360 } })
  expect(writes.mock.calls).toEqual([['drag-split', JSON.stringify({ top: 59, bottom: 41 })]])
})

test('fills a height-constrained Panel and resizes and restores its split', async () => {
  const user = userEvent.setup()
  render(<div className="h-96"><Panel title="Sources"><ResizableSplit storageKey="panel-height-split" top={<div>Source list</div>} bottom={<div>Chat list</div>} /></Panel></div>)
  const panel = screen.getByRole('region', { name: 'Sources' })
  const separator = screen.getByRole('separator', { name: 'Resize Sources and Chats' })
  const group = separator.parentElement!
  const split = group.parentElement!
  const body = split.parentElement!

  expect(group.style.overflow).toBe('visible')
  for (const className of ['h-full', 'min-h-0', 'flex', 'flex-col']) expect(panel.classList.contains(className)).toBe(true)
  for (const className of ['min-h-0', 'flex-1', 'flex', 'flex-col', 'overflow-auto']) expect(body.classList.contains(className)).toBe(true)
  for (const className of ['min-h-0', 'flex-1', 'flex', 'flex-col']) expect(split.classList.contains(className)).toBe(true)
  for (const className of ['h-full', 'min-h-0', 'flex-1', 'flex', 'flex-col']) expect(group.classList.contains(className)).toBe(true)

  await user.tab()
  expect(document.activeElement).toBe(separator)
  expect(separator.getAttribute('aria-valuenow')).toBe('55')
  await user.keyboard('{ArrowDown}')
  expect(separator.getAttribute('aria-valuenow')).toBe('60')
  await user.keyboard('{Enter}')
  expect(separator.getAttribute('aria-valuenow')).toBe('55')
  await user.keyboard('{ArrowDown}')
  expect(separator.getAttribute('aria-valuenow')).toBe('60')
  fireEvent.doubleClick(separator, { clientX: 180, clientY: 336 })
  expect(separator.getAttribute('aria-valuenow')).toBe('55')
})

test('Home and End respect the minimum percentage of both sections', async () => {
  const user = userEvent.setup()
  render(<ResizableSplit storageKey="split-limits" top={<div>Source list</div>} bottom={<div>Chat list</div>} />)
  const separator = screen.getByRole('separator', { name: 'Resize Sources and Chats' })
  expect(separator.getAttribute('aria-valuemin')).toBe('20')
  expect(separator.getAttribute('aria-valuemax')).toBe('80')
  await user.tab()
  await user.keyboard('{Home}')
  expect(separator.getAttribute('aria-valuenow')).toBe('20')
  await user.keyboard('{End}')
  expect(separator.getAttribute('aria-valuenow')).toBe('80')
})

test('Enter restores the split default size', async () => {
  const user = userEvent.setup()
  render(<Panel title="Sources"><ResizableSplit defaultSize={65} storageKey="restore-split" top={<div>Source list</div>} bottom={<div>Chat list</div>} /></Panel>)
  const separator = screen.getByRole('separator', { name: 'Resize Sources and Chats' })
  await user.click(separator)
  await user.keyboard('{ArrowUp}')
  expect(separator.getAttribute('aria-valuenow')).toBe('60')
  await user.keyboard('{Enter}')
  expect(separator.getAttribute('aria-valuenow')).toBe('65')
})

test('double-click restores the configured default size', async () => {
  const user = userEvent.setup()
  render(<ResizableSplit defaultSize={65} storageKey="double-click-split" top={<div>Source list</div>} bottom={<div>Chat list</div>} />)
  const separator = screen.getByRole('separator', { name: 'Resize Sources and Chats' })
  await user.tab()
  await user.keyboard('{ArrowDown}')
  expect(separator.getAttribute('aria-valuenow')).toBe('70')
  fireEvent.doubleClick(separator, { clientX: 180, clientY: 336 })
  expect(separator.getAttribute('aria-valuenow')).toBe('65')
})

test('Composer sends typed text on Enter and clears after sending', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  render(<TooltipProvider><Composer placeholder="Ask a question" onSend={onSend} /></TooltipProvider>)
  const input = screen.getByRole('textbox', { name: 'Ask a question' })
  await user.type(input, '  What is cognition?  {enter}')
  expect(onSend).toHaveBeenCalledWith('What is cognition?')
  expect((input as HTMLTextAreaElement).value).toBe('')
})

test('Composer sends from its button, ignores Shift+Enter and blocks empty sends', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  render(<TooltipProvider><Composer onSend={onSend} /></TooltipProvider>)
  const input = screen.getByRole('textbox', { name: 'Ask a question or create something' })
  const send = screen.getByRole('button', { name: 'Send' })
  expect(send.hasAttribute('disabled')).toBe(true)
  await user.click(send)
  expect(onSend).not.toHaveBeenCalled()

  await user.type(input, 'Explain this source')
  await user.keyboard('{Shift>}{Enter}{/Shift}')
  expect(onSend).not.toHaveBeenCalled()
  expect((input as HTMLTextAreaElement).value).toBe('Explain this source\n')
  await user.click(send)
  expect(onSend).toHaveBeenCalledWith('Explain this source')
})
