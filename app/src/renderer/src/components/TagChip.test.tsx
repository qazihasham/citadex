// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Tag, TagSummary } from './Tag'
import { Chip } from './Chip'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(cleanup)

test('a removable Tag names its action and calls onRemove', async () => {
  const onRemove = vi.fn()
  render(<><Tag>HCI</Tag><Tag onRemove={onRemove}>Reading list</Tag></>)
  expect(screen.getByText('HCI')).toBeDefined()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Remove tag Reading list' }))
  expect(onRemove).toHaveBeenCalledOnce()
  expect(screen.getAllByRole('button')).toHaveLength(1)
})

test('TagSummary renders no Tags for an empty list', () => {
  const { container } = render(<TagSummary tags={[]} />)
  expect(container.firstChild).toBeNull()
})

test('TagSummary renders up to two Tags and the remaining count', () => {
  const { rerender, container } = render(<TagSummary tags={['Research', 'Coursework']} />)
  expect(container.querySelectorAll('span.rounded-pill')).toHaveLength(2)
  expect(screen.getByText('Research')).toBeDefined()
  expect(screen.getByText('Coursework')).toBeDefined()

  rerender(<TagSummary tags={['Research', 'Coursework', 'Reading list', 'Methods']} />)
  expect(container.querySelectorAll('span.rounded-pill')).toHaveLength(3)
  expect(screen.getByText('+2')).toBeDefined()
  expect(screen.queryByText('Reading list')).toBeNull()
  expect(screen.queryByText('Methods')).toBeNull()
})

test('a filter Chip exposes its controlled selection and count to keyboard users', async () => {
  const onClick = vi.fn()
  const { rerender } = render(<Chip selected={false} count={0} onClick={onClick}>Research</Chip>)
  const chip = screen.getByRole('button', { name: 'Research 0', pressed: false })
  chip.focus()
  await userEvent.setup().keyboard(' ')
  expect(onClick).toHaveBeenCalledOnce()
  rerender(<Chip selected count={8}>Research</Chip>)
  expect(screen.getByRole('button', { name: 'Research 8', pressed: true })).toBeDefined()
})

test('action and disabled Chips keep native button behaviour', async () => {
  const onClick = vi.fn()
  render(<><Chip shape="add" icon="plus" onClick={onClick}>New tag</Chip><Chip shape="outline" disabled onClick={onClick}>Upload files</Chip></>)
  const action = screen.getByRole('button', { name: 'New tag' })
  expect(action.hasAttribute('aria-pressed')).toBe(false)
  await userEvent.setup().click(screen.getByRole('button', { name: 'Upload files' }))
  expect(onClick).not.toHaveBeenCalled()
})
