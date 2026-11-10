// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { DuplicateCompare, type ComparedSource } from './DuplicateCompare'

afterEach(cleanup)

const older: ComparedSource = {
  title: 'Learning study',
  details: {
    type: 'article', authors: [{ given: 'Maya', family: 'Ng' }], year: '2024', venue: 'Learning journal',
    volume: '', issue: '', pages: '', doi: '10.1234/study', url: '', citationKey: 'ng2024',
  },
  notebooks: ['Learning', 'Methods', 'Reading'], added: new Date(2026, 2, 18),
}

test('compares two Sources with row headers, textual difference marks, empty values and formatted dates', () => {
  render(<DuplicateCompare open older={older} newer={{ ...older, title: 'Learning study revised', details: { ...older.details, year: '2025', pages: '10–18' }, notebooks: [] }} onClose={vi.fn()} onKeepBoth={vi.fn()} onReplace={vi.fn()} />)
  const dialog = screen.getByRole('dialog', { name: 'Possible duplicate' })
  const table = within(dialog).getByRole('table', { name: 'Comparison of the two Sources' })
  expect(within(table).getByRole('columnheader', { name: 'Already in Library' })).toBeDefined()
  expect(within(table).getByRole('columnheader', { name: 'New' })).toBeDefined()
  const title = within(table).getByRole('rowheader', { name: 'Title Differs' }).closest('tr')!
  expect(within(title).getByText('Learning study')).toBeDefined()
  expect(within(title).getByText('Learning study revised')).toBeDefined()
  expect(within(table).getByRole('rowheader', { name: 'Year Differs' })).toBeDefined()
  expect(within(table).getByRole('rowheader', { name: 'Pages Differs' })).toBeDefined()
  expect(within(table).getByRole('rowheader', { name: 'Notebooks Differs' })).toBeDefined()
  const authors = within(table).getByRole('rowheader', { name: 'Authors' }).closest('tr')!
  expect(within(authors).queryByText('Differs')).toBeNull()
  expect(within(authors).getAllByText('Maya Ng')).toHaveLength(2)
  expect(within(table).getAllByText('—')).toHaveLength(2)
  expect(within(table).getAllByText('Mar 18, 2026')).toHaveLength(2)
  expect(within(dialog).getByText('The new Source takes over 3 Notebooks. The older one goes to Trash.')).toBeDefined()
})

test.each(['Keep both', 'Replace', 'Cancel', 'Escape'])('%s uses its public callback and restores focus to the opener', async action => {
  const user = userEvent.setup()
  const onKeepBoth = vi.fn()
  const onReplace = vi.fn()
  const onClose = vi.fn()
  function Example() {
    const [open, setOpen] = useState(false)
    return <>
      <button onClick={() => setOpen(true)}>Review Possible duplicate</button>
      <DuplicateCompare open={open} older={older} newer={older} onKeepBoth={() => { onKeepBoth(); setOpen(false) }} onReplace={() => { onReplace(); setOpen(false) }} onClose={() => { onClose(); setOpen(false) }} />
    </>
  }
  render(<Example />)
  const opener = screen.getByRole('button', { name: 'Review Possible duplicate' })
  await user.click(opener)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText('Differs')).toBeNull()
  if (action === 'Escape') await user.keyboard('{Escape}')
  else {
    if (action === 'Keep both' || action === 'Replace') await user.tab()
    if (action === 'Replace') await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: action }))
    await user.keyboard('{Enter}')
  }
  expect(onKeepBoth).toHaveBeenCalledTimes(action === 'Keep both' ? 1 : 0)
  expect(onReplace).toHaveBeenCalledTimes(action === 'Replace' ? 1 : 0)
  expect(onClose).toHaveBeenCalledTimes(action === 'Cancel' || action === 'Escape' ? 1 : 0)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(opener)
})
