// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import type { DefaultLineUp, HostCountOption, Source, Voice } from '../../shared/citadex'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { ToastProvider } from './components'
import { DeepDiveSheet } from './DeepDiveSheet'

const voices: Voice[] = [
  { id: 'david', name: 'David', description: 'Friendly and relaxed', previewUrl: 'citadex-media://voices/david/preview.wav' },
  { id: 'siren', name: 'Siren', description: 'Warm and upbeat', previewUrl: 'citadex-media://voices/siren/preview.wav' },
  { id: 'ryan', name: 'Ryan', description: 'Warm and steady', previewUrl: 'citadex-media://voices/ryan/preview.wav' },
  { id: 'lauren', name: 'Lauren', description: 'Warm and articulate', previewUrl: 'citadex-media://voices/lauren/preview.wav' },
]
let defaultLineUp: DefaultLineUp
let countOptions: HostCountOption[]

class FakeAudio extends EventTarget {
  static instances: FakeAudio[] = []
  src = ''
  currentTime = 0
  paused = true
  play = vi.fn(async () => { this.paused = false })
  pause = vi.fn(() => { this.paused = true })
  constructor() { super(); FakeAudio.instances.push(this) }
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  FakeAudio.instances = []
  vi.stubGlobal('Audio', FakeAudio)
  defaultLineUp = { hostCount: 2, effectiveHostCount: 2, hosts: [
    { slot: 1, voiceId: 'siren', roleId: 'skeptic' },
    { slot: 2, voiceId: 'david', roleId: 'lead' },
    { slot: 3, voiceId: 'ryan', roleId: 'curious-co-host' },
    { slot: 4, voiceId: 'lauren', roleId: 'practitioner' },
  ] }
  countOptions = [{ hosts: 2, allowed: true }, { hosts: 3, allowed: true }, { hosts: 4, allowed: true }]
  vi.stubGlobal('citadex', {
    workspace: { studioSourceSelection: vi.fn(async () => []), setStudioSourceSelection: vi.fn() },
    voices: { list: vi.fn(async () => voices) },
    roles: { list: vi.fn(async () => [
      { id: 'lead', name: 'Lead', instructions: 'Guide the conversation.', predefined: true },
      { id: 'curious-co-host', name: 'Curious co-host', instructions: 'Ask questions.', predefined: true },
      { id: 'skeptic', name: 'Skeptic', instructions: 'Question evidence.', predefined: true },
      { id: 'practitioner', name: 'Practitioner', instructions: 'Connect to practice.', predefined: true },
    ]) },
    lineUp: {
      getDefault: vi.fn(async () => structuredClone(defaultLineUp)),
      hostCountOptions: vi.fn(async () => structuredClone(countOptions)),
      setHost: vi.fn(), setHostCount: vi.fn(),
    },
    jobs: { startDeepDive: vi.fn() },
  })
})

test('Deep Dive Audio uses the large Dialog width', async () => {
  openSheet()
  const dialog = await screen.findByRole('dialog', { name: 'Deep Dive Audio' })
  expect(dialog.classList.contains('max-w-dialog-lg')).toBe(true)
})

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function openSheet(sources: Source[] = [], onClose = () => {}) {
  return render(<ToastProvider><DeepDiveSheet notebookId="notebook-1" sources={sources} onClose={onClose} onRetrySource={() => {}} /></ToastProvider>)
}

