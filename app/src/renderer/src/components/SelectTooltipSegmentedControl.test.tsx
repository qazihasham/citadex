// @vitest-environment jsdom
import { cleanup, render, screen, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { IconButton } from './IconButton'
import { SegmentedControl } from './SegmentedControl'
import { Select } from './Select'
import { Tooltip } from './Tooltip'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('Select labels the native control and reports changes', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<Select label="Language" options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو' }]} defaultValue="en" onChange={onChange} />)
  const select = screen.getByRole('combobox', { name: 'Language' })
  await user.selectOptions(select, 'ur')
  expect(onChange).toHaveBeenCalled()
  expect(select).toHaveProperty('value', 'ur')
})

test('Tooltip waits for hover, opens on focus, and closes on Escape and blur', async () => {
  vi.useFakeTimers()
  render(<Tooltip label="Help"><button type="button">Trigger</button></Tooltip>)
  const trigger = screen.getByRole('button', { name: 'Trigger' })
  fireEvent.mouseEnter(trigger.parentElement!)
  expect(screen.queryByRole('tooltip')).toBeNull()
  await act(async () => { vi.advanceTimersByTime(399) })
  expect(screen.queryByRole('tooltip')).toBeNull()
  await act(async () => { vi.advanceTimersByTime(1) })
  expect(screen.getByRole('tooltip').textContent).toBe('Help')
  fireEvent.mouseLeave(trigger.parentElement!)
  fireEvent.focus(trigger)
  expect(screen.getByRole('tooltip').textContent).toBe('Help')
  fireEvent.keyDown(trigger, { key: 'Escape' })
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.focus(trigger)
  expect(screen.getByRole('tooltip').textContent).toBe('Help')
  fireEvent.blur(trigger, { relatedTarget: document.body })
  expect(screen.queryByRole('tooltip')).toBeNull()
})

test('adjacent Tooltip triggers hand off immediately without entrance motion', async () => {
  vi.useFakeTimers()
  render(<><Tooltip label="First"><button type="button">First trigger</button></Tooltip><Tooltip label="Second"><button type="button">Second trigger</button></Tooltip></>)
  const first = screen.getByRole('button', { name: 'First trigger' })
  const second = screen.getByRole('button', { name: 'Second trigger' })
  fireEvent.mouseEnter(first.parentElement!)
  await act(async () => { vi.advanceTimersByTime(400) })
  expect(screen.getByRole('tooltip').textContent).toBe('First')
  fireEvent.mouseLeave(first.parentElement!)
  fireEvent.mouseEnter(second.parentElement!)
  expect(screen.getByRole('tooltip').textContent).toBe('Second')
  expect(screen.getByRole('tooltip').className).toContain('cx-tip--instant')
})

test('SegmentedControl selects by click and arrow keys', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<SegmentedControl label="Host count" options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }]} value="2" onChange={onChange} />)
  const two = screen.getByRole('button', { name: '2' })
  const three = screen.getByRole('button', { name: '3' })
  await user.click(three)
  expect(onChange).toHaveBeenLastCalledWith('3')
  two.focus()
  await user.keyboard('{ArrowRight}')
  expect(onChange).toHaveBeenLastCalledWith('3')
  expect(document.activeElement).toBe(three)
})

test('disabled segments stay focusable, expose their reason, show it in a Tooltip, and cannot be chosen', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<SegmentedControl label="Host count" options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4', disabled: true, disabledReason: 'This GPU does not have enough memory.' }]} value="2" onChange={onChange} />)
  const four = screen.getByRole('button', { name: '4' })
  expect(four.getAttribute('aria-disabled')).toBe('true')
  expect(four.hasAttribute('disabled')).toBe(false)
  expect(screen.getByText('This GPU does not have enough memory.').className).toContain('cx-sr')
  expect(four.getAttribute('aria-describedby')).toBeTruthy()
  await user.click(four)
  four.focus()
  expect(screen.getByRole('tooltip').textContent).toBe('This GPU does not have enough memory.')
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onChange).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(four)
})

test('IconButton exposes its accessible label in a Tooltip', async () => {
  const user = userEvent.setup()
  render(<IconButton icon="more" label="More options" />)
  const button = screen.getByRole('button', { name: 'More options' })
  expect(button.hasAttribute('title')).toBe(false)
  await user.tab()
  expect(screen.getByRole('tooltip').textContent).toBe('More options')
})
