// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ResizableSplit } from './ResizableSplit'

let stackMedia: EventTarget & { matches: boolean; media: string }
let flushResizes: () => void

beforeEach(() => {
  for (const [token, value] of Object.entries({ '--breakpoint-panel-stack': '900px', '--panel-min': '280px', '--panel-w': '360px', '--panel-max': '440px', '--panel-rail': '56px', '--space-4': '16px' })) document.documentElement.style.setProperty(token, value)
  stackMedia = Object.assign(new EventTarget(), { matches: false, media: '(width < 900px)' })
  vi.stubGlobal('matchMedia', vi.fn(() => stackMedia))
  const observers: Array<{ callback: ResizeObserverCallback; targets: Set<Element>; observer: ResizeObserver }> = []
  vi.stubGlobal('ResizeObserver', class implements ResizeObserver {
    targets = new Set<Element>()
    constructor(callback: ResizeObserverCallback) { observers.push({ callback, targets: this.targets, observer: this }) }
    observe(target: Element) { this.targets.add(target) }
    unobserve(target: Element) { this.targets.delete(target) }
    disconnect() { this.targets.clear() }
  })
  flushResizes = () => act(() => {
    for (const { callback, targets, observer } of observers) callback([...targets].map(target => {
      const contentRect = target.getBoundingClientRect()
      const boxSize = [{ inlineSize: contentRect.width, blockSize: contentRect.height }]
      return { target, contentRect, borderBoxSize: boxSize, contentBoxSize: boxSize, devicePixelContentBoxSize: boxSize }
    }), observer)
  })
  const rectFor = (element: HTMLElement) => {
    if (element.hasAttribute('data-panel')) {
      const width = element.style.flexGrow ? Number(element.style.flexGrow) * 1168 / 100 : parseFloat(element.style.flexBasis) || 448
      return new DOMRect(element.id === 'sources' ? 0 : element.id === 'studio' ? 1200 - width : 376, 0, width, 600)
    }
    if (element.hasAttribute('data-separator')) return new DOMRect(element.getAttribute('aria-label') === 'Resize Sources panel' ? 360 : 824, 0, 16, 600)
    return new DOMRect(0, 0, 1200, 600)
  }
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return rectFor(this) })
  for (const [property, dimension] of [['offsetWidth', 'width'], ['offsetHeight', 'height'], ['offsetLeft', 'left'], ['offsetTop', 'top']] as const) {
    vi.spyOn(HTMLElement.prototype, property, 'get').mockImplementation(function (this: HTMLElement) { return rectFor(this)[dimension] })
  }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.removeAttribute('style')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const split = (rightCollapsed = false) => <ResizableSplit orientation="horizontal" storageKey="side-panels" left={<div>Sources panel</div>} right={<div>Studio panel</div>} rightCollapsed={rightCollapsed}><div>Chat column</div></ResizableSplit>

test('clamps saved side panel widths to their token bounds and remembers them after remount', () => {
  localStorage.setItem('side-panels.left', '900')
  localStorage.setItem('side-panels.right', '100')
  const first = render(split())
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('440 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('280 pixels')
  first.unmount()
  render(split())
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('440 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('280 pixels')
})

test('vertical separators move independently in 16 pixel keyboard steps and remember the result', async () => {
  const user = userEvent.setup()
  const first = render(split())
  const sources = screen.getByRole('separator', { name: 'Resize Sources panel' })
  const studio = screen.getByRole('separator', { name: 'Resize Studio panel' })
  expect(sources.getAttribute('aria-orientation')).toBe('vertical')
  expect(studio.getAttribute('aria-orientation')).toBe('vertical')
  await user.tab()
  expect(document.activeElement).toBe(sources)
  await user.keyboard('{ArrowRight}')
  flushResizes()
  expect(sources.getAttribute('aria-valuetext')).toBe('376 pixels')
  expect(studio.getAttribute('aria-valuetext')).toBe('360 pixels')
  await user.tab()
  expect(document.activeElement).toBe(studio)
  await user.keyboard('{ArrowLeft}')
  flushResizes()
  expect(studio.getAttribute('aria-valuetext')).toBe('376 pixels')
  expect(sources.getAttribute('aria-valuetext')).toBe('376 pixels')
  await user.keyboard('{ArrowRight}')
  flushResizes()
  expect(studio.getAttribute('aria-valuetext')).toBe('360 pixels')
  first.unmount()
  render(split())
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('376 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('360 pixels')
})

test('double-click resets only the chosen panel to 360 pixels and remembers the reset', () => {
  localStorage.setItem('side-panels.left', '424')
  localStorage.setItem('side-panels.right', '408')
  const first = render(split())
  fireEvent.doubleClick(screen.getByRole('separator', { name: 'Resize Studio panel' }))
  flushResizes()
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('360 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('424 pixels')
  fireEvent.doubleClick(screen.getByRole('separator', { name: 'Resize Sources panel' }))
  flushResizes()
  first.unmount()
  render(split())
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('360 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('360 pixels')
})

test('Studio keeps its chosen width through a rail and a stacked viewport', () => {
  localStorage.setItem('side-panels.right', '408')
  const view = render(split())
  view.rerender(split(true))
  flushResizes()
  expect(screen.queryByRole('separator', { name: 'Resize Studio panel' })).toBeNull()
  view.rerender(split())
  flushResizes()
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('408 pixels')
  act(() => { stackMedia.matches = true; stackMedia.dispatchEvent(new Event('change')) })
  expect(screen.queryByRole('separator')).toBeNull()
  expect(screen.getByText('Chat column').compareDocumentPosition(screen.getByText('Sources panel')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  act(() => { stackMedia.matches = false; stackMedia.dispatchEvent(new Event('change')) })
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('408 pixels')
})