test('opens with the Default Line-up after Length, including its saved Voices and Roles', async () => {
  openSheet()
  const lineUp = within(await screen.findByRole('group', { name: 'Line-up' }))
  expect(lineUp.getByText('Line-up').classList.contains('mb-field-label-gap')).toBe(true)
  expect(screen.getByText('Sources').classList.contains('mb-field-label-gap')).toBe(true)
  expect(lineUp.queryByText('Hosts')).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Deep Dive Audio' }).classList.contains('max-w-dialog-lg')).toBe(true)
  expect(document.querySelector('[data-area="deep-dive-sheet"]')).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Generate now' }).getAttribute('data-size')).toBe('md')
  expect(lineUp.getAllByRole('group', { name: /^Host \d$/ })).toHaveLength(2)
  const hostCount = lineUp.getByRole('group', { name: 'Hosts' })
  expect(hostCount.getAttribute('aria-label')).toBe('Hosts')
  expect(within(hostCount).getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true')
  const first = within(lineUp.getByRole('group', { name: 'Host 1' }))
  expect(first.getByRole('button', { name: 'Voice' }).textContent).toContain('Siren')
  expect(first.getByRole('combobox', { name: 'Role' }).textContent).toContain('Skeptic')
  const second = within(lineUp.getByRole('group', { name: 'Host 2' }))
  expect(second.getByRole('button', { name: 'Voice' }).textContent).toContain('David')
  expect(second.getByRole('combobox', { name: 'Role' }).textContent).toContain('Lead')
  const length = screen.getByRole('group', { name: 'Length (minutes)' })
  expect(length.compareDocumentPosition(screen.getByRole('group', { name: 'Line-up' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('changes the Host count for this podcast without changing the Default Line-up', async () => {
  const user = userEvent.setup()
  openSheet()
  await screen.findByRole('group', { name: 'Host 1' })
  const counts = within(screen.getByRole('group', { name: 'Hosts' }))
  await user.click(counts.getByRole('button', { name: '4' }))
  expect(screen.getAllByRole('group', { name: /^Host \d$/ })).toHaveLength(4)
  expect(within(screen.getByRole('group', { name: 'Host 4' })).getByRole('button', { name: 'Voice' }).textContent).toContain('Lauren')
  await user.click(counts.getByRole('button', { name: '3' }))
  expect(screen.queryByRole('group', { name: 'Host 4' })).toBeNull()
  expect(window.citadex.lineUp.setHostCount).not.toHaveBeenCalled()
  expect(window.citadex.lineUp.setHost).not.toHaveBeenCalled()
})

test('edits a Host Voice and Role locally without saving to Settings', async () => {
  const user = userEvent.setup()
  openSheet()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /Ryan.*Warm and steady/ }))
  expect(host.getByRole('button', { name: 'Voice' }).textContent).toBe('Ryan')
  await user.click(host.getByRole('combobox', { name: 'Role' }))
  await user.click(screen.getByRole('option', { name: 'Practitioner' }))
  expect(host.getByRole('combobox', { name: 'Role' }).textContent).toBe('Practitioner')
  expect(window.citadex.lineUp.setHost).not.toHaveBeenCalled()
  expect(window.citadex.lineUp.setHostCount).not.toHaveBeenCalled()
})

test('choosing a used Voice swaps Hosts, and Reset to default restores the slot and swaps back', async () => {
  const user = userEvent.setup()
  openSheet()
  const first = within(await screen.findByRole('group', { name: 'Host 1' }))
  const second = within(screen.getByRole('group', { name: 'Host 2' }))
  await user.click(first.getByRole('button', { name: 'Voice' }))
  const usedVoice = screen.getByRole('option', { name: /David.*used by Host 2/ })
  expect(usedVoice.getAttribute('aria-disabled')).not.toBe('true')
  await user.click(usedVoice)
  expect(first.getByRole('button', { name: 'Voice' }).textContent).toBe('David')
  expect(second.getByRole('button', { name: 'Voice' }).textContent).toBe('Siren')
  expect(first.getByRole('status').textContent).toBe('Swapped Voices with Host 2')
  await user.click(first.getByRole('combobox', { name: 'Role' }))
  await user.click(screen.getByRole('option', { name: 'Practitioner' }))

  await user.click(first.getByRole('button', { name: 'More options for Host 1' }))
  await user.click(screen.getByRole('menuitem', { name: 'Reset to default' }))
  expect(first.getByRole('button', { name: 'Voice' }).textContent).toBe('Siren')
  expect(first.getByRole('combobox', { name: 'Role' }).textContent).toBe('Skeptic')
  expect(second.getByRole('button', { name: 'Voice' }).textContent).toBe('David')
  expect(second.getByRole('combobox', { name: 'Role' }).textContent).toBe('Lead')
  expect(window.citadex.lineUp.setHost).not.toHaveBeenCalled()
  expect(window.citadex.lineUp.setHostCount).not.toHaveBeenCalled()
})

test('a disallowed Host count stays disabled and explains its reason', async () => {
  const reason = 'Needs about 10.9 GB of GPU memory; this GPU has 10.5 GB usable'
  countOptions[2] = { hosts: 4, allowed: false, reason }
  const user = userEvent.setup()
  openSheet()
  await screen.findByRole('group', { name: 'Host 1' })
  const counts = within(screen.getByRole('group', { name: 'Hosts' }))
  const four = counts.getByRole('button', { name: '4' })
  expect(four.getAttribute('aria-disabled')).toBe('true')
  expect(document.getElementById(four.getAttribute('aria-describedby')!)?.textContent).toBe(reason)
  expect(within(screen.getByRole('group', { name: 'Line-up' })).getByText(reason, { selector: 'p' })).toBeDefined()
  await user.click(four)
  await user.keyboard('{Enter}{Space}')
  expect(four.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getAllByRole('group', { name: /^Host \d$/ })).toHaveLength(2)
  expect(window.citadex.lineUp.setHostCount).not.toHaveBeenCalled()
})

test('Generate now sends the edited Line-up with the chosen Length and Sources', async () => {
  const source: Source = { id: 'source-1', sha256: 'hash', originalFilename: 'Methods.pdf', storedPath: 'D:/Library/Methods.pdf', type: 'pdf', userTitle: null, parserTitle: null, propertyTitle: null, title: 'Methods', state: 'ready', error: null, missingOnDisk: false, created: '2026-03-18T12:00:00.000Z' }
  const user = userEvent.setup()
  const onClose = vi.fn()
  openSheet([source], onClose)
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /Lauren.*Warm and articulate/ }))
  await user.click(host.getByRole('combobox', { name: 'Role' }))
  await user.click(screen.getByRole('option', { name: 'Practitioner' }))
  await user.click(within(screen.getByRole('group', { name: 'Hosts' })).getByRole('button', { name: '3' }))
  await user.click(within(screen.getByRole('group', { name: 'Length (minutes)' })).getByRole('button', { name: '15' }))
  const focus = screen.getByRole('textbox', { name: 'Focus (optional)' })
  await user.type(focus, '  compare the methods  ')
  await user.click(screen.getByRole('checkbox', { name: 'Include Methods' }))
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  expect(window.citadex.jobs.startDeepDive).toHaveBeenCalledWith('notebook-1', {
    minutes: 15, sourceIds: ['source-1'], focus: 'compare the methods', lineUp: { hosts: [
      { slot: 1, voiceId: 'lauren', roleId: 'practitioner' },
      { slot: 2, voiceId: 'david', roleId: 'lead' },
      { slot: 3, voiceId: 'ryan', roleId: 'curious-co-host' },
    ] },
  })
  expect(onClose).toHaveBeenCalledOnce()
  expect(window.citadex.lineUp.setHost).not.toHaveBeenCalled()
  expect(window.citadex.lineUp.setHostCount).not.toHaveBeenCalled()
})

test('Focus shows its soft counter over 300 and sits under Length', async () => {
  const user = userEvent.setup()
  openSheet()
  const length = screen.getByRole('group', { name: 'Length (minutes)' })
  const focus = await screen.findByRole('textbox', { name: 'Focus (optional)' })
  expect(length.compareDocumentPosition(focus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  await user.click(focus)
  await user.type(focus, 'x'.repeat(301))

  expect(screen.getByText('301 / 300')).toBeDefined()
  expect(screen.getByText('Longer than recommended')).toBeDefined()
}, 15000)

test('clicking a Source title in the Deep Dive sheet selects it', async () => {
  const user = userEvent.setup()
  const source: Source = { id: 'source-1', sha256: 'hash', originalFilename: 'Methods.pdf', storedPath: 'D:/Library/Methods.pdf', type: 'pdf', userTitle: null, parserTitle: null, propertyTitle: null, title: 'Methods', state: 'ready', error: null, missingOnDisk: false, created: '2026-03-18T12:00:00.000Z' }
  openSheet([source])
  await screen.findByRole('group', { name: 'Host 1' })
  await user.click(screen.getByText('Methods'))
  expect(window.citadex.workspace.setStudioSourceSelection).toHaveBeenCalledWith('notebook-1', ['source-1'])
})

test('one player previews Voices beside Hosts and in the picker, and closing the picker stops its preview', async () => {
  const user = userEvent.setup()
  openSheet()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Play preview of Siren' }))
  expect(FakeAudio.instances).toHaveLength(1)
  const audio = FakeAudio.instances[0]
  expect(audio.src).toBe('citadex-media://voices/siren/preview.wav')
  expect(audio.paused).toBe(false)
  expect(host.getByRole('button', { name: 'Stop preview of Siren' })).toBeDefined()
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const list = within(screen.getByRole('listbox', { name: 'Voice' }))
  await user.click(list.getByRole('button', { name: 'Play preview of Ryan' }))
  expect(audio.src).toBe('citadex-media://voices/ryan/preview.wav')
  expect(list.getByRole('button', { name: 'Stop preview of Ryan' })).toBeDefined()
  await user.keyboard('{Escape}')
  expect(audio.paused).toBe(true)
  expect(host.getByRole('button', { name: 'Voice' }).textContent).toBe('Siren')
})

test('removing a previewing Host and closing the Sheet stop playback', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  openSheet([], onClose)
  await screen.findByRole('group', { name: 'Host 1' })
  const counts = within(screen.getByRole('group', { name: 'Hosts' }))
  await user.click(counts.getByRole('button', { name: '4' }))
  await user.click(within(screen.getByRole('group', { name: 'Host 4' })).getByRole('button', { name: 'Play preview of Lauren' }))
  const audio = FakeAudio.instances[0]
  expect(audio.paused).toBe(false)
  await user.click(counts.getByRole('button', { name: '2' }))
  expect(audio.paused).toBe(true)
  expect(screen.queryByRole('button', { name: /Stop preview/ })).toBeNull()
  await user.click(within(screen.getByRole('group', { name: 'Host 1' })).getByRole('button', { name: 'Play preview of Siren' }))
  expect(audio.paused).toBe(false)
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(audio.paused).toBe(true)
  expect(onClose).toHaveBeenCalled()
})

test('changing or resetting a Voice stops previews for either affected Host', async () => {
  const user = userEvent.setup()
  openSheet()
  const first = within(await screen.findByRole('group', { name: 'Host 1' }))
  const audio = FakeAudio.instances[0]
  await user.click(first.getByRole('button', { name: 'Play preview of Siren' }))
  await user.click(first.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /Lauren/ }))
  expect(audio.paused).toBe(true)
  await user.click(first.getByRole('button', { name: 'Play preview of Lauren' }))
  await user.click(first.getByRole('button', { name: 'More options for Host 1' }))
  await user.click(screen.getByRole('menuitem', { name: 'Reset to default' }))
  expect(audio.paused).toBe(true)
  await user.click(first.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /David.*used by Host 2/ }))
  await user.click(within(screen.getByRole('group', { name: 'Host 2' })).getByRole('button', { name: 'Play preview of Siren' }))
  await user.click(first.getByRole('button', { name: 'More options for Host 1' }))
  await user.click(screen.getByRole('menuitem', { name: 'Reset to default' }))
  expect(audio.paused).toBe(true)
  expect(screen.queryByRole('button', { name: /Stop preview/ })).toBeNull()
})
