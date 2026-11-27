// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { FontPicker, queryInstalledFontFamilies } from './FontPicker'

afterEach(cleanup)

test('FontPicker searches bundled and computer fonts, grouping and labelling computer fonts', async () => {
  const user = userEvent.setup()
  render(<FontPicker label="Display font" value="Lora" originalFont="Inter" onChange={() => {}} bundled={['Lora', 'Inter']} system={['Segoe UI', 'Arial']} />)
  await user.click(screen.getByRole('button', { name: 'Display font' }))
  expect(screen.getByRole('group', { name: 'Bundled with Citadex' })).toBeDefined()
  const local = screen.getByRole('group', { name: 'On this computer' })
  expect(within(local).getByRole('option', { name: /Arial/ })).toBeDefined()
  expect(within(local).getByText('On this computer')).toBeDefined()
  await user.type(screen.getByRole('searchbox', { name: 'Search fonts' }), 'inter')
  expect(screen.getByRole('option', { name: /Inter/ })).toBeDefined()
  expect(screen.queryByRole('option', { name: /Segoe UI/ })).toBeNull()
})

test('FontPicker opens from keyboard, selects with arrows and Enter, and returns focus on Escape', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<FontPicker label="Body font" value="Inter" originalFont="Inter" onChange={onChange} bundled={['Inter', 'Lora']} system={[]} />)
  const trigger = screen.getByRole('button', { name: 'Body font' })
  trigger.focus()
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search fonts' }))
  await user.keyboard('{ArrowDown}{Enter}')
  expect(onChange).toHaveBeenCalledWith('Lora')
  trigger.focus()
  await user.keyboard(' ')
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)
})

test('FontPicker announces no matches and can clear the search', async () => {
  const user = userEvent.setup()
  render(<FontPicker label="Body font" value="Inter" originalFont="Inter" onChange={() => {}} bundled={['Inter']} system={[]} />)
  await user.click(screen.getByRole('button', { name: 'Body font' }))
  await user.type(screen.getByRole('searchbox', { name: 'Search fonts' }), 'unknown')
  expect(screen.getByText('No fonts match "unknown"')).toBeDefined()
  await user.click(screen.getAllByRole('button', { name: 'Clear search' }).at(-1)!)
  expect(screen.getByRole('option', { name: /Inter/ })).toBeDefined()
})

test('FontPicker groups duplicate Windows font faces by family', async () => {
  const families = await queryInstalledFontFamilies(async () => [
    { family: 'Segoe UI' }, { family: 'Arial' }, { family: 'Segoe UI' },
  ])
  expect(families).toEqual(['Arial', 'Segoe UI'])
})

test('FontPicker waits for the computer font list before showing a missing font error', () => {
  const { rerender } = render(<FontPicker label="Display font" value="Removed Font" originalFont="Lora" onChange={() => {}} bundled={['Lora']} system={null} />)
  expect(screen.queryByRole('alert')).toBeNull()
  rerender(<FontPicker label="Display font" value="Removed Font" originalFont="Lora" onChange={() => {}} bundled={['Lora']} system={[]} />)
  expect(screen.getByRole('alert').textContent).toBe("Removed Font isn't installed on this computer. Videos and decks use Lora instead.")
})

test('FontPicker announces a singular and plural font count', async () => {
  const user = userEvent.setup()
  render(<FontPicker label="Body font" value="Inter" originalFont="Inter" onChange={() => {}} bundled={['Inter', 'Lora']} system={[]} />)
  await user.click(screen.getByRole('button', { name: 'Body font' }))
  const search = screen.getByRole('searchbox', { name: 'Search fonts' })
  await user.type(search, 'lora')
  await waitFor(() => expect(document.querySelector('[aria-live]')?.textContent).toBe('1 font'))
  await user.clear(search)
  await waitFor(() => expect(document.querySelector('[aria-live]')?.textContent).toBe('2 fonts'))
})
