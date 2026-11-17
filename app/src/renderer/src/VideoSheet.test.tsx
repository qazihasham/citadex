// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import type { Source } from '../../shared/citadex'
import type { Job } from '../../shared/jobs'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { ToastProvider } from './components'
import { VideoSheet } from './VideoSheet'

const source: Source = { id: 'source-1', sha256: 'hash', originalFilename: 'Methods.pdf', storedPath: 'D:/Library/Methods.pdf', type: 'pdf', userTitle: null, parserTitle: null, propertyTitle: null, title: 'Methods', state: 'ready', error: null, missingOnDisk: false, created: '2026-03-18T12:00:00.000Z' }
const theme = { id: 'paper', name: 'Paper', description: '', tokens: {}, defaultIllustrationStyle: 'soft-3d-clay', illustrationPalette: '', builtin: true }
const style = { id: 'soft-3d-clay', name: 'Soft 3D Clay', phrase: 'soft clay', sheet: null, builtin: true }
const secondTheme = { ...theme, id: 'chalk', name: 'Chalk', defaultIllustrationStyle: 'pencil' }
const secondStyle = { id: 'pencil', name: 'Pencil', phrase: 'pencil', sheet: null, builtin: true }
const voices = [{ id: 'david', name: 'David', description: 'Friendly', previewUrl: 'x' }, { id: 'ryan', name: 'Ryan', description: 'Steady', previewUrl: 'y' }]

function stub(lengthMinutes = 10) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  vi.stubGlobal('citadex', {
    workspace: { studioSourceSelection: vi.fn(async () => ['source-1']), setStudioSourceSelection: vi.fn(async () => {}) },
    settings: {
      slidesDefaults: vi.fn(async () => ({ slideCount: 12, instructions: 'Use concise bullets.' })),
      videoDefaults: vi.fn(async () => ({ presenterVoiceId: 'ryan', lengthMinutes, format: '16:9', teachingStyle: 'Standard' })),
    },
    voices: { list: vi.fn(async () => voices) },
    artifactThemes: { list: vi.fn(async () => [theme, secondTheme]), getDefault: vi.fn(async () => theme), listStyles: vi.fn(async () => [style, secondStyle]) },
    setup: { illustrationModelsAvailable: vi.fn(async () => true) },
    jobs: { startVideo: vi.fn(async () => ({})) },
  })
}
beforeEach(() => stub())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function openSheet(onClose = () => {}, sources: Source[] = [source]) {
  return render(<ToastProvider><VideoSheet notebookId="notebook-1" sources={sources} onClose={onClose} onRetrySource={() => {}} /></ToastProvider>)
}
const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed')

test('shows the fields in order with defaults from Settings', async () => {
  openSheet()
  const dialog = await screen.findByRole('dialog', { name: 'Video' })
  await screen.findByRole('group', { name: 'Length' })
  const order = ['Length', 'Format', 'Artifact theme', 'Illustration style', 'Presenter', 'Teaching style', 'Show citations in the video', 'Focus (optional)', 'Slide instructions', 'Sources']
  const nodes = order.map(name => {
    const node = within(dialog).queryByRole('group', { name }) ?? within(dialog).queryByRole('combobox', { name }) ?? within(dialog).queryByRole('button', { name }) ?? within(dialog).queryByRole('checkbox', { name }) ?? within(dialog).queryByRole('textbox', { name })
    expect(node, name).not.toBeNull()
    return node as HTMLElement
  })
  for (let i = 1; i < nodes.length; i++) expect(nodes[i - 1].compareDocumentPosition(nodes[i]) & Node.DOCUMENT_POSITION_FOLLOWING, order[i]).toBeTruthy()
  expect(pressed('10 min')).toBe('true')
  expect(pressed('16:9')).toBe('true')
  expect(pressed('Standard')).toBe('true')
  expect(screen.getByRole('button', { name: 'Presenter' }).textContent).toContain('Ryan')
  expect(screen.getByRole('combobox', { name: 'Artifact theme' }).textContent).toContain('Paper')
  expect(screen.getByRole('combobox', { name: 'Illustration style' }).textContent).toContain('Soft 3D Clay')
  expect(screen.getByRole('checkbox', { name: 'Show citations in the video' }).getAttribute('aria-checked')).toBe('false')
  expect((screen.getByRole('textbox', { name: 'Slide instructions' }) as HTMLTextAreaElement).value).toBe('Use concise bullets.')
  expect(screen.getAllByRole('button', { name: 'Generate now' })).toHaveLength(1)
  expect(dialog.textContent).not.toMatch(/estimate/i)
})

test('a saved Custom length shows the Custom field', async () => {
  cleanup(); stub(12)
  openSheet()
  expect(await screen.findByRole('spinbutton', { name: 'Length in minutes' })).toBeDefined()
  expect((screen.getByRole('spinbutton', { name: 'Length in minutes' }) as HTMLInputElement).value).toBe('12')
  expect(pressed('Custom')).toBe('true')
})

