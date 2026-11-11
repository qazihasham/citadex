// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { LibraryRow } from './LibraryRow'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(cleanup)
const source = { title: 'Learning and memory', icon: 'doc' as const, added: new Date(2026, 2, 18), notebookCount: 3, tags: ['HCI', 'AI', 'CG', 'Reading list', 'Methods'] }

test('a Library Source shows its known Bibliographic details, usage, date and two tags with overflow', () => {
  render(<div role="grid"><LibraryRow {...source} authors="Ng, Patel et al." year={2024} onOpen={() => {}} /></div>)
  const row = screen.getByRole('row')
  expect(within(row).getByRole('button', { name: source.title })).toBeDefined()
  expect(within(row).getByText('Ng, Patel et al. · 2024 · Used in 3 Notebooks · Added Mar 18, 2026')).toBeDefined()
  expect(within(row).getByText('HCI')).toBeDefined()
  expect(within(row).getByText('AI')).toBeDefined()
  expect(within(row).getByText('+3')).toBeDefined()
  expect(within(row).queryByText('CG')).toBeNull()
  expect(within(row).queryByRole('checkbox')).toBeNull()
})

test('LibraryRow truncates its Source name through TruncatedText without a title', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const title = 'A long Library Source title.pdf'
  render(<div role="grid"><LibraryRow {...source} title={title} onOpen={onOpen} /></div>)
  const nameButton = screen.getByRole('button', { name: title })
  expect(nameButton.hasAttribute('title')).toBe(false)
  expect(nameButton.querySelector('.wrap-anywhere.pointer-events-auto')?.textContent).toBe(title)
  await user.click(nameButton)
  expect(onOpen).toHaveBeenCalledOnce()
})

test.each([
  [0, 'In no Notebook', 'Possible duplicate'],
  [1, 'Used in 1 Notebook', 'Enriching'],
] as const)('a Source with %s Notebooks can show its Badge and Your note mark without unknown details', (notebookCount, usage, badge) => {
  render(<LibraryRow {...source} notebookCount={notebookCount} tags={[]} badge={badge} yourNote onOpen={() => {}} />)
  const meta = screen.getByText(badge).closest('p')
  expect(meta?.textContent).toBe(`${badge} · ${usage} · Added Mar 18, 2026`)
  expect(screen.getByRole('img', { name: 'Your note' })).toBeDefined()
})

test('ticking and menu actions stay separate from opening a Library Source', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const onCheckedChange = vi.fn()
  const onRename = vi.fn()
  render(<LibraryRow {...source} checked onCheckedChange={onCheckedChange} onOpen={onOpen} actions={[{ label: 'Rename', onSelect: onRename }]} />)
  const checkbox = screen.getByRole('checkbox', { name: `Select ${source.title}`, checked: true })
  checkbox.focus()
  await user.keyboard(' ')
  expect(onCheckedChange).toHaveBeenCalledWith(false, false)
  expect(onOpen).not.toHaveBeenCalled()
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: source.title }))
  await user.keyboard('{Enter}')
  expect(onOpen).toHaveBeenCalledTimes(1)
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: `More options for ${source.title}` }))
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  expect(onRename).toHaveBeenCalledOnce()
  expect(onOpen).toHaveBeenCalledTimes(1)
  await user.click(screen.getByText(/Used in 3 Notebooks/))
  await user.click(screen.getByText('HCI'))
  expect(onOpen).toHaveBeenCalledTimes(3)
})
