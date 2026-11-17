// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import type { Source } from '../../shared/citadex'
import type { Job } from '../../shared/jobs'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { ToastProvider } from './components'
import { SlidesSheet } from './SlidesSheet'

const source: Source = { id: 'source-1', sha256: 'hash', originalFilename: 'Methods.pdf', storedPath: 'D:/Library/Methods.pdf', type: 'pdf', userTitle: null, parserTitle: null, propertyTitle: null, title: 'Methods', state: 'ready', error: null, missingOnDisk: false, created: '2026-03-18T12:00:00.000Z' }
const theme = { id: 'paper', name: 'Paper', description: '', tokens: {}, defaultIllustrationStyle: 'soft-3d-clay', illustrationPalette: '', builtin: true }
const style = { id: 'soft-3d-clay', name: 'Soft 3D Clay', phrase: 'soft clay', sheet: null, builtin: true }
const secondTheme = { ...theme, id: 'chalk', name: 'Chalk', defaultIllustrationStyle: 'pencil' }
const secondStyle = { id: 'pencil', name: 'Pencil', phrase: 'pencil', sheet: null, builtin: true }

beforeEach(() => {
  vi.stubGlobal('citadex', {
    workspace: { studioSourceSelection: vi.fn(async () => ['source-1']), setStudioSourceSelection: vi.fn(async () => {}) },
    settings: { slidesDefaults: vi.fn(async () => ({ slideCount: 12, instructions: 'Use concise bullets.' })) },
    artifactThemes: { list: vi.fn(async () => [theme, secondTheme]), getDefault: vi.fn(async () => theme), listStyles: vi.fn(async () => [style, secondStyle]), snapshot: vi.fn(async (themeId, styleId) => ({ theme: { ...theme, ...(themeId === 'chalk' ? secondTheme : {}) }, style: { ...style, ...(styleId === 'pencil' ? secondStyle : {}) } })) },
    setup: { illustrationModelsAvailable: vi.fn(async () => true) },
    jobs: { startSlides: vi.fn(async () => ({})) },
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const reasonOf = (control: HTMLElement) => control.getAttribute('aria-disabled') === 'true' ? (control.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent).filter(Boolean).join(' ') : undefined

function openSheet(onClose = () => {}, sources: Source[] = [source]) {
  return render(<ToastProvider><SlidesSheet notebookId="notebook-1" sources={sources} onClose={onClose} onRetrySource={() => {}} /></ToastProvider>)
}

test('loads Slides defaults, theme and style and marks the default theme', async () => {
  const user = userEvent.setup()
  openSheet()
  expect(await screen.findByRole('dialog', { name: 'Slides' })).toBeDefined()
  expect(await screen.findByRole('group', { name: 'Slide count' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'About 12' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('combobox', { name: 'Artifact theme' }).textContent).toContain('Paper')
  await user.click(screen.getByRole('combobox', { name: 'Artifact theme' }))
  expect(await screen.findByRole('option', { name: 'Paper (Default)' })).toBeDefined()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('combobox', { name: 'Illustration style' }).textContent).toContain('Soft 3D Clay')
  expect((screen.getByRole('textbox', { name: 'Slide instructions' }) as HTMLTextAreaElement).value).toBe('Use concise bullets.')
  expect(screen.getByRole('button', { name: 'Generate now' })).toBeDefined()
})

test('changing the Artifact theme resets Illustration style to that theme default', async () => {
  const user = userEvent.setup()
  openSheet()
  const themeSelect = await screen.findByRole('combobox', { name: 'Artifact theme' })
  await user.click(themeSelect)
  await user.click(await screen.findByRole('option', { name: 'Chalk' }))
  expect(screen.getByRole('combobox', { name: 'Illustration style' }).textContent).toContain('Pencil')
})

test('requires a ready selected Source and starts a Slides Job with the chosen settings', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  openSheet(onClose)
  const generate = await screen.findByRole('button', { name: 'Generate now' })
  expect((generate as HTMLButtonElement).disabled).toBe(false)
  await user.click(screen.getByRole('button', { name: 'About 20' }))
  await user.type(screen.getByRole('textbox', { name: 'Focus (optional)' }), '  Compare methods  ')
  await user.clear(screen.getByRole('textbox', { name: 'Slide instructions' }))
  await user.type(screen.getByRole('textbox', { name: 'Slide instructions' }), 'Use short, precise phrases.')
  await user.click(generate)
  await waitFor(() => expect(window.citadex.jobs.startSlides).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ slideCount: 20, sourceIds: ['source-1'], focus: 'Compare methods', slideInstructions: 'Use short, precise phrases.', themeId: 'paper', illustrationStyleId: 'soft-3d-clay' })))
  expect(vi.mocked(window.citadex.jobs.startSlides).mock.calls[0][1]).not.toHaveProperty('snapshot')
  expect(onClose).toHaveBeenCalledOnce()
})

test.each([8, 12, 20] as const)('sends the selected count %i to startSlides', async count => {
  const user = userEvent.setup()
  openSheet()
  const button = await screen.findByRole('button', { name: `About ${count}` })
  await user.click(button)
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startSlides).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ slideCount: count })))
})

