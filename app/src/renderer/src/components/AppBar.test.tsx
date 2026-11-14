// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { AppBar } from './AppBar'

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
