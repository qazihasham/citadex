// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { VoiceRow } from './VoiceRow'
import { HostRow } from './HostRow'
import { List } from './ListRow'

beforeEach(() => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true }))))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const voice = { id: 'siren', name: 'Siren', description: 'Warm and measured' }

test('VoiceRow announces preview state, updates its meta line, and toggles by click, Enter, and Space', async () => {
  const onTogglePreview = vi.fn()
  const user = userEvent.setup()
  const { rerender } = render(<VoiceRow voice={voice} playing={false} onTogglePreview={onTogglePreview} />)

  const play = screen.getByRole('button', { name: 'Play preview of Siren' })
  expect(screen.getByText('Warm and measured')).toBeTruthy()
  await user.click(play)
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onTogglePreview).toHaveBeenCalledTimes(3)

  rerender(<VoiceRow voice={voice} playing onTogglePreview={onTogglePreview} />)
  expect(screen.getByRole('button', { name: 'Stop preview of Siren' }).getAttribute('aria-pressed')).toBeNull()
  expect(screen.getByText('Playing preview')).toBeTruthy()
})

test('HostRow reports choices, allows used Voices, labels preview and group, and exposes optional actions', async () => {
  const onVoiceChange = vi.fn()
  const onRoleChange = vi.fn()
  const onTogglePreview = vi.fn()
  const onAction = vi.fn()
  const user = userEvent.setup()
  const props = {
    index: 1 as const,
    voices: [voice, { id: 'david', name: 'David', description: 'Clear and thoughtful' }, { id: 'jarnathan', name: 'Jess', description: 'Bright and quick', usedBy: 3 }],
    voiceId: 'siren', onVoiceChange,
    roles: [{ id: 'lead', name: 'Lead' }, { id: 'curious', name: 'Curious co-host' }],
    roleId: 'lead', onRoleChange,
    previewingId: null, onTogglePreview,
  }
  const { rerender } = render(<HostRow {...props} />)

  expect(screen.getByRole('group', { name: 'Host 1' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Play preview of Siren' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Play preview of Siren' }))
  expect(onTogglePreview).toHaveBeenCalledWith('siren')
  await user.click(screen.getByRole('button', { name: 'Voice' }))
  const used = screen.getByRole('option', { name: /Jess.*used by Host 3/ })
  expect(used.getAttribute('aria-disabled')).toBeNull()
  await user.click(used)
  expect(screen.getByRole('status').textContent).toBe('Swapped Voices with Host 3')
  await user.click(screen.getByRole('combobox', { name: 'Role' }))
  await user.click(screen.getByRole('option', { name: 'Curious co-host' }))
  expect(onVoiceChange).toHaveBeenLastCalledWith('jarnathan')
  expect(onRoleChange).toHaveBeenLastCalledWith('curious')
  expect(screen.queryByRole('button', { name: 'More actions for Host 1' })).toBeNull()
  expect(screen.queryByRole('menu')).toBeNull()

  rerender(<HostRow {...props} previewingId="siren" actions={[{ label: 'Reset to default', onSelect: onAction }]} />)
  expect(screen.getByRole('button', { name: 'Stop preview of Siren' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'More actions for Host 1' }))
  await user.click(screen.getByRole('menuitem', { name: 'Reset to default' }))
  expect(onAction).toHaveBeenCalledTimes(1)
})

test('Voice rows stay square inside a clipped List and Host preview aligns to the Voice control', () => {
  render(<>
    <List>
      <VoiceRow voice={voice} playing={false} onTogglePreview={vi.fn()} />
      <VoiceRow voice={{ id: 'david', name: 'David', description: 'Clear and thoughtful' }} playing={false} onTogglePreview={vi.fn()} />
    </List>
    <HostRow index={1} voices={[voice]} voiceId="siren" onVoiceChange={vi.fn()} roles={[{ id: 'lead', name: 'Lead' }]} roleId="lead" onRoleChange={vi.fn()} previewingId={null} onTogglePreview={vi.fn()} />
  </>)
  const voiceRow = screen.getAllByText('Siren')[0].parentElement?.parentElement
  expect(voiceRow?.className).toContain('rounded-none')
  const host = screen.getByRole('group', { name: 'Host 1' })
  expect(within(host).getByText('Host 1').className).toContain('row-title')
  const preview = within(host).getByRole('button', { name: 'Play preview of Siren' })
  expect(preview.parentElement?.className).toContain('h-field-h')
  expect(preview.parentElement?.className).toContain('place-items-center')
  expect(host.firstElementChild?.className).not.toContain('min-h-10')
})

test.each([true, false])('closing HostRow stops a preview only when started inside the list: %s', async (inside) => {
  const user = userEvent.setup()
  const onTogglePreview = vi.fn()
  const props = {
    index: 1 as const, voices: [voice, { id: 'david', name: 'David', description: 'Clear and thoughtful' }],
    voiceId: 'siren', onVoiceChange: vi.fn(), roles: [{ id: 'lead', name: 'Lead' }],
    roleId: 'lead', onRoleChange: vi.fn(), previewingId: null, onTogglePreview,
  }
  const { rerender } = render(<HostRow {...props} />)
  if (!inside) await user.click(screen.getByRole('button', { name: 'Play preview of Siren' }))
  await user.click(screen.getByRole('button', { name: 'Voice' }))
  if (inside) await user.click(screen.getByRole('button', { name: 'Play preview of David' }))
  rerender(<HostRow {...props} previewingId={inside ? 'david' : 'siren'} />)
  await user.keyboard('{Escape}')
  expect(onTogglePreview).toHaveBeenCalledTimes(inside ? 2 : 1)
  expect(onTogglePreview).toHaveBeenLastCalledWith(inside ? 'david' : 'siren')
})
