// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { DetailsFields, type BibDetails, type DetailsFieldsProps } from './DetailsFields'

afterEach(cleanup)

const details: BibDetails = {
  type: 'article', authors: [{ given: 'Maya', family: 'Ng' }, { given: 'Ravi', family: 'Patel' }],
  year: '2024', venue: 'Learning journal', volume: '12', issue: '3', pages: '10–18',
  doi: '10.1234/learning', url: 'https://example.com/study', citationKey: 'ng2024learning',
}

function setup(props: Partial<DetailsFieldsProps> = {}) {
  const onChange = vi.fn()
  function Form() {
    const [value, setValue] = useState(props.value ?? details)
    return <DetailsFields {...props} value={value} onChange={next => { setValue(next); onChange(next) }} />
  }
  render(<Form />)
  return { user: userEvent.setup(), onChange }
}

test('Bibliographic details display their origins and editing updates the value and origin immediately', async () => {
  const { user, onChange } = setup({ origins: { type: 'pdf', year: 'bibtex', venue: 'ai', doi: 'user' }, aiPage: { venue: 1 } })
  expect(screen.getByRole('combobox', { name: 'Type' }).textContent).toBe('Article')
  expect(screen.getByText('From the PDF')).toBeDefined()
  expect(screen.getByText('From BibTeX')).toBeDefined()
  expect(screen.getByText('Found by AI on page 1')).toBeDefined()
  expect(screen.getByText('Edited by you')).toBeDefined()
  for (const label of ['Year', 'Venue', 'Volume', 'Issue', 'Pages', 'DOI', 'URL', 'Citation key']) {
    expect(screen.getByRole('textbox', { name: label })).toBeDefined()
  }
  const year = screen.getByRole('textbox', { name: 'Year' })
  await user.clear(year)
  await user.type(year, '2025')
  expect(onChange).toHaveBeenLastCalledWith({ ...details, year: '2025' })
  expect(screen.queryByText('From BibTeX')).toBeNull()
  expect(year.getAttribute('aria-describedby')?.split(' ').some(id => document.getElementById(id)?.textContent === 'Edited by you')).toBe(true)
  expect(screen.getByText('Used in your BibTeX exports. Changing it can break existing \\cite commands.')).toBeDefined()
})

test('authors can be added, edited and removed through their labelled ordered list', async () => {
  const { user, onChange } = setup({ origins: { authors: 'pdf' } })
  const list = screen.getByRole('list', { name: 'Authors' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Add author' }))
  const rows = within(list).getAllByRole('listitem')
  expect(rows).toHaveLength(3)
  await user.type(within(rows[2]).getByRole('textbox', { name: 'Family' }), 'Ali')
  expect(onChange).toHaveBeenLastCalledWith({ ...details, authors: [...details.authors, { given: '', family: 'Ali' }] })
  expect(screen.getByText('Edited by you')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'More options for author 3' }))
  expect(screen.getByRole('menuitem', { name: 'Move down' }).getAttribute('aria-disabled')).toBe('true')
  await user.click(screen.getByRole('menuitem', { name: 'Remove' }))
  expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  expect(onChange).toHaveBeenLastCalledWith(details)
})

test('Alt+Up and Alt+Down move the focused author, keep focus with that author and announce the new position', async () => {
  const { user, onChange } = setup()
  const list = screen.getByRole('list', { name: 'Authors' })
  const family = within(within(list).getAllByRole('listitem')[1]).getByRole('textbox', { name: 'Family' })
  await user.click(family)
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
  expect(onChange).toHaveBeenLastCalledWith({ ...details, authors: [details.authors[1], details.authors[0]] })
  expect(within(within(list).getAllByRole('listitem')[0]).getByRole('textbox', { name: 'Family' })).toBe(document.activeElement)
  expect(document.activeElement).toHaveProperty('value', 'Patel')
  expect(screen.getByRole('status').textContent).toBe('Moved Patel to position 1')
  onChange.mockClear()
  await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
  expect(onChange).not.toHaveBeenCalled()
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
  expect(onChange).toHaveBeenLastCalledWith(details)
  expect(within(within(list).getAllByRole('listitem')[1]).getByRole('textbox', { name: 'Family' })).toBe(document.activeElement)
  expect(screen.getByRole('status').textContent).toBe('Moved Patel to position 2')
  onChange.mockClear()
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
  expect(onChange).not.toHaveBeenCalled()
})

test('author Menu reordering is keyboard accessible and returns focus to the moved author’s trigger', async () => {
  const { user, onChange } = setup()
  const trigger = screen.getByRole('button', { name: 'More options for author 2' })
  await user.click(trigger)
  await user.keyboard('{Home}{Enter}')
  expect(onChange).toHaveBeenLastCalledWith({ ...details, authors: [details.authors[1], details.authors[0]] })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More options for author 1' }))
  await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
  expect(onChange).toHaveBeenLastCalledWith(details)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More options for author 2' }))
})

test('an empty non-PDF Source has no origin lines and the Type Select exposes every Bibliographic type', async () => {
  const { user, onChange } = setup({ value: { type: 'other', authors: [], year: '', venue: '', volume: '', issue: '', pages: '', doi: '', url: '', citationKey: '' } })
  expect(screen.getByRole('combobox', { name: 'Type' }).textContent).toBe('Other')
  expect(screen.queryByText(/From the PDF|From BibTeX|Found by AI|Edited by you/)).toBeNull()
  expect(within(screen.getByRole('list', { name: 'Authors' })).queryAllByRole('listitem')).toHaveLength(0)
  await user.click(screen.getByRole('combobox', { name: 'Type' }))
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Article', 'Conference paper', 'Book', 'Chapter', 'Thesis', 'Report', 'Preprint', 'Other'])
  await user.click(screen.getByRole('option', { name: 'Conference paper' }))
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'conference paper' }))
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Type' }))
  expect(screen.getByText('Edited by you')).toBeDefined()
})

test('an unset type shows Not set and remains unset when another detail is saved', async () => {
  const unset: BibDetails = { ...details, type: '' as BibDetails['type'] }
  const { user, onChange } = setup({ value: unset })
  const type = screen.getByRole('combobox', { name: 'Type' })
  expect(type.textContent).toBe('Not set')

  const year = screen.getByRole('textbox', { name: 'Year' })
  await user.clear(year)
  await user.type(year, '2025')

  expect(onChange).toHaveBeenLastCalledWith({ ...unset, year: '2025', type: '' })
})
