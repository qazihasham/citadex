// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { SelectionBar } from './SelectionBar'
import { renderWithTooltipProvider } from './test-utils'

afterEach(cleanup)

test('hides when nothing is selected and announces the selection count', () => {
  const { rerender } = renderWithTooltipProvider(<SelectionBar count={0} actions={[]} onClear={() => {}} />)
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()

  rerender(<SelectionBar count={3} actions={[]} onClear={() => {}} />)
  expect(screen.getByRole('toolbar', { name: 'Selection' })).toBeDefined()
  expect(screen.getByRole('toolbar', { name: 'Selection' }).getAttribute('data-area')).toBe('selection-bar')
  expect(screen.getByText('3 selected').getAttribute('aria-live')).toBe('polite')
})

test('offers Select all only when some items remain unselected', () => {
  const onSelectAll = vi.fn()
  const { rerender } = renderWithTooltipProvider(<SelectionBar count={1} total={24} actions={[]} onClear={() => {}} onSelectAll={onSelectAll} />)
  expect(screen.getByRole('button', { name: 'Select all 24' })).toBeDefined()

  rerender(<SelectionBar count={24} total={24} actions={[]} onClear={() => {}} onSelectAll={onSelectAll} />)
  expect(screen.queryByRole('button', { name: 'Select all 24' })).toBeNull()
})

test('puts actions after the third in the overflow menu', async () => {
  const user = userEvent.setup()
  const onFourth = vi.fn()
  renderWithTooltipProvider(<SelectionBar count={4} actions={[
    { label: 'Open', onClick: vi.fn() }, { label: 'Copy', onClick: vi.fn() }, { label: 'Tag', onClick: vi.fn() },
    { label: 'Delete from Library', variant: 'danger', onClick: onFourth },
  ]} onClear={() => {}} />)

  expect(screen.getByRole('button', { name: 'Open' })).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Delete from Library' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'More options for selection' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Delete from Library' }))
  expect(onFourth).toHaveBeenCalledOnce()
})

test('Escape clears the selection and Clear calls onClear', async () => {
  const user = userEvent.setup()
  const onClear = vi.fn()
  function SelectionExample() {
    const [count, setCount] = useState(2)
    return <>
      <SelectionBar count={count} actions={[]} onClear={() => { onClear(); setCount(0) }} />
      <ul aria-label="Library Sources" />
    </>
  }
  renderWithTooltipProvider(<SelectionExample />)
  await user.tab()
  await user.keyboard('{Escape}')
  expect(onClear).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(screen.getByRole('list', { name: 'Library Sources' }))

  cleanup()
  const clear = vi.fn()
  renderWithTooltipProvider(<SelectionBar count={2} actions={[]} onClear={clear} />)
  await user.click(screen.getByRole('button', { name: 'Clear' }))
  expect(clear).toHaveBeenCalledOnce()
})
