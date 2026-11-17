// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './components/test-utils'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Citadex, DefaultLineUp, HostCountOption, Voice } from '../../shared/citadex'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import { Settings } from './Settings'
import { Home } from './Home'
import { NotebookScreen } from './Notebook'

const voices: Voice[] = [
  { id: 'david', name: 'David', description: 'Friendly and relaxed', previewUrl: 'citadex-media://voices/david/preview.wav' },
  { id: 'siren', name: 'Siren', description: 'Warm and upbeat', previewUrl: 'citadex-media://voices/siren/preview.wav' },
  { id: 'ryan', name: 'Ryan', description: 'Warm and steady', previewUrl: 'citadex-media://voices/ryan/preview.wav' },
  { id: 'lauren', name: 'Lauren', description: 'Warm and articulate', previewUrl: 'citadex-media://voices/lauren/preview.wav' },
]
let defaultLineUp: DefaultLineUp
let countOptions: HostCountOption[]
let roleData: { id: string; name: string; instructions: string; predefined: boolean }[]
let roleUsage: { slot: 1 | 2 | 3 | 4; fallbackRole: { id: string; name: string } }[]
const paperTheme: ArtifactTheme = { id: 'paper', name: 'Paper', builtin: true, description: '', tokens: {}, defaultIllustrationStyle: 'vector', illustrationPalette: '' }
const vectorStyle: IllustrationStyle = { id: 'vector', name: 'Vector', phrase: '', sheet: null, builtin: true }

