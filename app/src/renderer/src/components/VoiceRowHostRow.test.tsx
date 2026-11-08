// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { VoiceRow } from './VoiceRow'
import { HostRow } from './HostRow'
import { List } from './ListRow'

afterEach(cleanup)

const voice = { id: 'maya', name: 'Maya', description: 'Warm and measured' }

test('VoiceRow announces preview state, updates its meta line, and toggles by click, Enter, and Space', async () => {
  const onTogglePreview = vi.fn()
  const user = userEvent.setup()
  const { rerender } = render(<VoiceRow voice={voice} playing={false} onTogglePreview={onTogglePreview} />)

  const play = screen.getByRole('button', { name: 'Play preview of Maya' })
  expect(screen.getByText('Warm and measured')).toBeTruthy()
  await user.click(play)
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onTogglePreview).toHaveBeenCalledTimes(3)

  rerender(<VoiceRow voice={voice} playing onTogglePreview={onTogglePreview} />)
  expect(screen.getByRole('button', { name: 'Stop preview of Maya' }).getAttribute('aria-pressed')).toBeNull()
  expect(screen.getByText('Playing preview')).toBeTruthy()
})

test('HostRow reports choices, disables used Voices, labels preview and group, and exposes optional actions', async () => {
  const onVoiceChange = vi.fn()
  const onRoleChange = vi.fn()
  const onTogglePreview = vi.fn()
  const onAction = vi.fn()
  const user = userEvent.setup()
  const props = {
    index: 1 as const,
    voices: [voice, { id: 'theo', name: 'Theo', description: 'Clear and thoughtful' }, { id: 'jess', name: 'Jess', description: 'Bright and quick', usedBy: 3 }],
    voiceId: 'maya', onVoiceChange,
    roles: [{ id: 'lead', name: 'Lead' }, { id: 'curious', name: 'Curious co-host' }],
    roleId: 'lead', onRoleChange,
    previewing: false, onTogglePreview,
  }
  const { rerender } = render(<HostRow {...props} />)

  expect(screen.getByRole('group', { name: 'Host 1' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Play preview of Maya' })).toBeTruthy()
  await user.click(screen.getByRole('combobox', { name: 'Voice' }))
  expect(screen.getByRole('option', { name: /Jess.*used by Host 3/ }).getAttribute('aria-disabled')).toBe('true')
  await user.click(screen.getByRole('option', { name: /Theo.*Clear and thoughtful/ }))
  await user.click(screen.getByRole('combobox', { name: 'Role' }))
  await user.click(screen.getByRole('option', { name: 'Curious co-host' }))
  expect(onVoiceChange).toHaveBeenLastCalledWith('theo')
  expect(onRoleChange).toHaveBeenLastCalledWith('curious')
  expect(screen.queryByRole('button', { name: 'More actions for Host 1' })).toBeNull()
  expect(screen.queryByRole('menu')).toBeNull()

  rerender(<HostRow {...props} previewing actions={[{ label: 'Reset to default', onSelect: onAction }]} />)
  expect(screen.getByRole('button', { name: 'Stop preview of Maya' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'More actions for Host 1' }))
  await user.click(screen.getByRole('menuitem', { name: 'Reset to default' }))
  expect(onAction).toHaveBeenCalledTimes(1)
})

test('Voice rows stay square inside a clipped List and Host preview aligns to the Voice control', () => {
  render(<>
    <List>
      <VoiceRow voice={voice} playing={false} onTogglePreview={vi.fn()} />
      <VoiceRow voice={{ id: 'theo', name: 'Theo', description: 'Clear and thoughtful' }} playing={false} onTogglePreview={vi.fn()} />
    </List>
    <HostRow index={1} voices={[voice]} voiceId="maya" onVoiceChange={vi.fn()} roles={[{ id: 'lead', name: 'Lead' }]} roleId="lead" onRoleChange={vi.fn()} previewing={false} onTogglePreview={vi.fn()} />
  </>)
  const voiceRow = screen.getAllByText('Maya')[0].parentElement?.parentElement
  expect(voiceRow?.className).toContain('rounded-none')
  const host = screen.getByRole('group', { name: 'Host 1' })
  const preview = within(host).getByRole('button', { name: 'Play preview of Maya' })
  expect(preview.parentElement?.className).toContain('h-control-xl')
  expect(preview.parentElement?.className).toContain('place-items-center')
})
