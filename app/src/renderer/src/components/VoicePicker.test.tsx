// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { VoicePicker } from './VoicePicker'

beforeEach(() => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true }))))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const voices = [
  { id: 'maya', name: 'Maya', description: 'Warm and measured' },
  { id: 'theo', name: 'Theo', description: 'Clear and thoughtful' },
  { id: 'jess', name: 'Jess', description: 'Bright and quick', usedBy: 3 },
]

function setup() {
  const callbacks = { onChange: vi.fn(), onTogglePreview: vi.fn(), onClose: vi.fn() }
  render(<VoicePicker label="Voice" voices={voices} value="maya" previewingId={null} {...callbacks} />)
  return { user: userEvent.setup(), ...callbacks }
}

test('choosing a used Voice calls onChange and closes the list', async () => {
  const { user, onChange, onClose } = setup()
  const trigger = screen.getByRole('button', { name: 'Voice' })
  expect(trigger.className).toContain('field-control')
  expect(screen.getByText('Voice').className).toContain('field-label')
  expect(trigger.className).not.toMatch(/(?:^|\s)(?:min-h-13|text-body|px-4)(?:\s|$)/)
  await user.click(trigger)
  const used = screen.getByRole('option', { name: /Jess.*used by Host 3/ })
  expect(used.getAttribute('aria-disabled')).toBeNull()
  await user.click(used)
  expect(onChange).toHaveBeenCalledWith('jess')
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('a row preview toggles that Voice without choosing it or closing the list', async () => {
  const { user, onTogglePreview, onChange, onClose } = setup()
  await user.click(screen.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('button', { name: 'Play preview of Theo' }))
  expect(onTogglePreview).toHaveBeenCalledWith('theo')
  expect(onChange).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByRole('listbox')).toBeTruthy()
})

test('Space previews the active option and Enter chooses it', async () => {
  const { user, onTogglePreview, onChange, onClose } = setup()
  screen.getByRole('button', { name: 'Voice' }).focus()
  await user.keyboard('{ArrowDown}{ArrowDown} ')
  expect(onTogglePreview).toHaveBeenCalledWith('theo')
  expect(onChange).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenCalledWith('theo')
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('listbox')).toBeNull()
})

test.each(['Escape', 'outside click', 'Tab', 'Shift+Tab', 'trigger click'])('onClose fires once on %s', async (method) => {
  const { user, onClose, onChange } = setup()
  render(<button>Next control</button>)
  const trigger = screen.getByRole('button', { name: 'Voice' })
  await user.click(trigger)
  if (method === 'Escape') await user.keyboard('{Escape}')
  if (method === 'outside click') await user.click(screen.getByRole('button', { name: 'Next control' }))
  if (method === 'Tab') await user.tab()
  if (method === 'Shift+Tab') await user.tab({ shift: true })
  if (method === 'trigger click') await user.click(trigger)
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.queryByRole('listbox')).toBeNull()
  if (method === 'Escape') expect(document.activeElement).toBe(trigger)
  if (method === 'Tab') expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next control' }))
})

test('arrows, Home, End and type-ahead move the active Voice without choosing it', async () => {
  const { user, onChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Voice' }))
  const list = screen.getByRole('listbox', { name: 'Voice' })
  expect(document.querySelector('[data-slot="popover-content"]')?.className).toContain('menu-surface')
  expect(screen.getByRole('option', { name: /Maya/ }).className).toContain('menu-row')
  expect(screen.getByRole('option', { name: /Maya/ }).className).not.toMatch(/(?:^|\s)(?:bg-hover|hover:bg-hover|focus:bg-hover)(?:\s|$)/)
  expect(screen.getByRole('option', { name: /Maya/ }).getAttribute('data-active')).toBe('true')
  expect(screen.getByRole('option', { name: /Maya/ }).className).not.toMatch(/\b(?:min-h-11|text-label|p-2|min-w-60)\b/)
  const expectActive = (name: RegExp) => expect(list.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name }).id)
  expect(document.activeElement).toBe(list)
  expectActive(/Maya/)
  await user.keyboard('{End}')
  expectActive(/Jess/)
  await user.keyboard('{ArrowUp}')
  expectActive(/Theo/)
  await user.keyboard('{Home}')
  expectActive(/Maya/)
  await user.keyboard('th')
  expectActive(/Theo/)
  expect(onChange).not.toHaveBeenCalled()
})
