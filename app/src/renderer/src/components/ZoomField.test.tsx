// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ZoomField } from './ZoomField'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(cleanup)

function setup(value: number | 'fit' = 100, fitPercent = 88) {
  const onChange = vi.fn()
  render(<ZoomField value={value} fitPercent={fitPercent} onChange={onChange} />)
  return { user: userEvent.setup(), onChange }
}

test.each(['45', '45%', ' 4 5 %'])('typing %s and pressing Enter applies 45%', async (input) => {
  const { user, onChange } = setup()
  const field = screen.getByRole('textbox', { name: 'Zoom level' })
  await user.click(field)
  await user.clear(field)
  await user.type(field, input)
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenLastCalledWith(45)
})

test('invalid input and Escape restore the displayed value', async () => {
  const { user, onChange } = setup(75)
  const field = screen.getByRole('textbox', { name: 'Zoom level' })
  await user.click(field)
  await user.clear(field)
  await user.type(field, 'abc')
  await user.keyboard('{Enter}')
  expect((field as HTMLInputElement).value).toBe('75%')
  await user.click(field)
  await user.clear(field)
  await user.type(field, '45')
  await user.keyboard('{Escape}')
  expect((field as HTMLInputElement).value).toBe('75%')
  expect(onChange).not.toHaveBeenCalled()
})

test.each([['1', 25], ['999', 400]])('clamps %s to %i', async (input, expected) => {
  const { user, onChange } = setup()
  const field = screen.getByRole('textbox', { name: 'Zoom level' })
  await user.click(field)
  await user.clear(field)
  await user.type(field, input)
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenLastCalledWith(expected)
})

test('preset menu marks fit width and selects a numeric preset', async () => {
  const { user, onChange } = setup('fit')
  const trigger = screen.getByRole('button', { name: 'Zoom presets' })
  await user.click(trigger)
  expect(screen.getByRole('textbox', { name: 'Zoom level' }).parentElement?.className).toContain('bg-hover')
  expect(trigger.className).toContain('text-ink')
  expect(screen.getByRole('menuitemcheckbox', { name: 'Fit width' }).getAttribute('aria-checked')).toBe('true')
  await user.click(screen.getByRole('menuitemcheckbox', { name: '75%' }))
  expect(onChange).toHaveBeenLastCalledWith(75)
})

test('Alt+ArrowDown opens presets without changing zoom', async () => {
  const { user, onChange } = setup()
  const field = screen.getByRole('textbox', { name: 'Zoom level' })
  await user.click(field)
  fireEvent.keyDown(field, { key: 'ArrowDown', altKey: true })
  expect(screen.getByRole('button', { name: 'Zoom presets' }).getAttribute('aria-expanded')).toBe('true')
  expect(onChange).not.toHaveBeenCalled()
})

test('steps from typed zoom and fit width, and disables buttons at limits', async () => {
  const typed = setup(45)
  await typed.user.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(typed.onChange).toHaveBeenLastCalledWith(50)
  cleanup()
  const fit = setup('fit', 88)
  await fit.user.click(screen.getByRole('button', { name: 'Zoom out' }))
  expect(fit.onChange).toHaveBeenLastCalledWith(75)
  cleanup()
  setup(25)
  expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(true)
  cleanup()
  setup(400)
  expect((screen.getByRole('button', { name: 'Zoom in' }) as HTMLButtonElement).disabled).toBe(true)
})

test('uses a fixed token width regardless of the displayed value', () => {
  const { rerender } = render(<ZoomField value="fit" fitPercent={88} onChange={() => {}} />)
  const field = screen.getByRole('textbox', { name: 'Zoom level' }).parentElement
  expect(field?.className).toContain('w-zoom-field')
  rerender(<ZoomField value={300} fitPercent={88} onChange={() => {}} />)
  expect(screen.getByRole('textbox', { name: 'Zoom level' }).parentElement?.className).toContain('w-zoom-field')
})
