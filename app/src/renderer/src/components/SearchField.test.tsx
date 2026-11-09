// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { SearchField } from './SearchField'

afterEach(cleanup)

function SearchHarness({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('')
  return <SearchField label="Search your Library" value={value} onChange={next => { setValue(next); onChange(next) }} />
}

test('SearchField reports typing and clears with its clear button or Escape', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<SearchHarness onChange={onChange} />)
  const input = screen.getByRole('searchbox', { name: 'Search your Library' })
  await user.type(input, 'neural')
  expect(onChange).toHaveBeenLastCalledWith('neural')

  await user.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(onChange).toHaveBeenLastCalledWith('')
  await user.type(input, 'paper')
  await user.keyboard('{Escape}')
  expect(onChange).toHaveBeenLastCalledWith('')
})