test('Custom length must be a whole number of minutes from 1 to 60', async () => {
  const user = userEvent.setup()
  openSheet()
  await user.click(await screen.findByRole('button', { name: 'Custom' }))
  const field = screen.getByRole('spinbutton', { name: 'Length in minutes' })
  await user.clear(field)
  await user.type(field, '61')
  expect(await screen.findByText('Enter 1 to 60 minutes')).toBeDefined()
  expect((screen.getByRole('button', { name: 'Generate now' }) as HTMLButtonElement).disabled).toBe(true)
  await user.clear(field)
  await user.type(field, '2.5')
  expect(screen.getByText('Enter 1 to 60 minutes')).toBeDefined()
  await user.clear(field)
  await user.type(field, '45')
  expect(screen.queryByText('Enter 1 to 60 minutes')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startVideo).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ lengthMinutes: 45 })))
})

test('starts a Video Job with every option and closes', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  openSheet(onClose)
  await user.click(await screen.findByRole('button', { name: '25 min' }))
  await user.click(screen.getByRole('button', { name: '9:16' }))
  await user.click(screen.getByRole('button', { name: 'Expert' }))
  await user.click(screen.getByRole('combobox', { name: 'Artifact theme' }))
  await user.click(await screen.findByRole('option', { name: 'Chalk' }))
  await user.click(screen.getByRole('button', { name: 'Presenter' }))
  await user.click(await screen.findByRole('option', { name: /David/ }))
  await user.click(screen.getByRole('checkbox', { name: 'Show citations in the video' }))
  await user.type(screen.getByRole('textbox', { name: 'Focus (optional)' }), '  Compare methods  ')
  await user.clear(screen.getByRole('textbox', { name: 'Slide instructions' }))
  await user.type(screen.getByRole('textbox', { name: 'Slide instructions' }), 'Short phrases.')
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startVideo).toHaveBeenCalledWith('notebook-1', {
    sourceIds: ['source-1'], focus: 'Compare methods', slideInstructions: 'Short phrases.', themeId: 'chalk', illustrationStyleId: 'pencil',
    lengthMinutes: 25, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'david', showCitations: true,
  }))
  expect(onClose).toHaveBeenCalledOnce()
})

test('sends Settings defaults and omits an empty Focus', async () => {
  const user = userEvent.setup()
  openSheet()
  await user.click(await screen.findByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startVideo).toHaveBeenCalled())
  const sent = vi.mocked(window.citadex.jobs.startVideo).mock.calls[0][1]
  expect(sent).not.toHaveProperty('focus')
  expect(sent).toMatchObject({ lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard', presenterVoiceId: 'ryan', showCitations: false })
})

test('unticking a Source saves the selection; non-ready Sources are not sent', async () => {
  const user = userEvent.setup()
  const second = { ...source, id: 'source-2', title: 'Results' }
  const reading = { ...source, id: 'reading', title: 'Reading', state: 'reading' as const }
  window.citadex.workspace.studioSourceSelection = vi.fn(async () => ['source-1', 'source-2', 'reading'])
  openSheet(() => {}, [source, second, reading])
  const dialog = await screen.findByRole('dialog', { name: 'Video' })
  await user.click(within(dialog).getByRole('checkbox', { name: 'Include Methods' }))
  expect(window.citadex.workspace.setStudioSourceSelection).toHaveBeenCalledWith('notebook-1', ['source-2', 'reading'])
  await user.click(within(dialog).getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startVideo).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ sourceIds: ['source-2'] })))
})

test('keeps the sheet open and shows a toast when startVideo fails', async () => {
  const user = userEvent.setup()
  window.citadex.jobs.startVideo = vi.fn(async () => { throw new Error('nope') })
  openSheet()
  await user.click(await screen.findByRole('button', { name: 'Generate now' }))
  expect(await screen.findByText('Could not start Video. Try again.')).toBeDefined()
  expect(screen.getByRole('dialog', { name: 'Video' })).toBeDefined()
})

test('disables Generate now while starting and with no selected Sources', async () => {
  const user = userEvent.setup()
  let resolveStart: (() => void) | undefined
  window.citadex.jobs.startVideo = vi.fn((): Promise<Job> => new Promise(resolve => { resolveStart = () => resolve({} as Job) }))
  openSheet()
  const generate = await screen.findByRole('button', { name: 'Generate now' })
  await user.click(generate)
  await waitFor(() => expect((generate as HTMLButtonElement).disabled).toBe(true))
  resolveStart?.()
  cleanup()
  window.citadex.workspace.studioSourceSelection = vi.fn(async () => [])
  openSheet()
  expect((await screen.findByRole('button', { name: 'Generate now' }) as HTMLButtonElement).disabled).toBe(true)
})

test('explains when the Illustration model is unavailable', async () => {
  window.citadex.setup.illustrationModelsAvailable = vi.fn(async () => false)
  openSheet()
  expect(await screen.findByText('This video will be made without Illustrations.')).toBeDefined()
})