test('the Grounding switch reads and saves the app-wide setting', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.settings.get).mockImplementation(async key => key === 'grounding.enabled' ? '0' : null)
  render(<Settings onBack={() => {}} />)
  const toggle = await screen.findByRole('switch', { name: 'Check claims against Sources' })
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  await user.click(toggle)
  await waitFor(() => expect(window.citadex.settings.set).toHaveBeenCalledWith('grounding.enabled', '1'))
  expect(toggle.getAttribute('aria-checked')).toBe('true')
})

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
    { slot: 1, voiceId: 'david', roleId: 'lead' },
    { slot: 2, voiceId: 'siren', roleId: 'curious-co-host' },
    { slot: 3, voiceId: 'ryan', roleId: 'skeptic' },
    { slot: 4, voiceId: 'lauren', roleId: 'practitioner' },
  ] }
  countOptions = [{ hosts: 2, allowed: true }, { hosts: 3, allowed: true }, { hosts: 4, allowed: true }]
  roleData = [
    { id: 'lead', name: 'Lead', instructions: 'Guide the conversation.', predefined: true },
    { id: 'curious-co-host', name: 'Curious co-host', instructions: 'Ask questions.', predefined: true },
    { id: 'skeptic', name: 'Skeptic', instructions: 'Question evidence.', predefined: true },
    { id: 'practitioner', name: 'Practitioner', instructions: 'Connect to practice.', predefined: true },
  ]
  roleUsage = [{ slot: 1, fallbackRole: { id: 'curious-co-host', name: 'Curious co-host' } }]
  vi.stubGlobal('citadex', {
    artifactThemes: { list: vi.fn(async () => []), get: vi.fn(async () => null), update: vi.fn(), restore: vi.fn(), restoreIllustrationPalette: vi.fn(), create: vi.fn(), rename: vi.fn(), delete: vi.fn(), getDefault: vi.fn(async () => paperTheme), setDefault: vi.fn(async () => {}), listStyles: vi.fn(async () => [vectorStyle]), getStyle: vi.fn(async () => null), updateStyle: vi.fn(), restoreStyle: vi.fn(), createStyle: vi.fn(), renameStyle: vi.fn(), deleteStyle: vi.fn(), snapshot: vi.fn(), canDrawSample: vi.fn(async () => ({ available: false, reason: "No Illustration model" })), drawSample: vi.fn(async () => "") },
    artifacts: {
      list: vi.fn(async () => []), getPodcast: vi.fn(), getSlides: vi.fn(), exportSlides: vi.fn(), getVideo: vi.fn(), exportVideo: vi.fn(), rename: vi.fn(), trash: vi.fn(), onChanged: vi.fn(() => () => {}),
    },
    duplicates: { forSource: vi.fn(async () => null), keepBoth: vi.fn(async () => {}), replace: vi.fn(async () => {}) },
    setup: { paths: vi.fn(), check: vi.fn(async () => []), complete: vi.fn(async () => {}), illustrationModelsAvailable: vi.fn(async () => false) },
    illustrationModels: { zImageAvailable: vi.fn(async () => false), select: vi.fn(async () => {}), downloadZImage: vi.fn(async () => {}), cancelDownload: vi.fn(async () => {}), deleteZImage: vi.fn(async () => {}), onProgress: vi.fn(() => () => {}) },
    chat: { ask: vi.fn(), messages: vi.fn(async () => []), onProgress: vi.fn(() => () => {}) },
    library: { enrichNow: vi.fn(async () => {}), figures: vi.fn(async () => []), import: vi.fn(async () => []), importBibtex: vi.fn(async () => null), browseFiles: vi.fn(async () => []), browseFolder: vi.fn(async () => []), getPathForFile: vi.fn(() => ''), listNotebookSources: vi.fn(async () => []), listLibrary: vi.fn(async () => []), rename: vi.fn(), searchLibrary: vi.fn(async () => []), recentLibrarySources: vi.fn(async () => []), addToNotebook: vi.fn(), copyToNotebooks: vi.fn(), copyManyToNotebooks: vi.fn(), moveToNotebook: vi.fn(), addToLibraryAndCopy: vi.fn(), addToLibraryAndMove: vi.fn(), sourceUsage: vi.fn(async () => ({ notebooks: [] })), usageOfMany: vi.fn(async () => ({ sourceCount: 0, notebooks: [] })), deleteFromLibrary: vi.fn(), deleteManyFromLibrary: vi.fn(), removeFromNotebook: vi.fn(), retry: vi.fn(), reread: vi.fn(), locate: vi.fn(), addToLibrary: vi.fn(), details: vi.fn(), setDetails: vi.fn(), exportBibtex: vi.fn(async () => null), viewerSource: vi.fn(async () => ({ kind: 'missing' as const, title: 'Source', fileName: 'source.pdf', message: "Can't find source.pdf" })), onStateChange: vi.fn(() => () => {}) },
    workspace: { turnNoteIntoSource: vi.fn(), updateNoteSource: vi.fn(), noteSource: vi.fn(async () => null), create: vi.fn(), list: vi.fn(async () => []), recentNotebooks: vi.fn(async () => []), rename: vi.fn(), open: vi.fn(), listProjects: vi.fn(async () => []), createProject: vi.fn(), renameProject: vi.fn(), changeProjectColor: vi.fn(), moveToProject: vi.fn(), deleteProject: vi.fn(), deleteNotebook: vi.fn(), trash: vi.fn(async () => []), restoreTrashItem: vi.fn(), deleteForever: vi.fn(), emptyTrash: vi.fn(), listChats: vi.fn(async () => []), createChat: vi.fn(), renameChat: vi.fn(), setFirstQuestion: vi.fn(), deleteChat: vi.fn(), listNotes: vi.fn(async () => []), createNote: vi.fn(), getNote: vi.fn(), saveNote: vi.fn(), renameNote: vi.fn(), saveAnswerToNewNote: vi.fn(), appendAnswerToNote: vi.fn(), noteCitation: vi.fn(), deleteNote: vi.fn(async () => {}), chatSourceSelection: vi.fn(async () => []), setChatSourceSelection: vi.fn(), studioSourceSelection: vi.fn(async () => []), setStudioSourceSelection: vi.fn(), selectNewSourceInAllChats: vi.fn() },
    voices: { list: vi.fn(async () => voices) },
    lineUp: {
      getDefault: vi.fn(async () => structuredClone(defaultLineUp)),
      hostCountOptions: vi.fn(async () => structuredClone(countOptions)),
      setHostCount: vi.fn(async (hostCount) => { defaultLineUp.hostCount = hostCount; defaultLineUp.effectiveHostCount = hostCount }),
      setHost: vi.fn(async (slot, input) => {
        const host = defaultLineUp.hosts.find((host) => host.slot === slot)!
        const other = defaultLineUp.hosts.find((host) => host.voiceId === input.voiceId)
        if (other) other.voiceId = host.voiceId
        Object.assign(host, input)
      }),
    },
    roles: {
      list: vi.fn(async () => structuredClone(roleData)),
      usage: vi.fn(async () => structuredClone(roleUsage)),
      add: vi.fn(), update: vi.fn(), delete: vi.fn(async (id) => {
        roleData = roleData.filter((role) => role.id !== id)
        defaultLineUp.hosts[0].roleId = 'curious-co-host'
      }), restoreDefault: vi.fn(), restoreAll: vi.fn(),
    },
    tags: { list: vi.fn(async () => []), create: vi.fn(), rename: vi.fn(), delete: vi.fn(async () => {}), usage: vi.fn(async () => 0), sourceTags: vi.fn(async () => []), setSourceTags: vi.fn(async () => {}), addTagToSources: vi.fn(async () => {}), removeTagFromSources: vi.fn(async () => {}), notebookTags: vi.fn(async () => []), setNotebookTags: vi.fn(async () => {}) },
    settings: { get: vi.fn(async () => null), set: vi.fn(async () => {}), videoDefaults: vi.fn(async () => ({ presenterVoiceId: 'ryan', lengthMinutes: 10, format: '16:9' as const, teachingStyle: 'Standard' as const })), slidesDefaults: vi.fn(async () => ({ instructions: '', slideCount: 12 as const })) },
    jobs: { list: vi.fn(async () => []), cancel: vi.fn(async () => {}), retry: vi.fn(), onStateChange: vi.fn(() => () => {}), startDeepDive: vi.fn(), startSlides: vi.fn(), startVideo: vi.fn(), startSlidesVideo: vi.fn(), startDeckVideo: vi.fn(), startVideoFormat: vi.fn(),
      listAll: vi.fn(async () => []), queueState: vi.fn(async () => ({ paused: false })), move: vi.fn(), runNext: vi.fn(), pause: vi.fn(), resume: vi.fn(),
      pauseQueue: vi.fn(async () => {}), resumeQueue: vi.fn(async () => {}), remove: vi.fn(async () => {}), undoRemove: vi.fn(), onQueueChange: vi.fn(() => () => {}) },
    closeWarning: { onRequest: vi.fn(() => () => {}), resolve: vi.fn() },
  } satisfies Citadex)
})

