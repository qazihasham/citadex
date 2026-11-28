// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import type { Artifact, Source, SourceImportOutcome } from '../../shared/citadex'
import type { Job } from '../../shared/jobs'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { ToastProvider } from './components'
import { VideoSheet, type VideoDeckChoice } from './VideoSheet'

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
    jobs: { startVideo: vi.fn(async () => ({})), startSlidesVideo: vi.fn(async () => ({})), startDeckVideo: vi.fn(async () => ({})) },
    library: { browseFiles: vi.fn(async () => ['D:/decks/Talk.pptx']) },
    artifacts: { getSlides: vi.fn(async () => ({ deck: { slides: new Array(40).fill({}) } })) },
  })
}
beforeEach(() => stub())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const deckSource: Source = { ...source, id: 'deck-1', originalFilename: 'Talk.pptx', type: 'pptx', title: 'Talk', pageCount: 40 }
const deckArtifact: Artifact = { id: 'slides-1', notebookId: 'notebook-1', kind: 'slides', title: 'Methods deck', created: '2026-11-11T12:00:00.000Z', durationSeconds: 0, sourceIds: ['source-1'] }
const importOk = (extra: Source): SourceImportOutcome[] => [{ outcome: 'added', source: extra }]
type SheetExtra = { onImport?: (paths: string[], notebookOnly: boolean) => Promise<SourceImportOutcome[]>; initialDeck?: VideoDeckChoice; deckArtifact?: Artifact }
function openSheet(onClose = () => {}, sources: Source[] = [source], extra: SheetExtra = {}) {
  return render(<ToastProvider><VideoSheet notebookId="notebook-1" sources={sources} onClose={onClose} onRetrySource={() => {}} onImport={extra.onImport ?? (async () => [])} initialDeck={extra.initialDeck} deckArtifact={extra.deckArtifact} /></ToastProvider>)
}
async function openDeckMode(user: ReturnType<typeof userEvent.setup>, onClose = () => {}, sources: Source[] = [source], extra: SheetExtra = {}) {
  openSheet(onClose, sources, extra)
  await user.click(await screen.findByRole('button', { name: 'Explain a slide deck' }))
}
const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed')
const reasonOf = (control: HTMLElement) => control.getAttribute('aria-disabled') === 'true' ? (control.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent).filter(Boolean).join(' ') : undefined
const generateButton = () => screen.getByRole('button', { name: 'Generate now' })