test('omits an empty Focus from the Slides input', async () => {
  const user = userEvent.setup()
  openSheet()
  await user.click(await screen.findByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startSlides).toHaveBeenCalled())
  expect(vi.mocked(window.citadex.jobs.startSlides).mock.calls[0][1]).not.toHaveProperty('focus')
})

test('unticking a Source saves the Studio selection and excludes it from the request', async () => {
  const user = userEvent.setup()
  const secondSource = { ...source, id: 'source-2', title: 'Results' }
  window.citadex.workspace.studioSourceSelection = vi.fn(async () => ['source-1', 'source-2'])
  openSheet(() => {}, [source, secondSource])
  const dialog = await screen.findByRole('dialog', { name: 'Slides' })
  await user.click(within(dialog).getByRole('checkbox', { name: 'Include Methods' }))
  expect(window.citadex.workspace.setStudioSourceSelection).toHaveBeenCalledWith('notebook-1', ['source-2'])
  await user.click(within(dialog).getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startSlides).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ sourceIds: ['source-2'] })))
})

test('does not send non-ready Sources', async () => {
  const reading = { ...source, id: 'reading', title: 'Reading', state: 'reading' as const }
  window.citadex.workspace.studioSourceSelection = vi.fn(async () => ['source-1', 'reading'])
  openSheet(() => {}, [source, reading])
  const dialog = await screen.findByRole('dialog', { name: 'Slides' })
  expect(within(dialog).getByRole('checkbox', { name: 'Include Reading' }).getAttribute('aria-disabled')).toBe('true')
  await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startSlides).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ sourceIds: ['source-1'] })))
})

test('keeps the sheet open and shows a toast when startSlides fails', async () => {
  const user = userEvent.setup()
  window.citadex.jobs.startSlides = vi.fn(async () => { throw new Error('Queue unavailable') })
  openSheet()
  await user.click(await screen.findByRole('button', { name: 'Generate now' }))
  expect(await screen.findByText('Could not start Slides. Try again.')).toBeDefined()
  expect(screen.getByRole('dialog', { name: 'Slides' })).toBeDefined()
})

test('disables Generate now while a Slides Job is starting', async () => {
  const user = userEvent.setup()
  let resolveStart: (() => void) | undefined
  window.citadex.jobs.startSlides = vi.fn((): Promise<Job> => new Promise(resolve => { resolveStart = () => resolve({} as Job) }))
  openSheet()
  const generate = await screen.findByRole('button', { name: 'Generate now' })
  await user.click(generate)
  await waitFor(() => expect((generate as HTMLButtonElement).disabled).toBe(true))
  resolveStart?.()
})

test('disables generation when no ready selected Sources remain', async () => {
  window.citadex.workspace.studioSourceSelection = vi.fn(async () => [])
  openSheet()
  await screen.findByRole('group', { name: 'Slide count' })
  await waitFor(() => expect(reasonOf(screen.getByRole('button', { name: 'Generate now' }))).toBe('Choose at least one Source'))
})


test('explains when the Illustration model is unavailable', async () => {
  window.citadex.setup.illustrationModelsAvailable = vi.fn(async () => false)
  openSheet()
  const style = await screen.findByRole('combobox', { name: 'Illustration style' })
  await waitFor(() => expect(style.getAttribute('aria-disabled')).toBe('true'))
  expect(reasonOf(style)).toBe('No Illustration model. Download it in Settings.')
  expect(screen.queryByText('This deck will be made without Illustrations.')).toBeNull()
})

test('instructions are hints and placeholders show examples', async () => {
  openSheet()
  const focus = await screen.findByRole('textbox', { name: 'Focus (optional)' })
  const instructions = screen.getByRole('textbox', { name: 'Slide instructions' })
  const hintOf = (field: HTMLElement) => document.getElementById(field.getAttribute('aria-describedby')!.split(' ').find(id => id.endsWith('-hint'))!)?.textContent
  expect(focus.getAttribute('placeholder')).not.toMatch(/^(What|How) should/)
  expect(instructions.getAttribute('placeholder')).not.toMatch(/^(What|How) should/)
  expect(hintOf(focus)).toBe('What the deck should focus on')
  expect(hintOf(instructions)).toBe('How slide text should read')
})
