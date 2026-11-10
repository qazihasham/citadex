// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ResizableSplit } from './ResizableSplit'

let stackMedia: EventTarget & { matches: boolean; media: string }
let flushResizes: () => void
let groupWidth: number

beforeEach(() => {
  groupWidth = 1920
  document.documentElement.style.fontSize = '16px'
  for (const [token, value] of Object.entries({ '--breakpoint-panel-stack': '900px', '--panel-min': '280px', '--panel-w': '360px', '--panel-max': '560px', '--panel-rail': '56px', '--space-4': '16px', '--conversation-min': '30rem' })) document.documentElement.style.setProperty(token, value)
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
    const panels = [...document.querySelectorAll<HTMLElement>('[data-panel]')]
    const fixedWidth = panels.reduce((sum, panel) => sum + (panel.style.flexGrow ? 0 : parseFloat(panel.style.flexBasis) || 0), 0)
    const totalGrow = panels.reduce((sum, panel) => sum + Number(panel.style.flexGrow), 0)
    const panelWidth = (panel: HTMLElement | null) => panel?.style.flexGrow ? Number(panel.style.flexGrow) / totalGrow * (groupWidth - 32 - fixedWidth) : parseFloat(panel?.style.flexBasis ?? '') || 360
    const sourcesWidth = panelWidth(document.getElementById('sources'))
    const studioWidth = panelWidth(document.getElementById('studio'))
    if (element.hasAttribute('data-panel')) {
      const width = panelWidth(element)
      return new DOMRect(element.id === 'sources' ? 0 : element.id === 'studio' ? groupWidth - width : sourcesWidth + 16, 0, width, 600)
    }
    if (element.hasAttribute('data-separator')) return new DOMRect(element.getAttribute('aria-label') === 'Resize Sources panel' ? sourcesWidth : groupWidth - studioWidth - 16, 0, 16, 600)
    return new DOMRect(0, 0, groupWidth, 600)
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

test.each(['Sources', 'Studio'])('%s follows small pointer moves and saves its width once after release', async name => {
  const user = userEvent.setup()
  render(split())
  const sources = screen.getByRole('separator', { name: `Resize ${name} panel` })
  const start = sources.getBoundingClientRect().left + 8
  const direction = name === 'Sources' ? 1 : -1
  const storageKey = `side-panels.${name === 'Sources' ? 'left' : 'right'}`
  const writes = vi.spyOn(Storage.prototype, 'setItem')
  const initialShare = Number(sources.getAttribute('aria-valuenow'))
  await user.pointer({ keys: '[MouseLeft>]', target: sources, coords: { clientX: start, clientY: 300 } })
  await user.pointer({ target: sources, coords: { clientX: start + direction * 8, clientY: 300 } })
  flushResizes()
  const afterFirstMove = Number(sources.getAttribute('aria-valuenow'))
  expect(afterFirstMove).not.toBe(initialShare)
  await user.pointer({ target: sources, coords: { clientX: start + direction * 16, clientY: 300 } })
  flushResizes()
  expect(Number(sources.getAttribute('aria-valuenow'))).not.toBe(afterFirstMove)
  expect(writes).not.toHaveBeenCalled()
  await user.pointer({ keys: '[/MouseLeft]', target: sources, coords: { clientX: start + direction * 16, clientY: 300 } })
  expect(writes.mock.calls).toEqual([[storageKey, '376']])
})

test.each([16, 20])('keeps the conversation at its 30rem minimum with a %s pixel root font', async fontSize => {
  groupWidth = 1200
  document.documentElement.style.fontSize = `${fontSize}px`
  const user = userEvent.setup()
  render(split())
  const conversation = screen.getByText('Chat column').closest('[data-panel]')!
  for (const [name, delta] of [['Sources', 200], ['Studio', -200]] as const) {
    const handle = screen.getByRole('separator', { name: `Resize ${name} panel` })
    const start = handle.getBoundingClientRect().left + 8
    await user.pointer({ keys: '[MouseLeft>]', target: handle, coords: { clientX: start, clientY: 300 } })
    await user.pointer({ target: handle, coords: { clientX: start + delta, clientY: 300 } })
    expect(conversation.getBoundingClientRect().width).toBeGreaterThanOrEqual(fontSize * 30 - 0.01)
    await user.pointer({ keys: '[/MouseLeft]', target: handle })
  }
})

test.each(['Sources', 'Studio'])('%s drags from 280 to 560 pixels and back without sticking at either bound', async name => {
  const user = userEvent.setup()
  const view = render(split())
  const handle = screen.getByRole('separator', { name: `Resize ${name} panel` })
  const start = handle.getBoundingClientRect().left + 8
  const direction = name === 'Sources' ? 1 : -1
  const side = name === 'Sources' ? 'left' : 'right'
  const panel = screen.getByText(`${name} panel`).closest('[data-panel]')!
  await user.pointer({ keys: '[MouseLeft>]', target: handle, coords: { clientX: start, clientY: 300 } })
  for (const [delta, expected] of [[-100, 280], [-40, 320], [100, 460], [240, 560], [120, 480], [-100, 280]]) {
    await user.pointer({ target: handle, coords: { clientX: start + direction * delta, clientY: 300 } })
    flushResizes()
    view.rerender(split())
    expect(panel.getBoundingClientRect().width).toBeCloseTo(expected, 1)
  }
  await user.pointer({ keys: '[/MouseLeft]', target: handle })
  expect(localStorage.getItem(`side-panels.${side}`)).toBe('280')
})

test('Enter restores the focused side panel default and remembers it', async () => {
  localStorage.setItem('side-panels.left', '424')
  localStorage.setItem('side-panels.right', '408')
  const user = userEvent.setup()
  render(split())
  await user.tab()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('360 pixels')
  expect(localStorage.getItem('side-panels.left')).toBe('360')
  expect(localStorage.getItem('side-panels.right')).toBe('408')
  await user.tab()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('360 pixels')
  expect(localStorage.getItem('side-panels.right')).toBe('360')
})

test('clamps saved side panel widths to their token bounds and remembers them after remount', () => {
  localStorage.setItem('side-panels.left', '900')
  localStorage.setItem('side-panels.right', '100')
  const first = render(split())
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('560 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('280 pixels')
  first.unmount()
  render(split())
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('560 pixels')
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