test('shows the fields in order with defaults from Settings', async () => {
  openSheet()
  const dialog = await screen.findByRole('dialog', { name: 'Video' })
  await screen.findByRole('group', { name: 'Length' })
  const order = ['Length', 'Format', 'Artifact theme', 'Illustration style', 'Presenter', 'Teaching style', 'Show citations in the video', 'Show the laser pointer', 'Focus (optional)', 'Slide instructions', 'Sources']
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
  expect(screen.getByRole('checkbox', { name: 'Show the laser pointer' }).getAttribute('aria-checked')).toBe('true')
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
  expect((await screen.findAllByText('Enter 1 to 60 minutes')).length).toBeGreaterThan(0)
  expect(reasonOf(generateButton())).toBe('Enter 1 to 60 minutes')
  await user.clear(field)
  await user.type(field, '2.5')
  expect(screen.getAllByText('Enter 1 to 60 minutes').length).toBeGreaterThan(0)
  await user.clear(field)
  await user.type(field, '45')
  expect(screen.queryAllByText('Enter 1 to 60 minutes')).toHaveLength(0)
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
  await user.click(screen.getByRole('checkbox', { name: 'Show the laser pointer' }))
  await user.type(screen.getByRole('textbox', { name: 'Focus (optional)' }), '  Compare methods  ')
  await user.clear(screen.getByRole('textbox', { name: 'Slide instructions' }))
  await user.type(screen.getByRole('textbox', { name: 'Slide instructions' }), 'Short phrases.')
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startVideo).toHaveBeenCalledWith('notebook-1', {
    sourceIds: ['source-1'], focus: 'Compare methods', slideInstructions: 'Short phrases.', themeId: 'chalk', illustrationStyleId: 'pencil',
    lengthMinutes: 25, format: '9:16', teachingStyle: 'Expert', presenterVoiceId: 'david', showCitations: true, showLaser: false,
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
  expect(sent).toMatchObject({ lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard', presenterVoiceId: 'ryan', showCitations: false, showLaser: true })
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
  await screen.findByRole('group', { name: 'Length' })
  await waitFor(() => expect(reasonOf(generateButton())).toBe('Choose at least one Source'))
})

test('Generate now names its first unmet reason: Source, Presenter, then length', async () => {
  window.citadex.workspace.studioSourceSelection = vi.fn(async () => [])
  window.citadex.settings.videoDefaults = vi.fn(async () => ({ presenterVoiceId: '', lengthMinutes: 0, format: '16:9', teachingStyle: 'Standard' })) as never
  const user = userEvent.setup()
  openSheet()
  await screen.findByRole('group', { name: 'Length' })
  await waitFor(() => expect(reasonOf(generateButton())).toBe('Choose at least one Source'))
  await user.click(screen.getByRole('checkbox', { name: 'Include Methods' }))
  await waitFor(() => expect(reasonOf(generateButton())).toBe('Choose a Presenter'))
  await user.click(screen.getByRole('button', { name: 'Presenter' }))
  await user.click(await screen.findByRole('option', { name: /David/ }))
  await waitFor(() => expect(reasonOf(generateButton())).toBe('Enter 1 to 60 minutes'))
  await user.clear(screen.getByRole('spinbutton', { name: 'Length in minutes' }))
  await user.type(screen.getByRole('spinbutton', { name: 'Length in minutes' }), '12')
  await waitFor(() => expect(generateButton().getAttribute('aria-disabled')).toBeNull())
})

test('explains when the Illustration model is unavailable', async () => {
  window.citadex.setup.illustrationModelsAvailable = vi.fn(async () => false)
  openSheet()
  const style = await screen.findByRole('combobox', { name: 'Illustration style' })
  await waitFor(() => expect(style.getAttribute('aria-disabled')).toBe('true'))
  expect(reasonOf(style)).toBe('No Illustration model. Download it in Settings.')
  expect(screen.queryByText('This video will be made without Illustrations.')).toBeNull()
})

async function chooseDeck(user: ReturnType<typeof userEvent.setup>, name = 'Talk') {
  await user.click(screen.getByRole('combobox', { name: 'Slide deck' }))
  await user.click(await screen.findByRole('option', { name }))
}

test('the mode switch shows the deck fields and hides theme, Illustration style and Slide instructions', async () => {
  const user = userEvent.setup()
  openSheet(() => {}, [source, deckSource])
  await screen.findByRole('group', { name: 'Length' })
  expect(pressed('From Sources')).toBe('true')
  expect(screen.queryByRole('combobox', { name: 'Slide deck' })).toBeNull()
  expect(screen.getByRole('combobox', { name: 'Artifact theme' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Explain a slide deck' }))
  expect(screen.getByRole('combobox', { name: 'Slide deck' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Upload a deck' })).toBeDefined()
  for (const name of ['Artifact theme', 'Illustration style']) expect(screen.queryByRole('combobox', { name })).toBeNull()
  expect(screen.queryByRole('textbox', { name: 'Slide instructions' })).toBeNull()
  for (const name of ['Length', 'Format', 'Teaching style']) expect(screen.getByRole('group', { name })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Presenter' })).toBeDefined()
  expect(screen.getByRole('checkbox', { name: 'Show citations in the video' })).toBeDefined()
  expect(screen.getByRole('checkbox', { name: 'Show the laser pointer' }).getAttribute('aria-checked')).toBe('true')
  expect(screen.getByRole('textbox', { name: 'Focus (optional)' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'From Sources' }))
  expect(screen.getByRole('combobox', { name: 'Artifact theme' })).toBeDefined()
})

test('the Slide deck Select lists PDF and PPTX Sources only', async () => {
  const user = userEvent.setup()
  const sheet = { ...source, id: 'sheet', type: 'xlsx' as const, title: 'Numbers' }
  await openDeckMode(user, () => {}, [source, deckSource, sheet])
  await user.click(screen.getByRole('combobox', { name: 'Slide deck' }))
  expect((await screen.findAllByRole('option')).map(option => option.textContent)).toEqual(['Methods', 'Talk'])
})

test('a deck Source starts Slides to video with the other Sources, never the deck itself', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  await openDeckMode(user, onClose, [source, deckSource])
  expect(reasonOf(generateButton())).toBe('Choose a deck')
  await chooseDeck(user)
  expect(generateButton().getAttribute('aria-disabled')).toBeNull()
  await user.click(screen.getByRole('button', { name: '25 min' }))
  await user.type(screen.getByRole('textbox', { name: 'Focus (optional)' }), ' Key results ')
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startSlidesVideo).toHaveBeenCalledWith('notebook-1', {
    deckSourceId: 'deck-1', sourceIds: ['source-1'], focus: 'Key results', lengthMinutes: 25, format: '16:9', teachingStyle: 'Standard', presenterVoiceId: 'ryan', showCitations: false, showLaser: true,
  }))
  expect(window.citadex.jobs.startVideo).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalledOnce()
})

test('Generate waits until the deck Source is Ready', async () => {
  const user = userEvent.setup()
  await openDeckMode(user, () => {}, [source, { ...deckSource, state: 'reading' }])
  await chooseDeck(user)
  expect(reasonOf(generateButton())).toBe('Reading this deck')
  const hint = screen.getByText(/^Reading this deck/, { selector: 'p' })
  expect(screen.getByRole('combobox', { name: 'Slide deck' }).getAttribute('aria-describedby')).toContain(hint.id)
  const row = screen.getByRole('button', { name: 'Upload a deck' }).closest('div.flex.items-end') as HTMLElement
  expect(row.contains(hint)).toBe(false)
  expect(hint.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  expect(hint.className).toContain('text-ink-subtle')
  expect(screen.queryByText(/Generate is available when it finishes/)).toBeNull()
})

test('reading progress shows as the Slide deck hint', async () => {
  const user = userEvent.setup()
  await openDeckMode(user, () => {}, [source, { ...deckSource, state: 'reading', progress: { current: 10, total: 40 } }])
  await chooseDeck(user)
  expect(screen.getByText('Reading this deck \u00b7 25%', { selector: 'p' })).toBeDefined()
})

test('deck mode puts the Slide deck Select and a small Upload a deck Button in one row, with the Keep checkbox flush under it', async () => {
  const user = userEvent.setup()
  await openDeckMode(user, () => {}, [source, deckSource])
  const select = screen.getByRole('combobox', { name: 'Slide deck' })
  const upload = screen.getByRole('button', { name: 'Upload a deck' })
  const row = upload.closest('div.flex.items-end') as HTMLElement
  expect(row).not.toBeNull()
  expect(row.className).toContain('gap-2')
  expect(row.contains(select)).toBe(true)
  expect(upload.className).not.toMatch(/\bw-full\b/)
  const keep = screen.getByRole('checkbox', { name: "Keep in this Notebook only (don't add to the Library)" })
  expect(keep.getAttribute('aria-checked')).toBe('true')
  expect(row.contains(keep)).toBe(false)
  expect(row.compareDocumentPosition(keep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(keep.className).toContain('-mx-3')
  expect(screen.queryByRole('checkbox', { name: 'Notebook only' })).toBeNull()
})

test('Make video: the Slides Artifact is chosen and starts Make video from the Artifact', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  openSheet(onClose, [source], { initialDeck: { kind: 'artifact', id: 'slides-1' }, deckArtifact })
  expect(await screen.findByRole('combobox', { name: 'Slide deck' })).toBeDefined()
  expect(pressed('Explain a slide deck')).toBe('true')
  expect(screen.getByRole('combobox', { name: 'Slide deck' }).textContent).toContain('Methods deck')
  await user.click(screen.getByRole('checkbox', { name: 'Show citations in the video' }))
  await user.click(screen.getByRole('checkbox', { name: 'Show the laser pointer' }))
  await user.click(await screen.findByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startDeckVideo).toHaveBeenCalledWith('notebook-1', {
    slidesArtifactId: 'slides-1', lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard', presenterVoiceId: 'ryan', showCitations: true, showLaser: false,
  }))
  expect(onClose).toHaveBeenCalledOnce()
})

test('Upload a deck imports Notebook only by default and chooses the new deck', async () => {
  const user = userEvent.setup()
  const onImport = vi.fn(async () => importOk({ ...deckSource, id: 'new-deck', title: 'Talk', state: 'ready' }))
  await openDeckMode(user, () => {}, [source], { onImport })
  expect(screen.getByRole('checkbox', { name: "Keep in this Notebook only (don't add to the Library)" }).getAttribute('aria-checked')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'Upload a deck' }))
  await waitFor(() => expect(onImport).toHaveBeenCalledWith(['D:/decks/Talk.pptx'], true))
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Slide deck' }).textContent).toContain('Talk'))
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  await waitFor(() => expect(window.citadex.jobs.startSlidesVideo).toHaveBeenCalledWith('notebook-1', expect.objectContaining({ deckSourceId: 'new-deck' })))
})

test('unticking Notebook only adds the uploaded deck to the Library', async () => {
  const user = userEvent.setup()
  const onImport = vi.fn(async () => importOk({ ...deckSource, id: 'new-deck', state: 'queued' }))
  await openDeckMode(user, () => {}, [source], { onImport })
  await user.click(screen.getByRole('checkbox', { name: "Keep in this Notebook only (don't add to the Library)" }))
  await user.click(screen.getByRole('button', { name: 'Upload a deck' }))
  await waitFor(() => expect(onImport).toHaveBeenCalledWith(['D:/decks/Talk.pptx'], false))
  await waitFor(() => expect(reasonOf(generateButton())).toBe('Reading this deck'))
})

test('warns about too many slides per minute above the threshold, not at or below it', async () => {
  const user = userEvent.setup()
  const note = /slides in \d+ minutes is about/
  await openDeckMode(user, () => {}, [source, { ...deckSource, pageCount: 41 }])
  await chooseDeck(user)
  const warning = screen.getByRole('alert')
  expect(warning.textContent).toContain('41 slides in 10 minutes is about 15 seconds each. Choose a longer length.')
  expect(warning.textContent).not.toContain('?')
  expect(warning.className).toContain('border-warning')
  await user.click(screen.getByRole('button', { name: '15 min' }))
  expect(screen.queryByText(note)).toBeNull()
  cleanup(); stub()
  await openDeckMode(user, () => {}, [source, { ...deckSource, pageCount: 40 }])
  await chooseDeck(user)
  expect(screen.queryByText(note)).toBeNull()
})

test('a Slides Artifact uses its slide count for the warning', async () => {
  vi.mocked(window.citadex.artifacts.getSlides).mockResolvedValue({ deck: { slides: new Array(41).fill({}) } } as never)
  openSheet(() => {}, [source], { initialDeck: { kind: 'artifact', id: 'slides-1' }, deckArtifact })
  expect((await screen.findByRole('alert')).textContent).toContain('41 slides in 10 minutes is about 15 seconds each. Choose a longer length.')
})

test('a Slides Artifact hides Sources and Focus; a deck Source keeps them', async () => {
  openSheet(() => {}, [source], { initialDeck: { kind: 'artifact', id: 'slides-1' }, deckArtifact })
  await screen.findByRole('combobox', { name: 'Slide deck' })
  expect(screen.queryByRole('textbox', { name: 'Focus (optional)' })).toBeNull()
  expect(screen.queryByRole('group', { name: 'Sources' })).toBeNull()
  cleanup(); stub()
  const user = userEvent.setup()
  await openDeckMode(user, () => {}, [source, deckSource])
  await chooseDeck(user)
  expect(screen.getByRole('textbox', { name: 'Focus (optional)' })).toBeDefined()
  expect(screen.getByRole('group', { name: 'Sources' })).toBeDefined()
})

test('the warning sits under Length and the Format control follows it', async () => {
  const user = userEvent.setup()
  await openDeckMode(user, () => {}, [source, { ...deckSource, pageCount: 41 }])
  await chooseDeck(user)
  const length = screen.getByRole('group', { name: 'Length' })
  const warning = screen.getByRole('alert')
  expect(length.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(warning.compareDocumentPosition(screen.getByRole('group', { name: 'Format' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('instructions are hints and placeholders show examples', async () => {
  openSheet()
  const focus = await screen.findByRole('textbox', { name: 'Focus (optional)' })
  const instructions = screen.getByRole('textbox', { name: 'Slide instructions' })
  expect(focus.getAttribute('placeholder')).not.toMatch(/^(What|How) should/)
  expect(instructions.getAttribute('placeholder')).not.toMatch(/^(What|How) should/)
  expect(document.getElementById(focus.getAttribute('aria-describedby')!.split(' ').find(id => id.endsWith('-hint'))!)?.textContent).toBe('What the video should focus on')
  expect(document.getElementById(instructions.getAttribute('aria-describedby')!.split(' ').find(id => id.endsWith('-hint'))!)?.textContent).toBe('How slide text should read')
})

test('a voice preview error shows as a danger Alert', async () => {
  const play = vi.fn(async () => { throw new Error('no audio') })
  vi.stubGlobal('Audio', class { play = play; pause = vi.fn(); addEventListener = vi.fn(); removeEventListener = vi.fn(); set src(_value: string) {} })
  const user = userEvent.setup()
  openSheet()
  await user.click(await screen.findByRole('button', { name: 'Presenter' }))
  const preview = await screen.findAllByRole('button', { name: /Play preview of/ })
  await user.click(preview[0])
  const alert = await screen.findByRole('alert')
  expect(alert.className).toContain('border-danger')
})
