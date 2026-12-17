// @vitest-environment jsdom
import { cleanup, render, screen, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { IconButton } from './IconButton'
import { SegmentedControl } from './SegmentedControl'
import { Select } from './Select'
import { Tooltip } from './Tooltip'
import { TooltipProvider } from './ui/tooltip'

const renderWithTooltipProvider = (ui: React.ReactNode) => render(<TooltipProvider>{ui}</TooltipProvider>)

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('Select labels its trigger and reports the chosen option', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<Select label="Language" options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو' }]} defaultValue="en" onChange={onChange} />)
  const select = screen.getByRole('combobox', { name: 'Language' })
  expect(select.className).toContain('field-control')
  expect(screen.getByText('Language').className).toContain('field-label')
  expect(select.className).not.toMatch(/(?:^|\s)(?:min-h-13|text-body|px-4)(?:\s|$)/)
  await user.click(select)
  expect(screen.getByRole('listbox').className).toContain('menu-surface')
  expect(screen.getAllByRole('option')[0].className).toContain('menu-row')
  expect(screen.getAllByRole('option')[0].className).not.toMatch(/(?:^|\s)(?:bg-hover|hover:bg-hover|focus:bg-hover)(?:\s|$)/)
  expect(screen.getAllByRole('option')[0].className).not.toMatch(/\b(?:min-h-11|text-label|p-2|min-w-60)\b/)
  await user.click(screen.getAllByRole('option')[1])
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ target: expect.objectContaining({ value: 'ur' }) }))
  expect(screen.getByRole('combobox', { name: 'Language' }).textContent).toBeTruthy()
})

test('Select trigger uses a calm focus border and keeps the danger border when invalid', () => {
  const { rerender } = render(<Select label="Language" options={[{ value: 'en', label: 'English' }]} />)
  const trigger = screen.getByRole('combobox', { name: 'Language' })
  trigger.focus()
  expect(document.activeElement).toBe(trigger)
  expect(trigger.className).not.toContain('focus-ring')
  expect(trigger.className).toContain('focus-visible:border-accent')
  expect(trigger.className).toContain('outline-none')

  rerender(<Select label="Language" error="Choose a language." options={[{ value: 'en', label: 'English' }]} />)
  const invalidTrigger = screen.getByRole('combobox', { name: 'Language' })
  expect(invalidTrigger.className).toContain('aria-invalid:border-danger')
  expect(invalidTrigger.className).toContain('focus-visible:aria-invalid:border-danger')
})

test('Select renders its value inside a truncating element', () => {
  render(<Select label="Language" options={[{ value: 'en', label: 'English' }]} defaultValue="en" />)
  const value = document.querySelector('[data-slot="select-value"]')
  expect(value?.querySelector('.truncate')?.textContent).toBe('English')
})

test('Select returns focus to its trigger when dismissed', async () => {
  const user = userEvent.setup()
  render(<Select label="Language" options={[{ value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} defaultValue="en" />)
  const trigger = screen.getByRole('combobox', { name: 'Language' })
  await user.click(trigger)
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)
})

test('Tooltip waits for the first hover and renders in a portal', async () => {
  vi.useFakeTimers()
  renderWithTooltipProvider(<Tooltip label="Help"><button type="button">Trigger</button></Tooltip>)
  const trigger = screen.getByRole('button', { name: 'Trigger' })
  fireEvent.pointerMove(trigger, { pointerType: 'mouse' })
  expect(screen.queryByRole('tooltip')).toBeNull()
  await act(async () => { vi.advanceTimersByTime(399) })
  expect(screen.queryByRole('tooltip')).toBeNull()
  await act(async () => { vi.advanceTimersByTime(1) })
  expect(screen.getByRole('tooltip').textContent).toBe('Help')
  expect(screen.getByRole('tooltip').closest('[data-radix-popper-content-wrapper]')).not.toBeNull()
})

test('SegmentedControl shows its label by default and can hide it while keeping its accessible name', () => {
  const options = [{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]
  const { rerender } = render(<SegmentedControl label="Notebook view" options={options} />)
  expect(screen.getByText('Notebook view')).toBeDefined()
  expect(screen.getByRole('group', { name: 'Notebook view' })).toBeDefined()

  rerender(<SegmentedControl label="Notebook view" labelHidden options={options} />)
  expect(screen.queryByText('Notebook view')).toBeNull()
  expect(screen.getByRole('group', { name: 'Notebook view' })).toBeDefined()

  rerender(<SegmentedControl label="Number of Hosts" labelHidden options={options} />)
  expect(screen.queryByText('Number of Hosts')).toBeNull()
  expect(screen.getByRole('group', { name: 'Number of Hosts' })).toBeDefined()
})

test('SegmentedControl segments size to their content and never wrap', () => {
  render(<SegmentedControl label="Length" options={[{ value: 'a', label: 'Explain a slide deck' }, { value: 'b', label: '10 min' }]} value="b" />)
  for (const segment of screen.getAllByRole('button')) {
    expect(segment.className).toContain('whitespace-nowrap')
    expect(segment.className).toContain('shrink-0')
    expect(segment.className).not.toMatch(/(?:^|\s)flex-1(?:\s|$)/)
  }
})

test('SegmentedControl selects by click and arrow keys', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<SegmentedControl label="Host count" options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }]} value="2" onChange={onChange} />)
  expect(screen.getByText('Host count').className).toContain('field-label')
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
  renderWithTooltipProvider(<SegmentedControl label="Host count" options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4', disabled: true, disabledReason: 'This GPU does not have enough memory.' }]} value="2" onChange={onChange} />)
  const four = screen.getByRole('button', { name: '4' })
  expect(four.getAttribute('aria-disabled')).toBe('true')
  expect(four.hasAttribute('disabled')).toBe(false)
  expect(screen.getByText('This GPU does not have enough memory.').className).toContain('sr-only')
  expect(four.getAttribute('aria-describedby')).toBeTruthy()
  await user.tab()
  await user.tab()
  await user.tab()
  expect(screen.getByRole('tooltip').textContent).toBe('This GPU does not have enough memory.')
  onChange.mockClear()
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onChange).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(four)
})

test('IconButton exposes its accessible label in a Tooltip', async () => {
  const user = userEvent.setup()
  renderWithTooltipProvider(<IconButton icon="more" label="More options" context="Library" />)
  const button = screen.getByRole('button', { name: 'More options for Library' })
  expect(button.hasAttribute('title')).toBe(false)
  await user.tab()
  expect(screen.getByRole('tooltip').textContent).toBe('More options')
})

test('Select gives both target and currentTarget readers the chosen value, and its list does not scroll sideways', async () => {
  const user = userEvent.setup()
  let viaTarget = ''
  let viaCurrentTarget = ''
  render(<Select label="Language" options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'Urdu' }]} defaultValue="en" onChange={event => { viaTarget = event.target.value; viaCurrentTarget = event.currentTarget.value }} />)
  await user.click(screen.getByRole('combobox', { name: 'Language' }))
  const content = document.querySelector('[data-slot="select-content"]') as HTMLElement
  expect(content.className).not.toMatch(/overflow-(?:x-)?(?:auto|scroll)|overflow-y-auto/)
  await user.click(screen.getAllByRole('option')[1])
  expect(viaTarget).toBe('ur')
  expect(viaCurrentTarget).toBe('ur')
})