test('General settings choose and persist an available Illustration model', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.illustrationModels.zImageAvailable).mockResolvedValue(true)
  render(<Settings onBack={() => {}} />)

  await screen.findByRole('button', { name: 'Z-Image Turbo' })
  await waitFor(() => expect(window.citadex.illustrationModels.zImageAvailable).toHaveBeenCalled())
  await waitFor(() => expect(screen.getByRole('button', { name: 'Z-Image Turbo' }).getAttribute('aria-disabled')).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Z-Image Turbo' }))

  expect(window.citadex.illustrationModels.select).toHaveBeenCalledWith('z-image-turbo')
  expect(screen.getByRole('button', { name: 'Z-Image Turbo' }).getAttribute('aria-pressed')).toBe('true')
  expect(await screen.findByRole('button', { name: 'Delete Z-Image Turbo' })).toBeDefined()
})

test('General settings download Z-Image Turbo and display download progress', async () => {
  const user = userEvent.setup()
  let progressListener: ((progress: { path: string; receivedBytes: number; totalBytes: number }) => void) | undefined
  let finishDownload: (() => void) | undefined
  vi.mocked(window.citadex.illustrationModels.onProgress).mockImplementation(listener => { progressListener = listener; return () => {} })
  vi.mocked(window.citadex.illustrationModels.downloadZImage).mockImplementation(() => new Promise(resolve => { finishDownload = resolve }))
  render(<Settings onBack={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'Download Z-Image Turbo' }))
  expect(window.citadex.illustrationModels.downloadZImage).toHaveBeenCalledOnce()
  act(() => progressListener?.({ path: 'image/z-image-turbo/model.gguf', receivedBytes: 50, totalBytes: 100 }))
  expect(await screen.findByRole('progressbar', { name: 'Z-Image Turbo download progress' })).toBeDefined()
  await user.click(await screen.findByRole('button', { name: 'Cancel download' }))
  expect(window.citadex.illustrationModels.cancelDownload).toHaveBeenCalledOnce()
  await act(async () => finishDownload?.())
})

test('Video settings show defaults and save presenter, length, format and teaching style as changed', async () => {
  const user = userEvent.setup()
  render(<Settings onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Video' }))
  expect(await screen.findByRole('heading', { name: 'Video' })).toBeDefined()
  expect(await screen.findByText('Ryan')).toBeDefined()
  expect(screen.getByRole('button', { name: '10 min' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: '16:9' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: 'Standard' }).getAttribute('aria-pressed')).toBe('true')

  await user.click(screen.getByRole('button', { name: '15 min' }))
  expect(window.citadex.settings.set).toHaveBeenCalledWith('video.lengthMinutes', '15')
  await user.click(screen.getByRole('button', { name: '9:16' }))
  expect(window.citadex.settings.set).toHaveBeenCalledWith('video.format', '9:16')
  await user.click(screen.getByRole('button', { name: 'Expert' }))
  expect(window.citadex.settings.set).toHaveBeenCalledWith('video.teachingStyle', 'Expert')
  await user.click(screen.getByRole('button', { name: 'Default Presenter' }))
  await user.click(screen.getByRole('option', { name: /Lauren/ }))
  expect(window.citadex.settings.set).toHaveBeenCalledWith('video.presenterVoiceId', 'lauren')
})

test('custom video length accepts whole minutes from 1 to 60 and keeps the prior value when invalid', async () => {
  const user = userEvent.setup()
  render(<Settings onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Video' }))
  await user.click(await screen.findByRole('button', { name: 'Custom' }))
  const input = await screen.findByRole('spinbutton', { name: 'Length in minutes' })
  await user.clear(input)
  await user.type(input, '0')
  fireEvent.blur(input)
  expect(await screen.findByText('Enter 1 to 60 minutes')).toBeDefined()
  expect(window.citadex.settings.set).not.toHaveBeenCalledWith('video.lengthMinutes', '0')
  await user.clear(input)
  await user.type(input, '60')
  fireEvent.blur(input)
  expect(window.citadex.settings.set).toHaveBeenCalledWith('video.lengthMinutes', '60')
})

test('Slides settings show and save Slide instructions and slide count', async () => {
  const user = userEvent.setup()
  render(<Settings onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Slides' }))
  const instructions = await screen.findByRole('textbox', { name: 'Slide instructions' })
  expect((instructions as HTMLTextAreaElement).value).toBe('')
  await user.type(instructions, 'Use concise bullets')
  expect(window.citadex.settings.set).toHaveBeenLastCalledWith('slides.instructions', 'Use concise bullets')
  await user.click(screen.getByRole('button', { name: 'About 20' }))
  expect(window.citadex.settings.set).toHaveBeenLastCalledWith('slides.slideCount', '20')
})

async function renderSettingsOnVoices() {
  const view = render(<Settings onBack={() => {}} />)
  await userEvent.setup().click(screen.getByRole('button', { name: 'Voices' }))
  return view
}

test('names the Home tabs, Notebook screen areas and Settings screen', async () => {
  const user = userEvent.setup()
  const notebook = { id: 'area-notebook', title: 'Research', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] }

  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)
  await screen.findByRole('region', { name: 'Projects' })
  for (const area of ['home', 'app-bar', 'home-notebooks']) expect(document.querySelectorAll(`[data-area="${area}"]`), area).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await screen.findByRole('heading', { name: 'Library' })
  for (const area of ['home', 'app-bar', 'home-library']) expect(document.querySelectorAll(`[data-area="${area}"]`), area).toHaveLength(1)

  cleanup()
  vi.mocked(window.citadex.workspace.createChat).mockResolvedValue({ id: 'area-chat', notebookId: notebook.id, title: 'Research chat', created: notebook.created, lastActivity: notebook.created })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Sources' })
  for (const area of ['notebook', 'notebook-header', 'sources-panel', 'notebook-sources', 'chats-list', 'conversation-panel', 'chat-header', 'messages', 'composer', 'studio-panel', 'studio-tools', 'artifacts-list']) {
    expect(document.querySelectorAll(`[data-area="${area}"]`), area).toHaveLength(1)
  }

  cleanup()
  render(<Settings onBack={() => {}} />)
  expect(document.querySelectorAll('[data-area="settings"]')).toHaveLength(1)
})

test.each([null, 'false'])('the Library setting reads %s and switches immediately with the keyboard', async initial => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.settings.get).mockResolvedValue(initial)
  render(<Settings onBack={() => {}} />)
  expect(document.querySelectorAll('[data-area="settings"]')).toHaveLength(1)
  const section = within(await screen.findByRole('region', { name: 'Library' }))
  const toggle = section.getByRole('switch', { name: 'Ask about Sources left in no Notebook' })
  await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false))
  expect(window.citadex.settings.get).toHaveBeenCalledWith('library.askAboutOrphans')
  expect(toggle.getAttribute('aria-checked')).toBe(initial === 'false' ? 'false' : 'true')
  toggle.focus()
  await user.keyboard(' ')
  await waitFor(() => expect(window.citadex.settings.set).toHaveBeenCalledWith('library.askAboutOrphans', initial === 'false' ? 'true' : 'false'))
  expect(toggle.getAttribute('aria-checked')).toBe(initial === 'false' ? 'true' : 'false')
  expect(document.activeElement).toBe(toggle)
})

