// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { TruncatedText } from './TruncatedText'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('renders one-line text with anywhere wrapping and truncation', () => {
  const { container } = render(<TruncatedText text="LongUnbrokenName" lines={1} />)
  const text = container.querySelector('span')
  expect(text?.textContent).toBe('LongUnbrokenName')
  expect(text?.className).toContain('truncate')
  expect(text?.className).toContain('wrap-anywhere')
  expect(text?.hasAttribute('title')).toBe(false)
})

test('renders two-line text with anywhere wrapping and line clamping', () => {
  const { container } = render(<TruncatedText text="LongUnbrokenName" lines={2} />)
  const text = container.querySelector('span')
  expect(text?.className).toContain('line-clamp-2')
  expect(text?.className).toContain('wrap-anywhere')
})

test('shows the full text in a Tooltip only when its rendered text is cut', async () => {
  vi.useFakeTimers()
  const { container, rerender } = render(<TruncatedText text="LongUnbrokenName" />)
  const text = container.querySelector('span')!
  vi.spyOn(text, 'scrollWidth', 'get').mockReturnValue(240)
  vi.spyOn(text, 'clientWidth', 'get').mockReturnValue(100)
  fireEvent.pointerEnter(text)
  fireEvent.pointerMove(text, { pointerType: 'mouse' })
  await act(async () => { vi.advanceTimersByTime(400) })
  expect(screen.getByRole('tooltip').textContent).toBe('LongUnbrokenName')
  expect(screen.getByRole('tooltip').className).toContain('wrap-anywhere')

  rerender(<TruncatedText text="Fits" />)
  const fits = container.querySelector('span')!
  vi.spyOn(fits, 'scrollWidth', 'get').mockReturnValue(40)
  vi.spyOn(fits, 'clientWidth', 'get').mockReturnValue(100)
  fireEvent.pointerEnter(fits)
  fireEvent.pointerMove(fits, { pointerType: 'mouse' })
  await act(async () => { vi.advanceTimersByTime(400) })
  expect(screen.queryByRole('tooltip')).toBeNull()
})

test('shows a two-line Tooltip when height exceeds the rendered area', () => {
  const { container } = render(<TruncatedText text="Long name" lines={2} />)
  const text = container.querySelector('span')!
  vi.spyOn(text, 'scrollHeight', 'get').mockReturnValue(60)
  vi.spyOn(text, 'clientHeight', 'get').mockReturnValue(40)
  fireEvent.focus(text)
  expect(screen.getByRole('tooltip').textContent).toBe('Long name')
})
