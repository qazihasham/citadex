// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { TagPicker } from './TagPicker'
import { Button } from './Button'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(cleanup)

function setup(tags = ['Reading list', 'AI', 'HCI'], initialValue = ['HCI']) {
  const onChange = vi.fn()
  const onCreate = vi.fn()
  function Example() {
    const [value, setValue] = useState(initialValue)
    const [allTags, setTags] = useState(tags)
    return <><TagPicker tags={allTags} value={value} onChange={next => { onChange(next); setValue(next) }} onCreate={name => { onCreate(name); setTags(previous => [...previous, name]) }}><Button>Tags</Button></TagPicker><button>Next control</button></>
  }
  render(<Example />)
  return { user: userEvent.setup(), onChange, onCreate }
}

test('filters case-insensitively, sorts ticked tags first and applies changes without closing', async () => {
  const { user, onChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Tags' }))
  expect(document.querySelector('[data-area="tag-picker"]')).not.toBeNull()
  const input = screen.getByRole('combobox', { name: 'Find or create a tag' })
  expect(input.getAttribute('aria-label')).toBe('Find or create a tag')
  expect(screen.queryByText('Find or create a tag', { selector: 'label' })).toBeNull()
  expect(input.className).toMatch(/\bmenu-row\b/)
  expect(input.className).toMatch(/\btext-menu\b/)
  expect(input.classList.contains('bg-bg-well')).toBe(true)
  expect(input.className).toMatch(/\brounded-menu-row\b/)
  expect(document.activeElement).toBe(input)
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['HCI', 'AI', 'Reading list'])
  expect(document.querySelector('[data-slot="popover-content"]')?.className).toContain('menu-surface')
  expect(document.querySelector('[data-slot="popover-content"]')?.querySelector('.menu-separator')).not.toBeNull()
  expect(screen.getByRole('option', { name: 'HCI' }).className).toContain('menu-row')
  expect(screen.getByRole('option', { name: 'HCI' }).className).not.toMatch(/(?:^|\s)(?:bg-hover|hover:bg-hover|fine-hover:bg-hover|focus:bg-hover)(?:\s|$)/)
  expect(screen.getByRole('option', { name: 'HCI' }).getAttribute('data-active')).toBe('true')
  expect(screen.getByRole('option', { name: 'HCI' }).className).not.toMatch(/\b(?:min-h-11|text-label|p-2|min-w-60)\b/)
  await user.type(input, 'ai')
  expect(screen.queryByRole('option', { name: 'HCI' })).toBeNull()
  expect(screen.queryByRole('option', { name: /Create/ })).toBeNull()
  await user.click(screen.getByRole('option', { name: 'AI', selected: false }))
  expect(onChange).toHaveBeenLastCalledWith(['HCI', 'AI'])
  expect(screen.getByRole('option', { name: 'AI', selected: true })).toBeDefined()
  expect(screen.getByRole('status').textContent).toBe('Tagged AI')
  await user.click(screen.getByRole('option', { name: 'AI' }))
  expect(onChange).toHaveBeenLastCalledWith(['HCI'])
  expect(screen.getByRole('status').textContent).toBe('Removed AI')
  expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe('true')
})

test('Space edits the middle of the query and ticks an existing match at its end', async () => {
  const { user, onChange } = setup(['Reading list'], [])
  await user.click(screen.getByRole('button', { name: 'Tags' }))
  const input = screen.getByRole('combobox') as HTMLInputElement
  await user.type(input, 'Reading')
  input.setSelectionRange(3, 3)
  await user.keyboard(' ')
  expect(input.value).toBe('Rea ding')
  expect(onChange).not.toHaveBeenCalled()
  await user.clear(input)
  await user.type(input, 'Reading')
  await user.keyboard(' ')
  expect(input.value).toBe('Reading')
  expect(onChange).toHaveBeenLastCalledWith(['Reading list'])
})

test('clicking Create applies the new tag, and whitespace alone never creates', async () => {
  const { user, onChange, onCreate } = setup(['  HCI  ', 'hci', 'AI'], [])
  await user.click(screen.getByRole('button', { name: 'Tags' }))
  const input = screen.getByRole('combobox')
  expect(screen.getAllByRole('option')).toHaveLength(2)
  await user.paste('   ')
  expect(screen.queryByRole('option', { name: /Create/ })).toBeNull()
  await user.clear(input)
  await user.type(input, 'CG')
  await user.click(screen.getByRole('option', { name: 'Create “CG”' }))
  expect(onCreate).toHaveBeenCalledExactlyOnceWith('CG')
  expect(onChange).toHaveBeenLastCalledWith(['CG'])
  expect(document.activeElement).toBe(input)
})

test.each(['Escape', 'Tab', 'Shift+Tab'] as const)('%s closes the picker with the expected focus', async method => {
  const { user, onChange, onCreate } = setup()
  const trigger = screen.getByRole('button', { name: 'Tags' })
  await user.click(trigger)
  await user.type(screen.getByRole('combobox'), 'draft')
  if (method === 'Escape') await user.keyboard('{Escape}')
  else await user.tab({ shift: method === 'Shift+Tab' })
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(document.activeElement).toBe(method === 'Tab' ? screen.getByRole('button', { name: 'Next control' }) : trigger)
  expect(onChange).not.toHaveBeenCalled()
  expect(onCreate).not.toHaveBeenCalled()
  await user.click(trigger)
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('')
})

test('arrows, Home, End, Space and Enter act on the active tag while focus stays in the input', async () => {
  const { user, onChange, onCreate } = setup()
  await user.click(screen.getByRole('button', { name: 'Tags' }))
  const input = screen.getByRole('combobox')
  const expectActive = (name: string) => expect(input.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name }).id)
  expectActive('HCI')
  await user.keyboard('{ArrowDown}')
  expectActive('AI')
  await user.keyboard(' ')
  expect(onChange).toHaveBeenLastCalledWith(['HCI', 'AI'])
  expectActive('AI')
  await user.keyboard('{End}')
  expectActive('Reading list')
  await user.keyboard('{Home}')
  expectActive('AI')
  await user.keyboard('{ArrowUp}')
  expectActive('Reading list')
  await user.type(input, 'Re')
  expectActive('Reading list')
  await user.keyboard('{End}')
  expectActive('Create “Re”')
  await user.keyboard('{Enter}')
  expect(onCreate).toHaveBeenCalledExactlyOnceWith('Re')
  expect(onChange).toHaveBeenLastCalledWith(['HCI', 'AI', 'Re'])
  expect(document.activeElement).toBe(input)
})

test('an empty picker creates and ticks a trimmed multiword tag with Enter', async () => {
  const { user, onCreate, onChange } = setup([], [])
  await user.click(screen.getByRole('button', { name: 'Tags' }))
  expect(screen.getByText('No tags yet. Type to create one.').classList.contains('py-2')).toBe(true)
  const input = screen.getByRole('combobox')
  await user.type(input, '  Research methods  ')
  expect(screen.getByRole('option', { name: 'Create “Research methods”' })).toBeDefined()
  await user.keyboard('{Enter}')
  expect(onCreate).toHaveBeenCalledExactlyOnceWith('Research methods')
  expect(onChange).toHaveBeenLastCalledWith(['Research methods'])
  expect(screen.getByRole('option', { name: 'Research methods', selected: true })).toBeDefined()
  expect(screen.getByRole('status').textContent).toBe('Tagged Research methods')
  await user.paste('RESEARCH METHODS')
  expect(screen.queryByRole('option', { name: /Create/ })).toBeNull()
  await user.keyboard('{Enter}')
  expect(onCreate).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenLastCalledWith([])
})