test('Settings manages Notebook tags below Source tags with rename and confirmed delete', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.tags.list).mockImplementation(async kind => kind === 'notebook'
    ? [{ id: 'research', name: 'Research', usageCount: 1 }]
    : [{ id: 'hci', name: 'HCI', usageCount: 2 }])
  vi.mocked(window.citadex.tags.rename).mockResolvedValue({ id: 'research', name: 'Industry' })
  vi.mocked(window.citadex.tags.usage).mockResolvedValue(3)
  render(<Settings onBack={() => {}} />)
  const tagsRegion = screen.getByRole('region', { name: 'Tags' })
  const notebookTags = within(await screen.findByRole('region', { name: 'Notebook tags' }))
  expect(within(tagsRegion).getAllByRole('heading', { level: 3 }).map(item => item.textContent)).toEqual(['Source tags', 'Notebook tags'])
  expect(await notebookTags.findByText('Used by 1 Notebook')).toBeDefined()
  const trigger = notebookTags.getByRole('button', { name: 'More options for Research' })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  const input = screen.getByRole('textbox', { name: 'Tag name' })
  expect(document.activeElement).toBe(input)
  await user.clear(input)
  await user.type(input, 'Industry')
  await user.click(screen.getByRole('button', { name: 'Save tag' }))
  expect(await notebookTags.findByText('Industry')).toBeDefined()
  expect(window.citadex.tags.rename).toHaveBeenCalledWith('research', 'Industry')
  await user.click(notebookTags.getByRole('button', { name: 'More options for Industry' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Delete tag' }))
  expect(dialog.getByText('Delete the tag “Industry”? It\'s on 3 Notebooks. The Notebooks stay; only the tag goes.')).toBeDefined()
  expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' }))
  await user.click(dialog.getByRole('button', { name: 'Delete tag' }))
  expect(await notebookTags.findByText('No Notebook tags yet.')).toBeDefined()
  expect(window.citadex.tags.delete).toHaveBeenCalledWith('research')
  expect(within(screen.getByRole('region', { name: 'Source tags' })).getByText('HCI')).toBeDefined()
})

test('retrying a Notebook tag usage check clears its earlier error', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.tags.list).mockImplementation(async kind => kind === 'notebook'
    ? [{ id: 'research', name: 'Research', usageCount: 1 }] : [])
  vi.mocked(window.citadex.tags.usage).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue(1)
  render(<Settings onBack={() => {}} />)
  const tags = within(screen.getByRole('region', { name: 'Notebook tags' }))
  await user.click(await tags.findByRole('button', { name: 'More options for Research' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  expect(await tags.findByRole('alert')).toHaveProperty('textContent', 'Could not check which Notebooks use the tag. Try again.')
  await user.click(tags.getByRole('button', { name: 'More options for Research' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  await screen.findByRole('alertdialog', { name: 'Delete tag' })
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(tags.queryByRole('alert')).toBeNull()
})

test('Settings lists Source tags and renames one with inline validation for a name clash', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.tags.list).mockImplementation(async kind => kind === 'source' ? [
    { id: 'hci', name: 'HCI', usageCount: 3 }, { id: 'ai', name: 'AI', usageCount: 1 },
  ] : [])
  vi.mocked(window.citadex.tags.rename).mockRejectedValueOnce(new Error('A tag with that name already exists'))
    .mockResolvedValueOnce({ id: 'hci', name: 'Interaction' })
  render(<Settings onBack={() => {}} />)
  const tags = within(await screen.findByRole('region', { name: 'Tags' }))
  expect(tags.getByRole('heading', { name: 'Source tags' })).toBeDefined()
  expect(await tags.findByText('Used by 3 Sources')).toBeDefined()
  expect(tags.getByText('Used by 1 Source')).toBeDefined()
  expect(window.citadex.tags.list).toHaveBeenCalledWith('source')
  const trigger = tags.getByRole('button', { name: 'More options for HCI' })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Rename tag' }))
  const input = dialog.getByRole<HTMLInputElement>('textbox', { name: 'Tag name' })
  expect(input.value).toBe('HCI')
  expect(document.activeElement).toBe(input)
  await user.clear(input)
  await user.click(dialog.getByRole('button', { name: 'Save tag' }))
  expect(dialog.getByText('Enter a tag name')).toBeDefined()
  expect(window.citadex.tags.rename).not.toHaveBeenCalled()
  await user.type(input, 'AI')
  await user.click(dialog.getByRole('button', { name: 'Save tag' }))
  expect(await dialog.findByText('A tag with that name already exists')).toBeDefined()
  expect(input.getAttribute('aria-invalid')).toBe('true')
  await user.clear(input)
  await user.type(input, 'Interaction')
  await user.click(dialog.getByRole('button', { name: 'Save tag' }))
  await waitFor(() => expect(window.citadex.tags.rename).toHaveBeenLastCalledWith('hci', 'Interaction'))
  expect(await tags.findByText('Interaction')).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('deleting a Source tag confirms current usage, supports Cancel and leaves an empty Source tags list', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.tags.list).mockImplementation(async kind => kind === 'source' ? [{ id: 'hci', name: 'HCI', usageCount: 2 }] : [])
  vi.mocked(window.citadex.tags.usage).mockResolvedValue(3)
  render(<Settings onBack={() => {}} />)
  const tags = within(await screen.findByRole('region', { name: 'Tags' }))
  await user.click(await tags.findByRole('button', { name: 'More options for HCI' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const confirmation = within(await screen.findByRole('alertdialog', { name: 'Delete tag' }))
  expect(confirmation.getByText('Delete the tag “HCI”? It\'s on 3 Sources. The Sources stay; only the tag goes.')).toBeDefined()
  expect(window.citadex.tags.usage).toHaveBeenCalledWith('hci')
  expect(document.activeElement).toBe(confirmation.getByRole('button', { name: 'Cancel' }))
  await user.keyboard('{Enter}')
  expect(window.citadex.tags.delete).not.toHaveBeenCalled()
  expect(tags.getByText('HCI')).toBeDefined()
  await user.click(tags.getByRole('button', { name: 'More options for HCI' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Delete tag' }))
  await user.click(dialog.getByRole('button', { name: 'Delete tag' }))
  await waitFor(() => expect(window.citadex.tags.delete).toHaveBeenCalledExactlyOnceWith('hci'))
  expect(await tags.findByText('No Source tags yet.')).toBeDefined()
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('deleting a used Role names the affected Host and fallback, and Cancel leaves both sections unchanged', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const roles = within(screen.getByRole('region', { name: 'Roles' }))
  await screen.findByRole('group', { name: 'Host 1' })
  await user.click(roles.getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

  expect(await screen.findByText('Host 1 uses this Role and will switch to Curious co-host.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(window.citadex.roles.delete).not.toHaveBeenCalled()
  expect(roles.getByText('Lead')).toBeDefined()
  expect(within(screen.getByRole('group', { name: 'Host 1' })).getByRole('combobox', { name: 'Role' }).textContent).toContain('Lead')
})

test('confirming a used Role refreshes the Default Line-up and Roles list', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const roles = within(screen.getByRole('region', { name: 'Roles' }))
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(roles.getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  await screen.findByText('Host 1 uses this Role and will switch to Curious co-host.')
  await user.click(screen.getByRole('button', { name: 'Delete role' }))

  expect(await roles.findByText('Curious co-host')).toBeDefined()
  expect(roles.queryByText('Lead')).toBeNull()
  expect(host.getByRole('combobox', { name: 'Role' }).textContent).toContain('Curious co-host')
  expect(window.citadex.lineUp.getDefault).toHaveBeenCalledTimes(2)
  expect(window.citadex.roles.list).toHaveBeenCalledTimes(2)
})

test('delete confirmation names each affected Host when their fallback Roles differ', async () => {
  roleUsage = [
    { slot: 1, fallbackRole: { id: 'curious-co-host', name: 'Curious co-host' } },
    { slot: 3, fallbackRole: { id: 'skeptic', name: 'Skeptic' } },
  ]
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  await screen.findByRole('group', { name: 'Host 1' })
  await user.click(within(screen.getByRole('region', { name: 'Roles' })).getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

  expect(await screen.findByText('Host 1 uses this Role and will switch to Curious co-host.')).toBeDefined()
  expect(screen.getByText('Host 3 uses this Role and will switch to Skeptic.')).toBeDefined()
})

test('a refused delete shows the minimum Role message in the confirmation', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.roles.delete).mockRejectedValueOnce(new Error('Keep at least one Role: Hosts need one.'))
  await renderSettingsOnVoices()
  await screen.findByRole('group', { name: 'Host 1' })
  await user.click(within(screen.getByRole('region', { name: 'Roles' })).getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  await user.click(await screen.findByRole('button', { name: 'Delete role' }))

  expect(await within(screen.getByRole('alertdialog')).findByText('Keep at least one Role: Hosts need one.')).toBeDefined()
})

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('Settings opens Setup again from its Setup section', async () => {
  const user = userEvent.setup()
  const onRunSetup = vi.fn()
  render(<Settings onBack={() => {}} onRunSetup={onRunSetup} />)
  await user.click(screen.getByRole('button', { name: 'Run Setup again' }))
  expect(onRunSetup).toHaveBeenCalledOnce()
})

test('Settings opens on General with Setup, Tags, Grounding and Library', async () => {
  render(<Settings onBack={() => {}} />)
  expect(screen.getByRole('navigation', { name: 'Settings' }).textContent).toBe('GeneralVoicesVideoSlidesArtifact themes')
  expect(screen.getByRole('button', { name: 'General' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Illustration model', 'Setup', 'Tags', 'Grounding', 'Library'])
  expect(screen.queryByRole('region', { name: 'Default Line-up' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Roles' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Voice library' })).toBeNull()
})

test('Voices holds the Default Line-up and Roles', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  await user.click(screen.getByRole('button', { name: 'Voices' }))
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Default Line-up', 'Roles'])
  await screen.findByRole('group', { name: 'Host 1' })
  const lineUp = within(screen.getByRole('region', { name: 'Default Line-up' }))
  const hosts = lineUp.getByRole('group', { name: 'Hosts' })
  expect(within(hosts).getByText('Hosts').tagName).toBe('LEGEND')
  expect(within(hosts).getByText('Hosts').className).toContain('group-label')
  expect(within(hosts).getByText('Hosts').className).toContain('mb-field-label-gap')
  expect(within(hosts).getByRole('group', { name: 'Number of Hosts' })).toBeDefined()
  expect(lineUp.getAllByRole('group', { name: /^Host \d$/ })).toHaveLength(2)
  expect(lineUp.queryByRole('button', { name: /More actions/ })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Voice library' })).toBeNull()
})

test.each(['Video', 'Slides'])('%s shows its settings controls', async (tab) => {
  const user = userEvent.setup()
  render(<Settings onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: tab }))
  expect(await screen.findByRole('heading', { name: tab })).toBeDefined()
  expect(screen.queryByText('Settings to be added')).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Setup' })).toBeNull()
})

test('Artifact themes opens its theme settings instead of the placeholder', async () => {
  const user = userEvent.setup()
  render(<Settings onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Artifact themes' }))
  expect(await screen.findByRole('heading', { name: 'Artifact themes' })).toBeDefined()
  expect(screen.queryByText('Settings to be added')).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Setup' })).toBeNull()
})

test('Settings tabs switch with the keyboard', async () => {
  const user = userEvent.setup()
  render(<Settings onBack={() => {}} />)
  const voicesTab = screen.getByRole('button', { name: 'Voices' })
  voicesTab.focus()
  await user.keyboard('{Enter}')
  expect(voicesTab.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Default Line-up' })).toBeDefined()
})

test('changing Hosts saves immediately and displays exactly two, three or four HostRows', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  await screen.findByRole('group', { name: 'Host 1' })
  for (const count of [4, 3, 2]) {
    await user.click(within(screen.getByRole('group', { name: 'Hosts' })).getByRole('button', { name: String(count) }))
    expect(window.citadex.lineUp.setHostCount).toHaveBeenLastCalledWith(count)
    expect(screen.getAllByRole('group', { name: /^Host \d$/ })).toHaveLength(count)
  }
})

test('a Default Line-up load failure explains how to retry without mentioning the Voice library', async () => {
  vi.mocked(window.citadex.lineUp.getDefault).mockRejectedValueOnce(new Error('Unavailable'))
  await renderSettingsOnVoices()
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Could not load the Default Line-up. Go Back and open Settings to try again.')
})

test('unavailable Host counts stay visible with a Tooltip and hint, while HostRows follow the effective count', async () => {
  defaultLineUp.hostCount = 4
  defaultLineUp.effectiveHostCount = 2
  countOptions = [
    { hosts: 2, allowed: true },
    { hosts: 3, allowed: false, reason: 'Needs about 10.0 GB of GPU memory; this GPU has 7.0 GB usable.' },
    { hosts: 4, allowed: false, reason: 'Needs about 10.0 GB of GPU memory; this GPU has 7.0 GB usable.' },
  ]
  await renderSettingsOnVoices()
  await screen.findByRole('group', { name: 'Host 1' })
  const lineUpRegion = screen.getByRole('region', { name: 'Default Line-up' })
  const lineUp = within(lineUpRegion)
  expect(lineUp.getByText('Hosts')).toBeDefined()
  expect(lineUp.getAllByRole('group', { name: /^Host \d$/ })).toHaveLength(2)
  for (const count of ['3', '4']) {
    const option = lineUp.getByRole('button', { name: count })
    expect(option.getAttribute('aria-disabled')).toBe('true')
    fireEvent.focus(option)
    expect(screen.getAllByRole('tooltip').map((tooltip) => tooltip.textContent)).toContain(countOptions[1].reason)
  }
  expect(lineUpRegion.textContent).toContain(countOptions[1].reason)
})

test('Voices used by another visible Host remain choosable with the Host number', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  expect(screen.getByRole('option', { name: /Siren.*used by Host 2/ }).getAttribute('aria-disabled')).toBeNull()
  expect(screen.getByRole('option', { name: /Ryan.*Warm and steady/ }).getAttribute('aria-disabled')).toBeNull()
  await user.keyboard('{Escape}')
  await user.click(within(screen.getByRole('group', { name: 'Hosts' })).getByRole('button', { name: '3' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  expect(screen.getByRole('option', { name: /Ryan.*used by Host 3/ }).getAttribute('aria-disabled')).toBeNull()
})

test('choosing a hidden Host Voice saves the swap, and Roles may repeat', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /Ryan.*Warm and steady/ }))
  expect(window.citadex.lineUp.setHost).toHaveBeenCalledWith(1, { voiceId: 'ryan' })
  expect(host.getByRole('button', { name: 'Voice' }).textContent).toContain('Ryan')
  await user.click(within(screen.getByRole('group', { name: 'Hosts' })).getByRole('button', { name: '3' }))
  expect(within(screen.getByRole('group', { name: 'Host 3' })).getByRole('button', { name: 'Voice' }).textContent).toContain('David')
  await user.click(host.getByRole('combobox', { name: 'Role' }))
  await user.click(screen.getByRole('option', { name: 'Skeptic' }))
  expect(window.citadex.lineUp.setHost).toHaveBeenCalledWith(1, { roleId: 'skeptic' })
  expect(host.getByRole('combobox', { name: 'Role' }).textContent).toContain('Skeptic')
})

test('choosing a used Voice refreshes both Hosts and announces the swap', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const first = within(await screen.findByRole('group', { name: 'Host 1' }))
  const second = within(screen.getByRole('group', { name: 'Host 2' }))
  await user.click(first.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /Siren.*used by Host 2/ }))

  expect(first.getByRole('button', { name: 'Voice' }).textContent).toBe('Siren')
  expect(second.getByRole('button', { name: 'Voice' }).textContent).toBe('David')
  expect(first.getByRole('status').textContent).toBe('Swapped Voices with Host 2')
  expect(first.getByRole('status').getAttribute('aria-live')).toBe('polite')
})

test.each(['Escape', 'Tab', 'outside', 'choose'])('closing the Voice picker with %s stops its preview', async (method) => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const list = within(screen.getByRole('listbox', { name: 'Voice' }))
  await user.click(list.getByRole('button', { name: 'Play preview of Siren' }))
  await user.click(list.getByRole('button', { name: 'Play preview of David' }))
  const audio = FakeAudio.instances[0]
  expect(audio.paused).toBe(false)
  audio.currentTime = 2
  const plays = audio.play.mock.calls.length

  if (method === 'outside') await user.click(screen.getByRole('heading', { name: 'Settings' }))
  else if (method === 'choose') await user.click(list.getByRole('option', { name: /David/ }))
  else await user.keyboard(`{${method}}`)

  expect(screen.queryByRole('listbox', { name: 'Voice' })).toBeNull()
  expect(audio.paused).toBe(true)
  expect(audio.currentTime).toBe(0)
  expect(audio.play).toHaveBeenCalledTimes(plays)
  expect(host.getByRole('button', { name: 'Play preview of David' })).toBeDefined()
})

test.each(['Escape', 'Tab', 'outside'])('closing the Voice picker with %s preserves a beside-button preview when no list preview was played', async (method) => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Play preview of David' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const audio = FakeAudio.instances[0]
  const pauses = audio.pause.mock.calls.length
  if (method === 'outside') await user.click(screen.getByRole('heading', { name: 'Settings' }))
  else await user.keyboard(`{${method}}`)

  expect(screen.queryByRole('listbox', { name: 'Voice' })).toBeNull()
  expect(audio.paused).toBe(false)
  expect(audio.pause).toHaveBeenCalledTimes(pauses)
  expect(host.getByRole('button', { name: 'Stop preview of David' })).toBeDefined()
})

test('one player previews any Voice from each Host picker without changing the chosen Voice', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Play preview of David' }))
  expect(FakeAudio.instances).toHaveLength(1)
  const audio = FakeAudio.instances[0]
  for (const index of [1, 2]) {
    const row = within(screen.getByRole('group', { name: `Host ${index}` }))
    await user.click(row.getByRole('button', { name: 'Voice' }))
    const list = within(screen.getByRole('listbox', { name: 'Voice' }))
    for (const voice of [...voices.slice(1), voices[0]]) {
      const pauses = audio.pause.mock.calls.length
      await user.click(list.getByRole('button', { name: `Play preview of ${voice.name}` }))
      expect(audio.src).toBe(voice.previewUrl)
      expect(audio.paused).toBe(false)
      expect(audio.pause.mock.calls.length).toBeGreaterThan(pauses)
      expect(list.getByRole('button', { name: `Stop preview of ${voice.name}` })).toBeDefined()
      expect(list.getByText('· Playing preview')).toBeDefined()
      expect(row.getByRole('button', { name: 'Voice' }).textContent).toBe(index === 1 ? 'David' : 'Siren')
    }
    await user.keyboard('{Escape}')
  }
  expect(FakeAudio.instances).toHaveLength(1)
  expect(window.citadex.lineUp.setHost).not.toHaveBeenCalled()
})

test('ending a clip resets its control, toggling stops it, and leaving Settings stops playback', async () => {
  const user = userEvent.setup()
  const view = await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const list = within(screen.getByRole('listbox', { name: 'Voice' }))
  await user.click(list.getByRole('button', { name: 'Play preview of Siren' }))
  const audio = FakeAudio.instances[0]
  act(() => { audio.dispatchEvent(new Event('ended')) })
  expect(list.getByRole('button', { name: 'Play preview of Siren' })).toBeDefined()
  expect(list.queryByText('· Playing preview')).toBeNull()
  await user.click(list.getByRole('button', { name: 'Play preview of Siren' }))
  await user.click(list.getByRole('button', { name: 'Stop preview of Siren' }))
  expect(audio.paused).toBe(true)
  await user.click(list.getByRole('button', { name: 'Play preview of Siren' }))
  view.unmount()
  expect(audio.paused).toBe(true)
})

test('a failed preview resets the control and allows retrying', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const list = within(screen.getByRole('listbox', { name: 'Voice' }))
  const button = list.getByRole('button', { name: 'Play preview of Siren' })
  FakeAudio.instances[0].play.mockRejectedValueOnce(new Error('Audio unavailable'))
  await user.click(button)
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Could not play the Voice preview. Try again.')
  expect(list.getByRole('button', { name: 'Play preview of Siren' })).toBeDefined()
  await user.click(list.getByRole('button', { name: 'Play preview of Siren' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(list.getByRole('button', { name: 'Stop preview of Siren' })).toBeDefined()
})

test('an interrupted play request cannot stop a newer preview', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const list = within(screen.getByRole('listbox', { name: 'Voice' }))
  const first = list.getByRole('button', { name: 'Play preview of Siren' })
  let rejectFirst!: (error: Error) => void
  FakeAudio.instances[0].play.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectFirst = reject }))
  await user.click(first)
  await user.click(list.getByRole('button', { name: 'Play preview of David' }))
  await act(async () => { rejectFirst(new Error('Interrupted')) })
  expect(list.getByRole('button', { name: 'Stop preview of David' })).toBeDefined()
  expect(FakeAudio.instances[0].paused).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a media decoding error stops the preview and resets its control', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  const list = within(screen.getByRole('listbox', { name: 'Voice' }))
  await user.click(list.getByRole('button', { name: 'Play preview of Siren' }))
  act(() => { FakeAudio.instances[0].dispatchEvent(new Event('error')) })
  expect(screen.getByRole('alert').textContent).toBe('Could not play the Voice preview. Try again.')
  expect(list.getByRole('button', { name: 'Play preview of Siren' })).toBeDefined()
  expect(FakeAudio.instances[0].paused).toBe(true)
})

test('changing a previewing Host Voice or hiding its slot stops the old preview', async () => {
  const user = userEvent.setup()
  await renderSettingsOnVoices()
  const host = within(await screen.findByRole('group', { name: 'Host 1' }))
  await user.click(host.getByRole('button', { name: 'Play preview of David' }))
  await user.click(host.getByRole('button', { name: 'Voice' }))
  await user.click(screen.getByRole('option', { name: /Ryan.*Warm and steady/ }))
  expect(FakeAudio.instances[0].paused).toBe(true)
  expect(host.getByRole('button', { name: 'Play preview of Ryan' })).toBeDefined()
  const counts = within(screen.getByRole('group', { name: 'Hosts' }))
  await user.click(counts.getByRole('button', { name: '4' }))
  await user.click(within(screen.getByRole('group', { name: 'Host 4' })).getByRole('button', { name: 'Play preview of Lauren' }))
  await user.click(counts.getByRole('button', { name: '2' }))
  expect(FakeAudio.instances[0].paused).toBe(true)
  expect(screen.queryByRole('button', { name: /Stop preview/ })).toBeNull()
})

test('Enrichment setting loads and saves immediately with its guidance', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.settings.get).mockImplementation(async key => key === 'enrichment.auto' ? '0' : null)
  render(<Settings onBack={() => {}} />)
  const section = within(await screen.findByRole('region', { name: 'Library' }))
  const toggle = await section.findByRole('switch', { name: 'Enrich new Sources automatically' })
  await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false))
  expect(window.citadex.settings.get).toHaveBeenCalledWith('enrichment.auto')
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  expect(section.getByText('Finds equations, tables and figures in new PDFs. Runs only when Citadex is idle.')).toBeDefined()
  toggle.focus()
  await user.keyboard(' ')
  await waitFor(() => expect(window.citadex.settings.set).toHaveBeenCalledWith('enrichment.auto', '1'))
  expect(toggle.getAttribute('aria-checked')).toBe('true')
})
