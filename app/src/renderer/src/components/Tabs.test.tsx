// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Tabs } from './Tabs'

afterEach(cleanup)

test('Tabs labels its navigation and marks the default tab as pressed', () => {
  render(<Tabs label="Home sections" defaultValue="library" items={[{ value: 'notebooks', label: 'Notebooks' }, { value: 'library', label: 'Library' }]} />)

  expect(screen.getByRole('navigation', { name: 'Home sections' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Library' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: 'Notebooks' }).getAttribute('aria-pressed')).toBe('false')
})

test('Tabs limits hover to fine pointers and inactive tabs, with one tokenized transition', () => {
  render(<Tabs label="Sections" defaultValue="library" items={[{ value: 'notebooks', label: 'Notebooks' }, { value: 'library', label: 'Library' }]} />)

  const tabs = [screen.getByRole('button', { name: 'Notebooks' }), screen.getByRole('button', { name: 'Library' })]
  for (const tab of tabs) {
    expect(tab.className).toContain('fine-hover:not-aria-pressed:bg-hover')
    expect(tab.className).toContain('fine-hover:not-aria-pressed:text-ink')
    expect(tab.className).toContain('transition-tabs')
    expect(tab.className).not.toContain('transition-colors')
    expect(tab.className).not.toContain('transition-transform')
  }
})

test('Tabs reports clicks and Enter and Space activation through onChange', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<Tabs label="Sections" value="notebooks" onChange={onChange} items={[{ value: 'notebooks', label: 'Notebooks' }, { value: 'library', label: 'Library' }]} />)

  const library = screen.getByRole('button', { name: 'Library' })
  await user.click(library)
  expect(onChange).toHaveBeenLastCalledWith('library')
  library.focus()
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenLastCalledWith('library')
  await user.keyboard(' ')
  expect(onChange).toHaveBeenLastCalledWith('library')
})

test('Tabs updates an uncontrolled selection after a click', async () => {
  const user = userEvent.setup()
  render(<Tabs label="Sections" defaultValue="notebooks" items={[{ value: 'notebooks', label: 'Notebooks' }, { value: 'library', label: 'Library' }]} />)

  await user.click(screen.getByRole('button', { name: 'Library' }))
  expect(screen.getByRole('button', { name: 'Library' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: 'Notebooks' }).getAttribute('aria-pressed')).toBe('false')
})
