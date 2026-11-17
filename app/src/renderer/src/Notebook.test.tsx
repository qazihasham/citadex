// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import type { Artifact, BibliographicDetails, Chat, DuplicatePair, Note, Notebook, NotebookSource, Podcast, Source, SourceImportOutcome, SourceStateChange } from '../../shared/citadex'
import { NotebookScreen } from './Notebook'
import type { Job } from '../../shared/jobs'
import type { DeepDiveInput } from '../../shared/deep-dive'
import type { SlidesArtifact } from '../../shared/slides'
import type { VideoArtifact } from '../../shared/video'
import type { NoteEditorProps } from './components/NoteEditor'

vi.mock('./components/SlideViewer', () => ({ SlideViewer: ({ onOpenCitation }: { onOpenCitation: (citation: { n: number; id: string }) => void }) => <section aria-label="Slides: Methods deck"><button onClick={() => onOpenCitation({ n: 1, id: 'source-1-1' })}>Open deck citation</button></section> }))

// Notebook tests cover bridge wiring; NoteEditor tests cover TipTap and debounce.
let noteEditorProps: NoteEditorProps | undefined
vi.mock('./components/NoteEditor', () => ({
  NoteEditor: (props: NoteEditorProps) => {
    noteEditorProps = props
    const { markdown, title, autoFocus, onSave, onTitleChange } = props
    return <>
      <input aria-label="Note title" value={title} onChange={event => onTitleChange(event.currentTarget.value)} />
      <textarea aria-label="Note text" defaultValue={markdown} autoFocus={autoFocus} onInput={event => { void onSave(event.currentTarget.value) }} />
    </>
  },
}))

afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); document.documentElement.removeAttribute('style'); vi.unstubAllGlobals() })

test('Note menu turns a Note into a Source, then updates it, with Toasts and refreshed Sources', async () => {
  const user = userEvent.setup()
  notebookNotes = [note({ title: 'Research note' })]
  let saved: Source | null = null
  Object.assign(window.citadex.workspace, {
    noteSource: vi.fn(async () => saved),
    turnNoteIntoSource: vi.fn(async () => {
      saved = source({ id: 'note-source', title: 'Research note', type: 'note', yourNote: true })
      notebookSources = [saved]
      return saved
    }),
    updateNoteSource: vi.fn(async () => {
      saved = { ...saved!, title: 'Updated research note' }
      notebookSources = [saved]
      return saved
    }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Research note' })
  trigger.focus()
  await user.keyboard('{Enter}')
  const turn = await screen.findByRole('menuitem', { name: 'Turn into a Source' })
  await waitFor(() => expect(turn.getAttribute('data-disabled')).toBeNull())
  await user.keyboard('{ArrowDown}{Enter}')
  expect(await screen.findByText('Added to your Library as a Source')).toBeDefined()
  expect(await screen.findByRole('checkbox', { name: 'Include Research note' })).toBeDefined()
  expect(window.citadex.workspace.turnNoteIntoSource).toHaveBeenCalledExactlyOnceWith('note-1')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await user.keyboard('{Enter}')
  const update = await screen.findByRole('menuitem', { name: 'Update Source' })
  await user.click(update)
  expect(await screen.findByText('Source updated')).toBeDefined()
  expect(await screen.findByRole('checkbox', { name: 'Include Updated research note' })).toBeDefined()
  expect(window.citadex.workspace.updateNoteSource).toHaveBeenCalledExactlyOnceWith('note-1')
  expect(screen.queryByRole('checkbox', { name: 'Include Research note' })).toBeNull()
  await user.click(trigger)
  expect(await screen.findByRole('menuitem', { name: 'Update Source' })).toBeDefined()
  expect(screen.queryByRole('menuitem', { name: 'Turn into a Source' })).toBeNull()
})

const notebook: Notebook = { id: 'notebook-1', title: 'Research', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] }

test('Notebook Sources identify a Source made from Your note', async () => {
  notebookSources = [source({ title: 'My synthesis', type: 'note', yourNote: true }), source({ id: 'paper', title: 'A paper' })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const ownSource = within(await screen.findByRole('group', { name: 'My synthesis' }))
  expect(ownSource.getByRole('img', { name: 'Your note' })).toBeDefined()
  expect(within(screen.getByRole('group', { name: 'A paper' })).queryByRole('img', { name: 'Your note' })).toBeNull()
  for (const area of ['notebook', 'notebook-header', 'sources-panel', 'notebook-sources', 'chats-list', 'conversation-panel', 'chat-header', 'messages', 'composer', 'studio-panel', 'studio-tools', 'artifacts-list']) {
    expect(document.querySelectorAll(`[data-area="${area}"]`), area).toHaveLength(1)
  }
})

test('Chat answer figure citations show the figure on focus and open its Source with Enter', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.chat.messages).mockResolvedValueOnce([{
    id: 'answer-own-note', chatId: 'chat-1', role: 'assistant', text: 'My finding.', created: notebook.created,
    units: [{ id: 'unit-own-note', kind: 'factual', text: 'My finding.', citations: [{
      sourceId: 'own-source', sourceTitle: 'My synthesis', yourNote: true, figureId: 'figure-9',
      location: { type: 'page', number: 1 }, passage: { page: 1, text: 'My evidence.' }, quote: 'My evidence.',
    }] }], cutUnits: [], report: null,
  }])
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const chip = await screen.findByRole('button', { name: 'Citation 1: My synthesis, p. 1, your note' })
  chip.focus()
  expect(await screen.findByText('Your note · My synthesis')).toBeDefined()
  expect(screen.getByRole('img', { name: 'Your note' })).toBeDefined()
  expect(await screen.findByText('Figure on page 1')).toBeDefined()
  expect(document.querySelector('img')?.getAttribute('src')).toBe('citadex-media://figures/figure-9')
  await user.keyboard('{Enter}')
  expect(viewerSource).toHaveBeenCalledExactlyOnceWith('own-source')
})

function possibleDuplicatePair(): DuplicatePair {
  const details: BibliographicDetails = { fields: { type: 'article', authors: [{ given: 'Ada', family: 'Ng' }], year: '2026', venue: 'Methods journal', volume: '', issue: '', pages: '', doi: '10.1234/methods', url: '', citationKey: 'ng2026' }, origins: {}, aiPages: {} }
  return {
    newer: { id: 'source-1', title: 'Methods', added: notebook.created, notebooks: ['Research'], details },
    older: { id: 'older', title: 'Methods preprint', added: '2025-03-18T12:00:00.000Z', notebooks: ['Research', 'Fieldwork'], details },
  }
}

test('Notebook Source Possible duplicate Badge opens the comparison and Keep both clears the Badge', async () => {
  const user = userEvent.setup()
  const newer: NotebookSource = { ...source(), possibleDuplicate: true, yourNote: false }
  notebookSources = [newer]
  Object.assign(window.citadex, { duplicates: {
    forSource: vi.fn(async () => possibleDuplicatePair()),
    keepBoth: vi.fn(async () => { notebookSources = [{ ...newer, possibleDuplicate: false }] }), replace: vi.fn(),
  } })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = within(await screen.findByRole('group', { name: 'Methods' }))
  const badge = row.getByRole('button', { name: 'Compare possible duplicate' })
  expect(badge.textContent).toBe('Possible duplicate')
  expect(badge.closest('p')).not.toBeNull()
  badge.focus()
  await user.keyboard('{Enter}')
  let dialog = within(await screen.findByRole('dialog', { name: 'Possible duplicate' }))
  expect(window.citadex.duplicates.forSource).toHaveBeenCalledWith(newer.id)
  expect(dialog.getByText('Methods preprint')).toBeDefined()
  expect(dialog.getByText('The new Source takes over 2 Notebooks. The older one goes to Trash.')).toBeDefined()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(badge))
  await user.keyboard(' ')
  dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Keep both' }))
  expect(window.citadex.duplicates.keepBoth).toHaveBeenCalledExactlyOnceWith(newer.id, 'older')
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Compare possible duplicate' })).toBeNull()
  })
  expect(row.getByRole('checkbox', { name: 'Include Methods' }).hasAttribute('disabled')).toBe(false)
  expect(viewerSource).not.toHaveBeenCalled()
})

test('Notebook Replace refreshes Sources and selection, closes the older viewer, and Undo restores it from Trash', async () => {
  const user = userEvent.setup()
  const newer: NotebookSource = { ...source(), possibleDuplicate: true, yourNote: false }
  const older = source({ id: 'older', title: 'Methods preprint' })
  notebookSources = [newer, older]
  selectedSources = ['older']
  Object.assign(window.citadex, { duplicates: {
    forSource: vi.fn(async () => possibleDuplicatePair()), keepBoth: vi.fn(),
    replace: vi.fn(async () => { notebookSources = [{ ...newer, possibleDuplicate: false }]; selectedSources = [newer.id] }),
  } })
  vi.mocked(window.citadex.workspace.restoreTrashItem).mockImplementation(async () => {
    notebookSources = [newer, older]; selectedSources = [newer.id, older.id]; return null
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: older.title }))
  expect(await screen.findByRole('region', { name: 'Source viewer' })).toBeDefined()
  const trigger = screen.getByRole('button', { name: 'More options for Methods' })
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Compare possible duplicate' }))
  await screen.findByRole('dialog', { name: 'Possible duplicate' })
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Compare possible duplicate' }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Replace' }))
  expect(window.citadex.duplicates.replace).toHaveBeenCalledExactlyOnceWith(newer.id, older.id)
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('group', { name: older.title })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Source viewer' })).toBeNull()
  })
  expect(screen.getByRole('checkbox', { name: 'Include Methods', checked: true })).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Compare possible duplicate' })).toBeNull()
  expect(await screen.findByText('Replaced. The older copy is in Trash.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(window.citadex.workspace.restoreTrashItem).toHaveBeenCalledExactlyOnceWith(older.id)
  expect(await screen.findByRole('checkbox', { name: 'Include Methods preprint', checked: true })).toBeDefined()
})

test('Notebook shows a Possible duplicate discovered when an imported Source becomes ready', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ state: 'reading' })]
  Object.assign(window.citadex, { duplicates: { forSource: vi.fn(async () => possibleDuplicatePair()) } })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('group', { name: 'Methods' })
  expect(screen.queryByRole('button', { name: 'Compare possible duplicate' })).toBeNull()
  const ready: NotebookSource = { ...source(), possibleDuplicate: true, yourNote: false }
  notebookSources = [ready]
  act(() => stateListener?.({ ...source(), notebookIds: [notebook.id] }))
  await user.click(await screen.findByRole('button', { name: 'Compare possible duplicate' }))
  expect(await screen.findByRole('dialog', { name: 'Possible duplicate' })).toBeDefined()
})

test('Notebook refreshes Possible duplicate Badges after saving a matching DOI in Bibliographic details', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  const details = possibleDuplicatePair().newer.details
  Object.assign(window.citadex.library, {
    details: vi.fn(async () => ({ ...details, fields: { ...details.fields, doi: '' } })),
    setDetails: vi.fn(async () => {
      const newer: NotebookSource = { ...source(), possibleDuplicate: true, yourNote: false }
      notebookSources = [newer]
      return details
    }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: 'Bibliographic details' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  await user.type(dialog.getByRole('textbox', { name: 'DOI' }), '10.1234/methods')
  await user.click(dialog.getByRole('button', { name: 'Save details' }))
  expect(window.citadex.library.setDetails).toHaveBeenCalledExactlyOnceWith('source-1', { doi: '10.1234/methods' })
  expect(await screen.findByRole('button', { name: 'Compare possible duplicate' })).toBeDefined()
})

test('edits Notebook tags from the page header with keyboard focus returning to its menu', async () => {
  const user = userEvent.setup()
  window.citadex.tags.notebookTags = vi.fn(async () => [{ id: 'personal', name: 'Personal' }])
  window.citadex.tags.setNotebookTags = vi.fn(async () => {})
  vi.mocked(window.citadex.tags.list).mockResolvedValue([
    { id: 'personal', name: 'Personal', usageCount: 1 }, { id: 'research', name: 'Research', usageCount: 0 },
  ])
  render(<NotebookScreen notebook={{ ...notebook, tags: ['Personal'] }} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const header = within(screen.getByRole('banner'))
  expect(header.getByText('Personal')).toBeDefined()
  const trigger = header.getByRole('button', { name: 'More options for Research' })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  const input = await screen.findByRole('combobox', { name: 'Find or create a tag' })
  expect(document.activeElement).toBe(input)
  expect(screen.getByRole('option', { name: 'Personal' }).getAttribute('aria-selected')).toBe('true')
  await user.keyboard('{Enter}{ArrowDown}{Enter}')
  await waitFor(() => expect(window.citadex.tags.setNotebookTags).toHaveBeenLastCalledWith(notebook.id, ['research']))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(header.queryByText('Personal')).toBeNull()
  expect(header.getByText('Research', { selector: 'span[title]' })).toBeDefined()
  expect(window.citadex.tags.notebookTags).toHaveBeenCalledWith(notebook.id)
})

test('Notebook menu exports BibTeX and confirms the exported file', async () => {
  const user = userEvent.setup()
  const exportBibtex = vi.fn(async () => ({ path: 'D:/Exports/research.bib', count: 3 }))
  Object.assign(window.citadex.library, { exportBibtex })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'More options for Research' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Export BibTeX' }))
  expect(exportBibtex).toHaveBeenCalledExactlyOnceWith({ notebookId: notebook.id })
  expect(await screen.findByText('Exported 3 Sources to research.bib')).toBeDefined()
})
const chat = (id: string, title: string): Chat => ({ id, notebookId: notebook.id, title, created: '2026-03-18T12:00:00.000Z', lastActivity: '2026-03-18T12:00:00.000Z' })
let stackMedia: EventTarget & { matches: boolean; media: string }
let expandedMedia: EventTarget & { matches: boolean; media: string }
let notebookSources: (Source & { possibleDuplicate?: boolean })[]
let selectedSources: string[]
let studioSourceSelection: string[]
let stateListener: ((source: SourceStateChange) => void) | undefined
let libraryImport: ReturnType<typeof vi.fn>
let browseFiles: ReturnType<typeof vi.fn>
let browseFolder: ReturnType<typeof vi.fn>
let viewerSource: ReturnType<typeof vi.fn>
let searchLibrary: ReturnType<typeof vi.fn>
let recentLibrarySources: ReturnType<typeof vi.fn>
let addToNotebook: ReturnType<typeof vi.fn>
let renameSource: ReturnType<typeof vi.fn>
let removeFromNotebook: ReturnType<typeof vi.fn>
let rereadSource: ReturnType<typeof vi.fn>
let locateSource: ReturnType<typeof vi.fn>
let addSourceToLibrary: ReturnType<typeof vi.fn>
let viewerResult: unknown
let progressListener: ((event: { chatId: string; type: string; count?: number; message?: string }) => void) | undefined
let askChat: ReturnType<typeof vi.fn>
let notebookJobs: Job[]
let jobListener: ((job: Job) => void) | undefined
let notebookNotes: Note[]
let trashedNote: Note | undefined
let notebookArtifacts: Artifact[]
let artifactListener: ((notebookId: string) => void) | undefined

const note = (overrides: Partial<Note> = {}): Note => ({ id: 'note-1', notebookId: notebook.id, title: 'Untitled note', customTitle: false, markdown: '', created: '2026-03-18T12:00:00.000Z', updated: '2026-03-18T12:00:00.000Z', ...overrides })

test('Save to note creates a new Note, refreshes Artifacts and opens it from the Toast', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.chat.messages).mockResolvedValueOnce([{
    id: 'answer-1', chatId: 'chat-1', role: 'assistant', text: 'A checked answer.', created: notebook.created,
    units: [{ id: 'unit-1', kind: 'connective', text: 'A checked answer.', citations: [] }], cutUnits: [], report: null,
  }])
  const saved = note({ title: 'A checked answer', markdown: 'A checked answer.' })
  Object.assign(window.citadex.workspace, {
    saveAnswerToNewNote: vi.fn(async () => { notebookNotes = [saved]; return saved }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'Save to note' })
  trigger.focus()
  await user.keyboard('{Enter}')
  const item = await screen.findByRole('menuitem', { name: 'New note' })
  await waitFor(() => expect(document.activeElement).toBe(item))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await user.keyboard('{Enter}')
  await user.keyboard('{Enter}')
  expect(window.citadex.workspace.saveAnswerToNewNote).toHaveBeenCalledExactlyOnceWith('answer-1')
  expect(await screen.findByText('Saved to A checked answer')).toBeDefined()
  expect(await screen.findByRole('button', { name: 'Open A checked answer' })).toBeDefined()
  expect(window.citadex.workspace.listNotes).toHaveBeenCalledTimes(2)
  await user.click(screen.getByRole('button', { name: 'Open' }))
  expect(await screen.findByRole('textbox', { name: 'Note text' })).toHaveProperty('value', saved.markdown)
  expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveProperty('value', saved.title)
})

test('Save to note offers the eight newest Notes and appends to an existing open Note', async () => {
  const user = userEvent.setup()
  notebookNotes = Array.from({ length: 10 }, (_, index) => note({
    id: `note-${index}`, title: `Findings ${index}`, markdown: 'Earlier writing.',
    updated: `2026-03-${String(10 + index).padStart(2, '0')}T12:00:00.000Z`,
  }))
  const appendAnswerToNote = vi.fn(async (_messageId: string, id: string) => {
    const saved = { ...notebookNotes.find(item => item.id === id)!, markdown: 'Earlier writing.\n\nA checked answer. [[cite:appended-1]]' }
    notebookNotes = notebookNotes.map(item => item.id === id ? saved : item)
    return saved
  })
  const noteCitation = vi.fn(async () => ({
    sourceId: 'source-1', sourceTitle: 'Methods', location: { type: 'page', number: 2 },
    passage: { page: 2, text: 'A cited passage from the Source.' }, quote: 'A cited passage',
  }))
  Object.assign(window.citadex.workspace, { appendAnswerToNote, noteCitation })
  vi.mocked(window.citadex.chat.messages).mockResolvedValueOnce([{
    id: 'answer-2', chatId: 'chat-1', role: 'assistant', text: 'A checked answer.', created: notebook.created,
    units: [{ id: 'unit-1', kind: 'connective', text: 'A checked answer.', citations: [] }], cutUnits: [], report: null,
  }])
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Findings 9' }))
  expect(await screen.findByRole('textbox', { name: 'Note text' })).toHaveProperty('value', 'Earlier writing.')
  screen.getByRole('button', { name: 'Save to note' }).focus()
  await user.keyboard('{Enter}')
  const menu = within(await screen.findByRole('menu', { name: 'Save to note' }))
  expect(menu.getByText('Add to a note')).toBeDefined()
  expect(menu.getByRole('separator')).toBeDefined()
  expect(menu.getAllByRole('menuitem').map(item => item.textContent)).toEqual([
    'New note', 'Findings 9', 'Findings 8', 'Findings 7', 'Findings 6', 'Findings 5', 'Findings 4', 'Findings 3', 'Findings 2',
  ])
  await user.click(menu.getByRole('menuitem', { name: 'Findings 9' }))
  expect(appendAnswerToNote).toHaveBeenCalledExactlyOnceWith('answer-2', 'note-9')
  expect(await screen.findByText('Saved to Findings 9')).toBeDefined()
  expect(window.citadex.workspace.listNotes).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('textbox', { name: 'Note text' })).toHaveProperty('value', 'Earlier writing.\n\nA checked answer. [[cite:appended-1]]')
  expect(noteCitation).toHaveBeenCalledExactlyOnceWith('appended-1')
  const chip = render(<>{noteEditorProps!.renderCitation('appended-1')}</>)
  expect(within(chip.container).getByRole('button', { name: 'Citation 1: Methods, p. 2' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Close note' }))
  await user.click(screen.getByRole('button', { name: 'Open' }))
  expect(await screen.findByRole('textbox', { name: 'Note text' })).toHaveProperty('value', 'Earlier writing.\n\nA checked answer. [[cite:appended-1]]')
})

test('renderCitation shows the fetched quote and opens its Source with the quote highlighted', async () => {
  notebookNotes = [note({ title: 'Saved findings', markdown: 'A finding. [[cite:saved-1]] Again. [[cite:saved-1]]' })]
  const noteCitation = vi.fn(async () => ({
    figureId: 'figure-note-3',
    sourceId: 'source-1', sourceTitle: 'Methods', location: { type: 'page', number: 3 },
    passage: { page: 3, text: 'A cited passage from the Source.' }, quote: 'A cited passage',
  }))
  Object.assign(window.citadex.workspace, { noteCitation })
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Saved findings' }))
  await screen.findByRole('textbox', { name: 'Note text' })
  // Exercise the public callback directly; the screen never mounts TipTap.
  const chips = render(<>{noteEditorProps!.renderCitation('saved-1')}{noteEditorProps!.renderCitation('saved-1')}</>)
  const buttons = await within(chips.container).findAllByRole('button', { name: 'Citation 1: Methods, p. 3' })
  expect(buttons).toHaveLength(2)
  expect(noteCitation).toHaveBeenCalledExactlyOnceWith('saved-1')
  await user.hover(buttons[0])
  expect(await screen.findByText('A cited passage')).toBeDefined()
  expect(await screen.findByText('Figure on page 3')).toBeDefined()
  expect(document.querySelector('img')?.getAttribute('src')).toBe('citadex-media://figures/figure-note-3')
  await user.click(buttons[0])
  expect(viewerSource).toHaveBeenCalledExactlyOnceWith('source-1')
  expect(await screen.findByRole('region', { name: 'Source viewer' })).toBeDefined()
  expect(screen.getByLabelText('Cited passage').textContent).toBe('A cited passage')

  await user.click(screen.getByRole('button', { name: 'Back to chat' }))
  viewerResult = { kind: 'pdf', title: 'Methods', url: '' }
  buttons[1].focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Page 3 of …')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Close note' }))
  await user.click(screen.getByRole('button', { name: 'Open Saved findings' }))
  await screen.findByRole('textbox', { name: 'Note text' })
  expect(noteCitation).toHaveBeenCalledTimes(1)
})

test('renderCitation identifies Your note in the chip and its hover card', async () => {
  const user = userEvent.setup()
  notebookNotes = [note({ title: 'Saved findings', markdown: 'My finding. [[cite:own-citation]]' })]
  Object.assign(window.citadex.workspace, { noteCitation: vi.fn(async () => ({
    sourceId: 'own-source', sourceTitle: 'My synthesis', yourNote: true,
    location: { type: 'document', number: 1 }, passage: { page: 1, text: 'My evidence.' }, quote: 'My evidence.',
  })) })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Saved findings' }))
  await screen.findByRole('textbox', { name: 'Note text' })
  const chips = render(<>{noteEditorProps!.renderCitation('own-citation')}</>)
  const chip = within(chips.container).getByRole('button', { name: 'Citation 1: My synthesis, Document 1, your note' })
  await user.hover(chip)
  expect(await screen.findByText('Your note · My synthesis')).toBeDefined()
  expect(screen.getByRole('img', { name: 'Your note' })).toBeDefined()
  chip.focus()
  await user.keyboard('{Enter}')
  expect(viewerSource).toHaveBeenCalledExactlyOnceWith('own-source')
})

test('renderCitation uses plain text for an unavailable Source and caches the null result', async () => {
  notebookNotes = [note({ title: 'Saved findings', markdown: 'A finding. [[cite:unavailable-1]]' })]
  const noteCitation = vi.fn(async () => null)
  Object.assign(window.citadex.workspace, { noteCitation })
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Saved findings' }))
  await screen.findByRole('textbox', { name: 'Note text' })
  const marker = render(<>{noteEditorProps!.renderCitation('unavailable-1')}</>)
  expect(marker.container.textContent).toBe('[source unavailable]')
  expect(within(marker.container).queryByRole('button')).toBeNull()
  expect(noteCitation).toHaveBeenCalledExactlyOnceWith('unavailable-1')
  await user.click(screen.getByRole('button', { name: 'Close note' }))
  await user.click(screen.getByRole('button', { name: 'Open Saved findings' }))
  await screen.findByRole('textbox', { name: 'Note text' })
  expect(noteCitation).toHaveBeenCalledTimes(1)
})

function setViewport(width: number) {
  act(() => {
    stackMedia.matches = width < 900
    expandedMedia.matches = width < 1280
    stackMedia.dispatchEvent(new Event('change'))
    expandedMedia.dispatchEvent(new Event('change'))
  })
}

beforeEach(() => {
  noteEditorProps = undefined
  for (const [token, value] of Object.entries({ '--panel-min': '280px', '--panel-w': '360px', '--panel-max': '440px', '--panel-rail': '56px', '--space-4': '16px' })) document.documentElement.style.setProperty(token, value)
  document.documentElement.style.setProperty('--breakpoint-panel-stack', '900px')
  document.documentElement.style.setProperty('--breakpoint-panel-expanded', '1280px')
  stackMedia = Object.assign(new EventTarget(), { matches: false, media: '(width < 900px)' })
  expandedMedia = Object.assign(new EventTarget(), { matches: false, media: '(width < 1280px)' })
  vi.stubGlobal('matchMedia', vi.fn((query: string) => query === expandedMedia.media ? expandedMedia : stackMedia))
  vi.stubGlobal('Audio', class extends EventTarget {
    src = ''
    currentTime = 0
    pause = vi.fn()
    play = vi.fn(async () => {})
  })
  const firstChat = chat('chat-1', 'Latest Chat')
  notebookSources = []
  selectedSources = []
  studioSourceSelection = []
  stateListener = undefined
  libraryImport = vi.fn(async () => [] as SourceImportOutcome[])
  browseFiles = vi.fn(async () => ['D:/papers/selected.pdf'])
  browseFolder = vi.fn(async () => ['D:/papers/nested/selected.docx'])
  viewerResult = { kind: 'text', title: 'Methods', fileName: 'Methods.docx', blocks: [{ location: 'Page 2', text: 'A cited passage from the Source.' }] }
  viewerSource = vi.fn(async () => viewerResult)
  searchLibrary = vi.fn(async () => [] as Source[])
  recentLibrarySources = vi.fn(async () => [] as (Source & { tags: string[] })[])
  addToNotebook = vi.fn(async (_notebookId: string, sourceId: string) => { selectedSources = [...selectedSources, sourceId]; return source({ id: sourceId, title: 'Added Source' }) })
  renameSource = vi.fn(async (sourceId: string, title: string) => source({ id: sourceId, userTitle: title || null, title: title || 'Methods' }))
  removeFromNotebook = vi.fn(async (_notebookId: string, sourceId: string) => { selectedSources = selectedSources.filter(id => id !== sourceId); return { orphaned: false } })
  rereadSource = vi.fn(async (id: string) => notebookSources.find(item => item.id === id)!)
  locateSource = vi.fn(async (id: string) => notebookSources.find(item => item.id === id)!)
  addSourceToLibrary = vi.fn(async (id: string) => source({ id, notebookOnly: false }))
  progressListener = undefined
  askChat = vi.fn(async () => ({ id: 'answer-1', chatId: 'chat-1', role: 'assistant', text: 'Stored answer', created: '2026-03-18T12:00:00.000Z', units: [], cutUnits: [], report: null }))
  notebookJobs = []
  notebookNotes = []
  notebookArtifacts = []
  artifactListener = undefined
  trashedNote = undefined
  jobListener = undefined
  const defaultLineUp = { hostCount: 2 as const, effectiveHostCount: 2 as const, hosts: [
    { slot: 1 as const, voiceId: 'david', roleId: 'lead' },
    { slot: 2 as const, voiceId: 'siren', roleId: 'curious-co-host' },
    { slot: 3 as const, voiceId: 'ryan', roleId: 'skeptic' },
    { slot: 4 as const, voiceId: 'lauren', roleId: 'practitioner' },
  ] }
  vi.stubGlobal('citadex', { artifacts: {
    list: vi.fn(async () => notebookArtifacts),
    getPodcast: vi.fn(async () => podcast()),
    getSlides: vi.fn(async () => slidesArtifact()),
    getVideo: vi.fn(async () => videoArtifact()),
    exportVideo: vi.fn(async () => null),
    rename: vi.fn(async (id: string, title: string) => { notebookArtifacts = notebookArtifacts.map(item => item.id === id ? { ...item, title } : item); artifactListener?.(notebook.id) }),
    trash: vi.fn(async (id: string) => { notebookArtifacts = notebookArtifacts.filter(item => item.id !== id); artifactListener?.(notebook.id) }),
    onChanged: (listener: (notebookId: string) => void) => { artifactListener = listener; return () => { artifactListener = undefined } },
  }, artifactThemes: {
    list: vi.fn(async () => [{ id: 'paper', name: 'Paper', description: '', tokens: {}, defaultIllustrationStyle: 'soft-3d-clay', illustrationPalette: '', builtin: true }]),
    getDefault: vi.fn(async () => ({ id: 'paper', name: 'Paper', description: '', tokens: {}, defaultIllustrationStyle: 'soft-3d-clay', illustrationPalette: '', builtin: true })),
    listStyles: vi.fn(async () => [{ id: 'soft-3d-clay', name: 'Soft 3D Clay', phrase: 'soft clay', sheet: null, builtin: true }]),
    snapshot: vi.fn(async () => ({ theme: { id: 'paper', name: 'Paper', tokens: {}, illustrationStyle: 'soft-3d-clay', illustrationPalette: '' }, style: { id: 'soft-3d-clay', name: 'Soft 3D Clay', phrase: 'soft clay', sheet: null } })),
  }, setup: { illustrationModelsAvailable: vi.fn(async () => true) }, settings: { get: vi.fn(async () => 'true'), set: vi.fn(async () => {}), slidesDefaults: vi.fn(async () => ({ slideCount: 12 as const, instructions: 'Use concise bullets.' })), videoDefaults: vi.fn(async () => ({ presenterVoiceId: 'ryan', lengthMinutes: 10, format: '16:9' as const, teachingStyle: 'Standard' as const })) }, jobs: {
    startDeepDive: vi.fn(async (_id: string, input: DeepDiveInput) => {
      const job = outputJob({ type: 'deep-dive', title: 'Deep Dive Audio', input })
      jobListener?.(job)
      return job
    }),
    startSlides: vi.fn(async (_id: string, input: unknown) => {
      const job = outputJob({ type: 'slides', title: 'Slides', input })
      jobListener?.(job)
      return job
    }),
    startVideo: vi.fn(async (_id: string, input: unknown) => {
      const job = outputJob({ type: 'video', title: 'Video', input })
      jobListener?.(job)
      return job
    }),
    list: vi.fn(async () => notebookJobs), cancel: vi.fn(async () => {}), retry: vi.fn(async () => ({})), pause: vi.fn(async () => ({})), resume: vi.fn(async () => ({})), remove: vi.fn(async () => {}), undoRemove: vi.fn(async () => {}),
    onStateChange: (listener: (job: Job) => void) => { jobListener = listener; return () => { jobListener = undefined } },
  }, tags: {
    list: vi.fn(async () => [{ id: 'hci', name: 'HCI', usageCount: 1 }]),
    sourceTags: vi.fn(async () => [{ id: 'hci', name: 'HCI' }]),
    create: vi.fn(async (_kind: string, name: string) => ({ id: 'cg', name })),
    setSourceTags: vi.fn(async () => {}),
  }, library: {
    import: libraryImport, browseFiles, browseFolder,
    getPathForFile: (file: File) => `D:/dropped/${file.name}`,
    viewerSource,
    searchLibrary, recentLibrarySources, addToNotebook, rename: renameSource, sourceUsage: vi.fn(async () => ({ notebooks: [] })), deleteFromLibrary: vi.fn(), removeFromNotebook, reread: rereadSource, locate: locateSource, addToLibrary: addSourceToLibrary,
    listNotebookSources: vi.fn(async () => notebookSources), retry: vi.fn(async (id: string) => notebookSources.find(source => source.id === id)!),
    onStateChange: (listener: (source: SourceStateChange) => void) => { stateListener = listener; return () => { stateListener = undefined } },
  }, chat: {
    ask: askChat, messages: vi.fn(async () => []), onProgress: (listener: typeof progressListener) => { progressListener = listener; return () => { progressListener = undefined } },
  }, workspace: {
    noteSource: vi.fn(async () => null),
    listNotes: vi.fn(async () => notebookNotes),
    createNote: vi.fn(async () => { const created = note(); notebookNotes = [created, ...notebookNotes]; return created }),
    getNote: vi.fn(async (id: string) => notebookNotes.find(item => item.id === id) ?? null),
    saveNote: vi.fn(async (id: string, markdown: string) => { const saved = { ...notebookNotes.find(item => item.id === id)!, markdown }; notebookNotes = notebookNotes.map(item => item.id === id ? saved : item); return saved }),
    renameNote: vi.fn(async (id: string, title: string) => { const renamed = { ...notebookNotes.find(item => item.id === id)!, title }; notebookNotes = notebookNotes.map(item => item.id === id ? renamed : item); return renamed }),
    deleteNote: vi.fn(async (id: string) => { trashedNote = notebookNotes.find(item => item.id === id); notebookNotes = notebookNotes.filter(item => item.id !== id) }),
    restoreTrashItem: vi.fn(async (id: string) => { if (trashedNote?.id === id) notebookNotes = [trashedNote, ...notebookNotes]; return notebook }),
    listChats: vi.fn(async () => [firstChat]), createChat: vi.fn(async () => chat('chat-2', 'New chat')),
    chatSourceSelection: vi.fn(async () => selectedSources), setChatSourceSelection: vi.fn(async (_id: string, ids: string[]) => { selectedSources = ids }), setFirstQuestion: vi.fn(async (_id: string, question: string) => chat('chat-1', question)),
    studioSourceSelection: vi.fn(async () => studioSourceSelection), setStudioSourceSelection: vi.fn(async (_id: string, ids: string[]) => { studioSourceSelection = ids }),
    renameChat: vi.fn(async (id: string, input: { title: string }) => chat(id, input.title)), deleteChat: vi.fn(async () => {}),
    rename: vi.fn(async (_id: string, input: { title: string }) => ({ ...notebook, title: input.title })), deleteNotebook: vi.fn(async () => {}),
  }, lineUp: {
    getDefault: vi.fn(async () => defaultLineUp),
    hostCountOptions: vi.fn(async () => [{ hosts: 2, allowed: true }, { hosts: 3, allowed: true }, { hosts: 4, allowed: true }]),
  }, voices: { list: vi.fn(async () => defaultLineUp.hosts.map(host => ({ id: host.voiceId, name: host.voiceId, description: '', previewUrl: `citadex-media://voices/${host.voiceId}/preview.wav` }))) },
  roles: { list: vi.fn(async () => defaultLineUp.hosts.map(host => ({ id: host.roleId, name: host.roleId, instructions: '', predefined: true }))) } })
})

function outputJob(overrides: Partial<Job> = {}): Job {
  return { id: 'job-1', notebookId: notebook.id, notebookName: notebook.title, queueOrder: 0, removed: false, type: 'demo', title: 'Research podcast', input: {}, state: 'queued', error: null,
    stages: [], currentStage: 'write', step: 'Writing the script', stageIndex: 2, stageCount: 4, progress: null, ...overrides }
}

function podcast(): Podcast {
  return { id: 'podcast-1', notebookId: notebook.id, kind: 'podcast', title: 'Methods podcast', created: '2026-11-11T12:00:00.000Z', durationSeconds: 360, sourceIds: ['source-1'],
    lineUp: { hosts: [{ slot: 1, voiceId: 'maya', voiceName: 'Maya', roleId: 'lead', roleName: 'Lead', roleInstructions: 'Lead the conversation.' }] },
    audioUrl: 'citadex-media://artifacts/podcast-1/audio.wav', lines: [], report: { units: [], cuts: [], passedAfterRepair: [] } }
}

function videoArtifact(): VideoArtifact {
  const citation = { sourceId: 'source-1', passage: { page: 4, text: 'A cited passage from the Source.' }, quote: 'A cited passage from the Source.' }
  const slide = { notes: '', citations: [], layout: 'Title' as const, title: 'Methods video', bullets: [] }
  return { id: 'video-1', notebookId: notebook.id, kind: 'video', title: 'Methods video', created: '2026-11-11T12:00:00.000Z', durationSeconds: 150, sourceIds: ['source-1'],
    script: { deck: { id: 'video-1', title: 'Methods video', theme: { id: 'paper', tokens: {} }, style: {}, slides: [slide] },
      settings: { sourceIds: ['source-1'], showCitations: true } as VideoArtifact['script']['settings'],
      narration: [{ slideIndex: 0, sentences: [{ id: 'welcome', kind: 'factual', text: 'A video sentence.', citations: [citation], cues: [], revealSpanIds: [] }] }],
      chapters: [{ slideIndex: 0, title: 'Methods video', sentenceIds: ['welcome'] }], wordCount: 3, estimatedMinutes: 2.5, report: { units: [], cuts: [], passedAfterRepair: [] } },
    timings: [{ slideIndex: 0, sentenceId: 'welcome', file: 'welcome.wav', startSeconds: 0, endSeconds: 2 }],
    report: { units: [], cuts: [], passedAfterRepair: [] }, formats: { landscape: 'D:/Artifacts/video-1/video-landscape.mp4' } }
}

function slidesArtifact(): SlidesArtifact {
  return { id: 'slides-1', notebookId: notebook.id, kind: 'slides', title: 'Methods deck', created: '2026-11-11T12:00:00.000Z', durationSeconds: 0, sourceIds: ['source-1'],
    settings: { sourceIds: ['source-1'], slideCount: 12, snapshot: { theme: { id: 'paper', name: 'Paper', tokens: {}, illustrationStyle: 'soft-3d-clay', illustrationPalette: '' }, style: { id: 'soft-3d-clay', name: 'Soft 3D Clay', phrase: '', sheet: null } } },
    deck: { id: 'slides-1', title: 'Methods deck', theme: { id: 'paper', tokens: {} }, style: {}, slides: [{ title: 'Methods', layout: 'Bullets', bullets: [], citations: [{ marker: '1', sourceId: 'source-1', label: 'Methods', citation: { sourceId: 'source-1', passage: { page: 4, text: 'A cited passage from the Source.' }, quote: 'A cited passage from the Source.' } }], notes: '' }] },
    report: { checked: false, units: [], cuts: [], passedAfterRepair: [] } }
}

test('Slides tile is disabled without Sources and opens the Slides sheet when Sources exist', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const slidesTile = await screen.findByRole('button', { name: 'Slides' })
  expect(slidesTile.getAttribute('aria-disabled')).toBe('true')

  cleanup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  studioSourceSelection = ['source-1']
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Include Methods' })
  await user.click(await screen.findByRole('button', { name: 'Slides' }))
  expect(await screen.findByRole('dialog', { name: 'Slides' })).toBeDefined()
})

test('Video tile is disabled without Sources and opens the Video sheet when Sources exist', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const videoTile = await screen.findByRole('button', { name: 'Video' })
  expect(videoTile.getAttribute('aria-disabled')).toBe('true')

  cleanup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  studioSourceSelection = ['source-1']
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Include Methods' })
  await user.click(await screen.findByRole('button', { name: 'Video' }))
  expect(await screen.findByRole('dialog', { name: 'Video' })).toBeDefined()
})

test('Slides Artifact opens its deck view and a cited Source returns to that deck', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [slidesArtifact()]
  vi.mocked(window.citadex.artifacts.getSlides).mockResolvedValue(slidesArtifact())
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = within(await screen.findByRole('region', { name: 'Artifacts' }))
  const rowElement = await outputs.findByRole('group', { name: 'Methods deck' })
  const row = within(rowElement)
  expect(rowElement.textContent).toContain('1 Source')
  await user.click(row.getByRole('button', { name: 'Open Methods deck' }))
  expect(await screen.findByRole('region', { name: 'Slides' })).toBeDefined()
  expect(window.citadex.artifacts.getSlides).toHaveBeenCalledWith('slides-1')
  await user.click(screen.getByRole('button', { name: 'Open deck citation' }))
  const sourceViewer = await screen.findByRole('region', { name: 'Source viewer' })
  expect(within(sourceViewer).getByRole('button', { name: 'Back to slides' })).toBeDefined()
  await user.click(within(sourceViewer).getByRole('button', { name: 'Back to slides' }))
  expect(await screen.findByRole('region', { name: 'Slides' })).toBeDefined()
})

test('a video Artifact has its own row, opens the video view (not the deck view), and a cited Source returns to the video', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [videoArtifact()]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = within(await screen.findByRole('region', { name: 'Artifacts' }))
  const rowElement = await outputs.findByRole('group', { name: 'Methods video' })
  expect(rowElement.textContent).toContain('Nov 11, 2026 · 3 min')
  expect(rowElement.querySelector('svg')).not.toBeNull()
  await user.click(within(rowElement).getByRole('button', { name: 'Open Methods video' }))
  expect(window.citadex.artifacts.getVideo).toHaveBeenCalledWith('video-1')
  expect(window.citadex.artifacts.getSlides).not.toHaveBeenCalled()
  expect(await screen.findByRole('region', { name: 'Video' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'Video player: Methods video' })).toBeDefined()
  expect(screen.queryByRole('region', { name: 'Slides' })).toBeNull()
  await user.click(within(screen.getByRole('list', { name: 'Transcript' })).getByRole('button', { name: /Methods/ }))
  const sourceViewer = await screen.findByRole('region', { name: 'Source viewer' })
  expect(within(sourceViewer).getByRole('button', { name: 'Back to video' })).toBeDefined()
  await user.click(within(sourceViewer).getByRole('button', { name: 'Back to video' }))
  expect(await screen.findByRole('region', { name: 'Video' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to the Chat' }))
  expect(await screen.findByRole('region', { name: 'Chat' })).toBeDefined()
})

test('an open video gains the 16:9 / 9:16 switch when its other format is added, and the finished Job does not stay in the list', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [videoArtifact()]
  notebookJobs = [outputJob({ id: 'format-job', type: 'video-format', state: 'done', title: 'Video', input: { artifactId: 'video-1', format: '9:16' } })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods video' }))
  expect(await screen.findByRole('region', { name: 'Video' })).toBeDefined()
  expect(screen.queryByRole('group', { name: 'Video format' })).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Artifacts' })).queryByText('Ready')).toBeNull()

  const loaded = videoArtifact()
  vi.mocked(window.citadex.artifacts.getVideo).mockResolvedValue({ ...loaded, formats: { ...loaded.formats, portrait: 'D:/Artifacts/video-1/video-portrait.mp4' } })
  act(() => artifactListener?.('another-notebook'))
  expect(screen.queryByRole('group', { name: 'Video format' })).toBeNull()
  act(() => artifactListener?.(notebook.id))
  expect(await screen.findByRole('group', { name: 'Video format' })).toBeDefined()
  // Same view, same video: nothing else was reopened.
  expect(screen.getByRole('region', { name: 'Video player: Methods video' })).toBeDefined()
})

test('a video that cannot be opened shows a toast and stays on the Chat', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [videoArtifact()]
  vi.mocked(window.citadex.artifacts.getVideo).mockRejectedValueOnce(new Error('gone'))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods video' }))
  expect(await screen.findByText('Could not open this video. Try again.')).toBeDefined()
  expect(screen.queryByRole('region', { name: 'Video' })).toBeNull()
})

test('a podcast opens in the centre with playback, active transcript lines, repeatable seeking and Back', async () => {
  const user = userEvent.setup()
  notebookArtifacts = [podcast()]
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.mocked(window.citadex.artifacts.getPodcast).mockResolvedValue({ ...podcast(), lines: [
    { slot: 1, voiceName: 'Maya', start: 0, end: 20, units: [{ id: 'intro', kind: 'connective', text: 'Welcome to the discussion.', citations: [] }] },
    { slot: 2, voiceName: 'David', start: 20, end: 40, units: [{ id: 'next', kind: 'connective', text: 'Let us compare the methods.', citations: [] }] },
  ] })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods podcast' }))
  const player = await screen.findByRole('region', { name: 'Podcast player: Methods podcast' })
  expect(window.citadex.artifacts.getPodcast).toHaveBeenCalledWith('podcast-1')
  expect(screen.queryByRole('textbox', { name: 'Ask a question about your Sources' })).toBeNull()
  const audio = player.querySelector('audio')!
  expect(audio.getAttribute('src')).toBe('citadex-media://artifacts/podcast-1/audio.wav')
  Object.defineProperty(audio, 'currentTime', { writable: true, value: 0 })
  Object.defineProperty(audio, 'duration', { value: 360 })
  fireEvent.loadedMetadata(audio)
  await user.click(within(player).getByRole('button', { name: 'Play Methods podcast' }))
  expect(audio.play).toHaveBeenCalled()
  await user.click(within(player).getByRole('button', { name: 'Pause Methods podcast' }))
  expect(audio.pause).toHaveBeenCalled()
  const first = screen.getByRole('button', { name: 'Play from 0:00, Maya' }).closest('li')!
  const secondButton = screen.getByRole('button', { name: 'Play from 0:20, David' })
  audio.currentTime = 21
  fireEvent.timeUpdate(audio)
  expect(secondButton.closest('li')?.getAttribute('aria-current')).toBe('true')
  expect(first.getAttribute('aria-current')).toBeNull()
  await user.click(secondButton)
  expect(audio.currentTime).toBe(20)
  audio.currentTime = 25
  fireEvent.timeUpdate(audio)
  expect(audio.currentTime).toBe(25)
  await user.click(secondButton)
  expect(audio.currentTime).toBe(20)
  audio.currentTime = 45
  fireEvent.timeUpdate(audio)
  expect(document.querySelectorAll('li[aria-current="true"]')).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Back to the Chat' }))
  expect(screen.queryByRole('region', { name: 'Podcast player: Methods podcast' })).toBeNull()
  expect(await screen.findByRole('heading', { name: 'Latest Chat' })).toBeDefined()
  vi.restoreAllMocks()
})

test('Artifacts lists podcasts with Notes newest first and replaces finished Deep Dive jobs, refreshing on changes', async () => {
  notebookArtifacts = [podcast(), { ...podcast(), id: 'older-podcast', title: 'Earlier podcast', created: '2026-03-01T12:00:00.000Z' }]
  notebookNotes = [note({ title: 'Research note' })]
  notebookJobs = [outputJob({ type: 'deep-dive', state: 'done', title: 'Finished Deep Dive' }), outputJob({ id: 'running', type: 'deep-dive', state: 'running' })]
  const view = render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = within(screen.getByRole('region', { name: 'Artifacts' }))
  const row = await outputs.findByRole('group', { name: 'Methods podcast' })
  expect(within(row).getByText('Nov 11, 2026 · 6 min')).toBeDefined()
  expect(row.querySelector('.bg-cobalt svg.lucide-play')).not.toBeNull()
  expect(outputs.getAllByRole('group').map(item => item.getAttribute('aria-label'))).toEqual(['Methods podcast', 'Research note', 'Earlier podcast', 'Research podcast'])
  expect(outputs.queryByText('Ready')).toBeNull()
  notebookArtifacts = [{ ...podcast(), id: 'new', title: 'New podcast', created: '2026-11-12T12:00:00.000Z' }, ...notebookArtifacts]
  act(() => artifactListener?.('another-notebook'))
  expect(outputs.queryByRole('group', { name: 'New podcast' })).toBeNull()
  act(() => artifactListener?.(notebook.id))
  await outputs.findByRole('group', { name: 'New podcast' })
  expect(outputs.getAllByRole('group')[0].getAttribute('aria-label')).toBe('New podcast')
  view.unmount()
  expect(artifactListener).toBeUndefined()
})

test('transcript citations keep passage numbers and open the Source viewer at the saved quote', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ yourNote: true })]
  notebookArtifacts = [podcast()]
  const citation = { sourceId: 'source-1', passage: { page: 2, text: 'A cited passage from the Source.' }, quote: 'A cited passage' }
  vi.mocked(window.citadex.artifacts.getPodcast).mockResolvedValue({ ...podcast(), lines: [
    { slot: 1, voiceName: 'Maya', start: 0, end: 20, units: [{ id: 'one', kind: 'factual', text: 'First finding.', citations: [citation] }] },
    { slot: 1, voiceName: 'Maya', start: 20, end: 40, units: [{ id: 'two', kind: 'factual', text: 'Another finding.', citations: [citation, { ...citation, passage: { ...citation.passage, page: 3 } }] }] },
  ] })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods podcast' }))
  const chips = await screen.findAllByRole('button', { name: 'Citation 1: Methods, p. 2, your note' })
  expect(chips).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Citation 2: Methods, p. 3, your note' })).toBeDefined()
  await user.click(chips[0])
  expect(viewerSource).toHaveBeenCalledExactlyOnceWith('source-1')
  const viewer = await screen.findByRole('region', { name: 'Source viewer' })
  expect(within(viewer).getByLabelText('Cited passage').textContent).toBe('A cited passage')
  await user.click(within(viewer).getByRole('button', { name: 'Back to podcast' }))
  expect(await screen.findByRole('region', { name: 'Podcast player: Methods podcast' })).toBeDefined()
})

test('the podcast Verification report shows checked, repaired and cut units with reasons and evidence', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ yourNote: true })]
  notebookArtifacts = [podcast()]
  const evidence = { sourceId: 'source-1', passage: { page: 2, text: 'The sample had 12 people.' }, quote: '12 people', yourNote: true }
  vi.mocked(window.citadex.artifacts.getPodcast).mockResolvedValue({ ...podcast(), report: {
    passedAfterRepair: ['repaired'], cuts: ['cut'], units: [
      { original: { id: 'passed', kind: 'factual', text: 'The sample had 12 people.', citations: [evidence] }, attempts: [{ text: 'The sample had 12 people.', checks: [{ check: 'semantic', passed: true, verdict: 'supported', reason: 'Supported by the quote.' }] }], outcome: 'shipped', repairs: [] },
      { original: { id: 'cut', kind: 'factual', text: 'Everyone agreed.', citations: [evidence] }, attempts: [{ text: 'Everyone agreed.', checks: [{ check: 'semantic', passed: false, verdict: 'unsupported', reason: 'Agreement is not in the quote.' }] }], outcome: 'cut', repairs: [] },
      { original: { id: 'repaired', kind: 'factual', text: 'The sample had 18 people.', citations: [evidence] }, attempts: [
        { text: 'The sample had 18 people.', checks: [{ check: 'deterministic', passed: false, issues: ['18 is not in the quote.'] }] },
        { text: 'The sample had 12 people.', checks: [{ check: 'semantic', passed: true, verdict: 'supported', reason: 'Supported by the quote.' }] },
      ], outcome: 'shipped', repairs: [{ from: 'The sample had 18 people.', to: 'The sample had 12 people.' }] },
    ],
  } })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods podcast' }))
  const report = within(await screen.findByRole('region', { name: 'Verification report' }))
  const summary = report.getByRole('button', { name: '3 units · 3 factual, 3 checked · 1 repaired · 1 cut' })
  expect(summary.getAttribute('aria-expanded')).toBe('false')
  expect(report.queryByText('Everyone agreed.')).toBeNull()
  await user.click(summary)
  expect(report.getByText('The sample had 18 people.').tagName).toBe('DEL')
  expect(report.getByText('The sample had 12 people.').tagName).toBe('INS')
  expect(report.getByText('18 is not in the quote. · Number check')).toBeDefined()
  expect(report.getByText('Agreement is not in the quote. · Meaning check')).toBeDefined()
  expect(report.getAllByText('Your note · Methods')).toHaveLength(2)
  expect(report.getAllByRole('heading').map(heading => heading.textContent)).toEqual(['Verification report', 'Repaired', 'Cut'])
})

test('podcast Rename from the view and Artifacts row updates both titles', async () => {
  const user = userEvent.setup()
  notebookArtifacts = [podcast()]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods podcast' }))
  const view = within(await screen.findByRole('region', { name: 'Podcast' }))
  await user.click(view.getByRole('button', { name: 'More options for Methods podcast' }))
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Rename podcast' }))
  const title = dialog.getByRole('textbox', { name: 'Podcast title' })
  await user.clear(title)
  await user.type(title, 'Methods compared')
  await user.click(dialog.getByRole('button', { name: 'Save' }))
  expect(window.citadex.artifacts.rename).toHaveBeenCalledExactlyOnceWith('podcast-1', 'Methods compared')
  expect(await screen.findByRole('button', { name: 'Open Methods compared' })).toBeDefined()
  expect(view.getByRole('heading', { name: 'Methods compared' })).toBeDefined()
  expect(view.getByRole('region', { name: 'Podcast player: Methods compared' })).toBeDefined()
  const outputs = within(screen.getByRole('region', { name: 'Artifacts' }))
  await user.click(outputs.getByRole('button', { name: 'More options for Methods compared' }))
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  expect(within(await screen.findByRole('dialog', { name: 'Rename podcast' })).getByRole<HTMLInputElement>('textbox', { name: 'Podcast title' }).value).toBe('Methods compared')
  await user.keyboard('{Escape}')
})

test('podcast Delete confirms Trash, removes the open view and row, and Undo restores the Artifact', async () => {
  const user = userEvent.setup()
  notebookArtifacts = [podcast()]
  vi.mocked(window.citadex.workspace.restoreTrashItem).mockImplementation(async () => { notebookArtifacts = [podcast()]; return notebook })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods podcast' }))
  const view = within(await screen.findByRole('region', { name: 'Podcast' }))
  await user.click(view.getByRole('button', { name: 'More options for Methods podcast' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  let dialog = within(await screen.findByRole('dialog', { name: 'Move podcast to Trash' }))
  expect(dialog.getByText('This podcast will stay in Trash for 30 days.')).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Cancel' }))
  expect(window.citadex.artifacts.trash).not.toHaveBeenCalled()
  await user.click(view.getByRole('button', { name: 'More options for Methods podcast' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  dialog = within(await screen.findByRole('dialog', { name: 'Move podcast to Trash' }))
  await user.click(dialog.getByRole('button', { name: 'Move to Trash' }))
  expect(window.citadex.artifacts.trash).toHaveBeenCalledExactlyOnceWith('podcast-1')
  expect(await screen.findByText('Podcast moved to Trash')).toBeDefined()
  expect(screen.queryByRole('region', { name: 'Podcast' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Open Methods podcast' })).toBeNull()
  expect(screen.getByRole('heading', { name: 'Latest Chat' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByRole('button', { name: 'Open Methods podcast' })).toBeDefined()
  expect(window.citadex.workspace.restoreTrashItem).toHaveBeenCalledExactlyOnceWith('podcast-1')
})

test('the transcript follows playback without moving focus and respects recent manual scrolling and reduced motion', async () => {
  const user = userEvent.setup()
  notebookArtifacts = [podcast()]
  vi.mocked(window.citadex.artifacts.getPodcast).mockResolvedValue({ ...podcast(), lines: [
    { slot: 1, voiceName: 'Maya', start: 0, end: 20, units: [] },
    { slot: 2, voiceName: 'David', start: 20, end: 40, units: [] },
  ] })
  let now = 10000
  const date = vi.spyOn(Date, 'now').mockImplementation(() => now)
  const scroll = vi.fn()
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView')
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll })
  try {
    render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
    await user.click(await screen.findByRole('button', { name: 'Open Methods podcast' }))
    const transcript = await screen.findByRole('list', { name: 'Transcript' })
    const audio = document.querySelector('audio')!
    Object.defineProperty(audio, 'currentTime', { writable: true, value: 21 })
    const back = screen.getByRole('button', { name: 'Back to the Chat' })
    back.focus()
    scroll.mockClear()
    fireEvent.timeUpdate(audio)
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
    expect(document.activeElement).toBe(back)
    scroll.mockClear()
    fireEvent.wheel(transcript)
    fireEvent.scroll(transcript.parentElement!.parentElement!)
    now += 1000
    audio.currentTime = 1
    fireEvent.timeUpdate(audio)
    expect(scroll).not.toHaveBeenCalled()
    now += 4001
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    audio.currentTime = 21
    fireEvent.timeUpdate(audio)
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' })
  } finally {
    date.mockRestore()
    if (original) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', original)
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  }
})

test('Notebook Copy to Notebook searches, skips existing membership, cancels and confirms with a Toast', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  Object.assign(window.citadex.workspace, { list: vi.fn(async () => [notebook, { ...notebook, id: 'fieldwork', title: 'Fieldwork' }, { ...notebook, id: 'analysis', title: 'Analysis' }]) })
  Object.assign(window.citadex.library, {
    sourceUsage: vi.fn(async () => ({ notebooks: [{ id: notebook.id, title: notebook.title }] })),
    copyToNotebooks: vi.fn(async () => ({ ok: true, sourceId: 'source-1', added: ['fieldwork'] })),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Methods' })
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Copy to Notebook' }))
  let dialog = within(await screen.findByRole('dialog', { name: 'Copy to Notebook' }))
  const current = dialog.getByRole('checkbox', { name: 'Research' })
  expect(current.getAttribute('aria-checked')).toBe('true')
  expect(current.hasAttribute('disabled')).toBe(true)
  expect(dialog.getByText('Already in this Notebook')).toBeDefined()
  await user.click(dialog.getByRole('checkbox', { name: 'Analysis' }))
  await user.click(dialog.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(window.citadex.library.copyToNotebooks).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Copy to Notebook' }))
  dialog = within(await screen.findByRole('dialog', { name: 'Copy to Notebook' }))
  expect(dialog.getByRole('button', { name: 'Copy' }).hasAttribute('disabled')).toBe(true)
  await user.type(dialog.getByRole('searchbox', { name: 'Find a Notebook' }), 'FIELD')
  expect(dialog.queryByRole('checkbox', { name: 'Analysis' })).toBeNull()
  const destination = dialog.getByRole('checkbox', { name: 'Fieldwork' })
  destination.focus()
  await user.keyboard(' ')
  await user.click(dialog.getByRole('button', { name: 'Copy' }))
  expect(window.citadex.library.copyToNotebooks).toHaveBeenCalledExactlyOnceWith('source-1', ['fieldwork'])
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByText('Copied to 1 Notebook')).toBeDefined()
  expect(screen.getByRole('button', { name: 'More options for Methods' })).toBeDefined()
})

test('Move to Notebook omits the current Notebook, searches and moves with a refreshed Source list and Toast', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  selectedSources = ['source-1']
  Object.assign(window.citadex.workspace, { list: vi.fn(async () => [notebook, { ...notebook, id: 'fieldwork', title: 'Fieldwork' }, { ...notebook, id: 'analysis', title: 'Analysis' }]) })
  Object.assign(window.citadex.library, {
    moveToNotebook: vi.fn(async () => { notebookSources = []; return { ok: true, sourceId: 'source-1', orphaned: false } }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Methods' })
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Move to Notebook' }))
  let dialog = within(await screen.findByRole('dialog', { name: 'Move to Notebook' }))
  expect(dialog.queryByText('Research')).toBeNull()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(window.citadex.library.moveToNotebook).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Move to Notebook' }))
  dialog = within(await screen.findByRole('dialog', { name: 'Move to Notebook' }))
  const search = dialog.getByRole('searchbox', { name: 'Find a Notebook' })
  await waitFor(() => expect(document.activeElement).toBe(search))
  await user.type(search, 'FIELD')
  expect(dialog.queryByRole('button', { name: 'Analysis' })).toBeNull()
  await user.tab()
  await user.tab()
  expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Fieldwork' }))
  await user.keyboard('{Enter}')
  expect(window.citadex.library.moveToNotebook).toHaveBeenCalledExactlyOnceWith('source-1', notebook.id, 'fieldwork')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByText('Moved to Fieldwork')).toBeDefined()
  expect(window.citadex.library.listNotebookSources).toHaveBeenLastCalledWith(notebook.id)
  expect(vi.mocked(window.citadex.library.listNotebookSources).mock.calls).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'More options for Methods' })).toBeNull()
  expect(screen.getByText('No Sources yet.')).toBeDefined()
})

test('Notebook-only Copy offers Add to your Library first, leaves Cancel unchanged and adds only on confirmation', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ notebookOnly: true })]
  Object.assign(window.citadex.workspace, { list: vi.fn(async () => [notebook, { ...notebook, id: 'fieldwork', title: 'Fieldwork' }]) })
  Object.assign(window.citadex.library, {
    sourceUsage: vi.fn(async () => ({ notebooks: [{ id: notebook.id, title: notebook.title }] })),
    copyToNotebooks: vi.fn(async () => ({ ok: false, code: 'notebook-only' })),
    addToLibraryAndCopy: vi.fn(async () => { notebookSources = [source()]; return { sourceId: 'source-1', added: ['fieldwork'] } }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Methods' })
  const requestCopy = async () => {
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Copy to Notebook' }))
    const picker = within(await screen.findByRole('dialog', { name: 'Copy to Notebook' }))
    await user.click(picker.getByRole('checkbox', { name: 'Fieldwork' }))
    await user.click(picker.getByRole('button', { name: 'Copy' }))
    return within(await screen.findByRole('dialog', { name: 'Add to your Library first?' }))
  }
  let dialog = await requestCopy()
  expect(dialog.getByText('A Source outside the Library can only be in one Notebook.')).toBeDefined()
  expect(window.citadex.library.copyToNotebooks).toHaveBeenLastCalledWith('source-1', ['fieldwork'])
  expect(window.citadex.library.addToLibraryAndCopy).not.toHaveBeenCalled()
  await waitFor(() => expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' })))
  await user.keyboard('{Enter}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(window.citadex.library.addToLibraryAndCopy).not.toHaveBeenCalled()
  expect(screen.getByRole('img', { name: /Notebook-only · read from/ })).toBeDefined()
  expect(screen.queryByText('Copied to 1 Notebook')).toBeNull()
  dialog = await requestCopy()
  await user.click(dialog.getByRole('button', { name: 'Add and copy' }))
  expect(window.citadex.library.addToLibraryAndCopy).toHaveBeenCalledExactlyOnceWith('source-1', ['fieldwork'])
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByText('Copied to 1 Notebook')).toBeDefined()
  await waitFor(() => expect(screen.queryByRole('img', { name: /Notebook-only · read from/ })).toBeNull())
})

test('Notebook-only Move offers Add to your Library first, cancels unchanged and adds and moves on confirmation', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ notebookOnly: true })]
  Object.assign(window.citadex.workspace, { list: vi.fn(async () => [notebook, { ...notebook, id: 'fieldwork', title: 'Fieldwork' }]) })
  Object.assign(window.citadex.library, {
    moveToNotebook: vi.fn(async () => ({ ok: false, code: 'notebook-only' })),
    addToLibraryAndMove: vi.fn(async () => { notebookSources = []; return { sourceId: 'source-1', orphaned: false } }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Methods' })
  const requestMove = async () => {
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Move to Notebook' }))
    const picker = within(await screen.findByRole('dialog', { name: 'Move to Notebook' }))
    await user.click(picker.getByRole('button', { name: 'Fieldwork' }))
    return within(await screen.findByRole('dialog', { name: 'Add to your Library first?' }))
  }
  let dialog = await requestMove()
  expect(dialog.getByText('A Source outside the Library can only be in one Notebook.')).toBeDefined()
  expect(window.citadex.library.moveToNotebook).toHaveBeenLastCalledWith('source-1', notebook.id, 'fieldwork')
  expect(window.citadex.library.addToLibraryAndMove).not.toHaveBeenCalled()
  const cancel = dialog.getByRole('button', { name: 'Cancel' })
  expect(cancel.getAttribute('data-variant')).toBe('ghost')
  expect(dialog.getByRole('button', { name: 'Add and move' }).getAttribute('data-variant')).toBe('primary')
  await waitFor(() => expect(document.activeElement).toBe(cancel))
  await user.click(cancel)
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(window.citadex.library.addToLibraryAndMove).not.toHaveBeenCalled()
  expect(screen.getByRole('img', { name: /Notebook-only · read from/ })).toBeDefined()
  expect(vi.mocked(window.citadex.library.listNotebookSources).mock.calls).toHaveLength(1)
  dialog = await requestMove()
  await user.click(dialog.getByRole('button', { name: 'Add and move' }))
  expect(window.citadex.library.addToLibraryAndMove).toHaveBeenCalledExactlyOnceWith('source-1', notebook.id, 'fieldwork')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByText('Moved to Fieldwork')).toBeDefined()
  await waitFor(() => expect(screen.queryByRole('button', { name: 'More options for Methods' })).toBeNull())
  expect(vi.mocked(window.citadex.library.listNotebookSources).mock.calls).toHaveLength(2)
})

test('Remove from Notebook offers to keep an orphaned Source and saves Don’t ask again', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  removeFromNotebook.mockResolvedValue({ orphaned: true })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove from Notebook' }))
  const dialog = within(await screen.findByRole('dialog', { name: "This Source isn't in any Notebook now" }))
  expect(window.citadex.settings.get).toHaveBeenCalledWith('library.askAboutOrphans')
  expect(dialog.getByText('Keep it in your Library, or move it to Trash?')).toBeDefined()
  const keep = dialog.getByRole('button', { name: 'Keep in Library' })
  expect(keep.getAttribute('data-variant')).toBe('primary')
  expect(document.activeElement).toBe(keep)
  dialog.getByRole('checkbox', { name: "Don't ask again" }).focus()
  await user.keyboard(' ')
  await user.click(keep)
  await waitFor(() => expect(window.citadex.settings.set).toHaveBeenCalledWith('library.askAboutOrphans', 'false'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.citadex.library.deleteFromLibrary).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'More options for Methods' })).toBeNull()
})

test('Notebook Source menu confirms Delete from Library with no Notebook usage and removes the Source after deletion', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'More options for Methods' }))
  const items = screen.getAllByRole('menuitem')
  const remove = screen.getByRole('menuitem', { name: 'Remove from Notebook' })
  const action = screen.getByRole('menuitem', { name: 'Delete from Library' })
  expect(items.indexOf(action)).toBe(items.indexOf(remove) + 1)
  expect(action.classList.contains('text-danger')).toBe(true)
  await user.click(action)
  const dialog = within(await screen.findByRole('dialog', { name: 'Delete “Methods” from your Library?' }))
  expect(dialog.getByText("It isn't in any Notebook. You can restore it from Trash for 30 days.")).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Delete from Library' }))
  expect(window.citadex.library.deleteFromLibrary).toHaveBeenCalledWith(notebookSources[0].id)
  expect(await screen.findByText('No Sources yet.')).toBeDefined()
  expect(screen.queryByRole('checkbox', { name: 'Include Methods' })).toBeNull()
})

test('an orphaned Source can move to Trash without disabling future prompts', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  removeFromNotebook.mockResolvedValue({ orphaned: true })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove from Notebook' }))
  const dialog = within(await screen.findByRole('dialog'))
  const move = dialog.getByRole('button', { name: 'Move to Trash' })
  expect(move.getAttribute('data-variant')).toBe('ghost')
  await user.click(move)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(window.citadex.library.deleteFromLibrary).toHaveBeenCalledWith(notebookSources[0].id)
  expect(window.citadex.settings.set).not.toHaveBeenCalled()
})

test.each([
  { ask: 'false', orphaned: true, notebookOnly: false },
  { ask: 'true', orphaned: false, notebookOnly: false },
  { ask: 'true', orphaned: true, notebookOnly: true },
])('removal skips the orphan pop-up when ask=$ask, orphaned=$orphaned, Notebook-only=$notebookOnly', async ({ ask, orphaned, notebookOnly }) => {
  const user = userEvent.setup()
  notebookSources = [source({ notebookOnly })]
  removeFromNotebook.mockResolvedValue({ orphaned })
  vi.mocked(window.citadex.settings.get).mockResolvedValue(ask)
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'More options for Methods' }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove from Notebook' }))
  await screen.findByText(notebookOnly ? 'Sent to Trash' : 'Removed from this Notebook')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.citadex.library.deleteFromLibrary).not.toHaveBeenCalled()
})

test('Notebook-only Sources do not offer Delete from Library', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ notebookOnly: true })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'More options for Methods' }))
  expect(screen.getByRole('menuitem', { name: 'Remove from Notebook' })).toBeDefined()
  expect(screen.queryByRole('menuitem', { name: 'Delete from Library' })).toBeNull()
})

test('Source menu opens Bibliographic details, Cancel discards local edits, and Save changes only the edited field', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  let details: BibliographicDetails = {
    fields: { type: '', authors: [], year: '', venue: 'Original venue', volume: '', issue: '', pages: '', doi: '', url: '', citationKey: '' },
    origins: { venue: 'pdf' }, aiPages: {},
  }
  Object.assign(window.citadex.library, {
    details: vi.fn(async () => details),
    setDetails: vi.fn(async (_id: string, partial: Partial<BibliographicDetails['fields']>) => {
      details = { ...details, fields: { ...details.fields, ...partial }, origins: { venue: 'user' } }
      return details
    }),
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Methods' })
  await user.click(trigger)
  const item = screen.getByRole('menuitem', { name: 'Bibliographic details' })
  item.focus()
  await user.keyboard('{Enter}')
  let dialog = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  expect(window.citadex.library.details).toHaveBeenCalledWith(notebookSources[0].id)
  expect(dialog.getByText('From the PDF')).toBeDefined()
  await user.clear(dialog.getByRole('textbox', { name: 'Venue' }))
  await user.type(dialog.getByRole('textbox', { name: 'Venue' }), 'Discarded venue')
  expect(dialog.getByText('Edited by you')).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(window.citadex.library.setDetails).not.toHaveBeenCalled()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Bibliographic details' }))
  dialog = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  expect(dialog.getByRole<HTMLInputElement>('textbox', { name: 'Venue' }).value).toBe('Original venue')
  expect(dialog.getByText('From the PDF')).toBeDefined()
  await user.clear(dialog.getByRole('textbox', { name: 'Venue' }))
  await user.type(dialog.getByRole('textbox', { name: 'Venue' }), 'Saved venue')
  await user.click(dialog.getByRole('button', { name: 'Save details' }))
  await waitFor(() => expect(window.citadex.library.setDetails).toHaveBeenCalledExactlyOnceWith(notebookSources[0].id, { venue: 'Saved venue' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Bibliographic details' }))
  dialog = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  expect(dialog.getByText('Edited by you')).toBeDefined()
  expect(dialog.getByRole<HTMLInputElement>('textbox', { name: 'Venue' }).value).toBe('Saved venue')
  await user.click(dialog.getByRole('textbox', { name: 'Venue' }))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(trigger))
})

test('Add note creates a Note, opens it with its content and focuses the editor', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Add note' }))
  const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Note text' })
  expect(window.citadex.workspace.createNote).toHaveBeenCalledExactlyOnceWith(notebook.id)
  expect(window.citadex.workspace.getNote).toHaveBeenCalledWith('note-1')
  expect(editor.value).toBe('')
  await waitFor(() => expect(document.activeElement).toBe(editor))
})

test('wires NoteEditor saves and title changes, and reopens with cached Markdown', async () => {
  notebookNotes = [note({ title: 'Research note', markdown: '# Findings\n\nA draft' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Research note' }))
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note text' })
  expect(editor.value).toBe('# Findings\n\nA draft')
  expect(document.activeElement).toBe(editor)
  // JSDOM's zero-sized resize handles intercept user.type's synthetic click.
  // The editor is already focused; exercise typing and title navigation by keyboard.
  await user.keyboard('{Control>}{End}{/Control}!')
  expect(window.citadex.workspace.saveNote).toHaveBeenCalledExactlyOnceWith('note-1', '# Findings\n\nA draft!')
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Note title' }))
  await user.keyboard('{End}!')
  expect(window.citadex.workspace.renameNote).toHaveBeenCalledExactlyOnceWith('note-1', 'Research note!')
  await user.click(screen.getByRole('button', { name: 'Close note' }))
  expect(screen.queryByRole('textbox', { name: 'Note text' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Open Research note!' }))
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note text' }).value).toBe('# Findings\n\nA draft!')
  expect(window.citadex.workspace.getNote).toHaveBeenCalledTimes(1)
  expect(window.citadex.workspace.saveNote).toHaveBeenCalledTimes(1)
})

test('at 1280px a Note sits beside the Chat in equal columns, Chat first, and can be closed by keyboard', async () => {
  setViewport(1280)
  notebookNotes = [note({ title: 'Research note', markdown: 'A draft' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Research note' }))
  const chatRegion = screen.getByRole('region', { name: 'Chat' })
  const noteRegion = screen.getByRole('region', { name: 'Note' })
  const columns = chatRegion.parentElement!
  expect(Array.from(columns.children)).toEqual([chatRegion, noteRegion])
  expect(columns.classList.contains('grid')).toBe(true)
  expect(columns.classList.contains('grid-cols-2')).toBe(true)
  expect(screen.queryByRole('button', { name: 'Back to the Chat' })).toBeNull()
  await user.tab({ shift: true })
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close note' }))
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('region', { name: 'Note' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Chat' })).toBe(chatRegion)
})

test('at 900px a Note replaces the Chat and Back returns to the Chat by keyboard', async () => {
  setViewport(900)
  notebookNotes = [note({ title: 'Research note', markdown: 'A draft' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Expand Studio' }))
  await user.click(await screen.findByRole('button', { name: 'Open Research note' }))
  expect(screen.getByRole('region', { name: 'Note' })).toBeDefined()
  expect(screen.queryByRole('region', { name: 'Chat' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Close note' })).toBeNull()
  const back = screen.getByRole('button', { name: 'Back to the Chat' })
  await user.tab({ shift: true })
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(back)
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: 'Chat' })).toBeDefined()
  expect(screen.queryByRole('region', { name: 'Note' })).toBeNull()
})

test.each([false, true])('SourceRow Tags menu creates tags, retains existing tags and restores focus (Notebook-only: %s)', async notebookOnly => {
  const user = userEvent.setup()
  notebookSources = [source({ notebookOnly })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const trigger = await screen.findByRole('button', { name: 'More options for Methods' })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  const input = await screen.findByRole('combobox', { name: 'Find or create a tag' })
  expect(document.activeElement).toBe(input)
  expect(screen.getByRole('option', { name: 'HCI', selected: true })).toBeDefined()
  await user.type(input, 'CG')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.create).toHaveBeenCalledWith('source', 'CG'))
  await waitFor(() => expect(window.citadex.tags.setSourceTags).toHaveBeenLastCalledWith(notebookSources[0].id, ['hci', 'cg']))
  expect(screen.getByRole('option', { name: 'CG', selected: true })).toBeDefined()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  await screen.findByRole('combobox', { name: 'Find or create a tag' })
  await user.keyboard('{Tab}')
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Include Methods' }))
})

test('Studio offers a disabled Deep Dive Audio tile without Sources and an Artifacts section', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })
  const tile = screen.getByRole('button', { name: 'Deep Dive Audio' })
  expect(tile.getAttribute('aria-disabled')).toBe('true')
  expect(document.getElementById(tile.getAttribute('aria-describedby')!)?.textContent).toBe('Add a Source first.')
  await user.click(tile)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Artifacts' })).getByText('Artifacts you create will appear here.')).toBeDefined()
})

test('Deep Dive Audio opens a Sheet with 10 minutes chosen and the Studio Source selection', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'ready', title: 'Ready Source' }), source({ id: 'reading', title: 'Reading Source', state: 'reading' })]
  studioSourceSelection = ['ready']
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Include Ready Source' })
  await user.click(screen.getByRole('button', { name: 'Deep Dive Audio' }))
  const sheet = screen.getByRole('dialog', { name: 'Deep Dive Audio' })
  const length = within(sheet).getByRole('group', { name: 'Length (minutes)' })
  expect(within(length).getByRole('button', { name: '10' }).getAttribute('aria-pressed')).toBe('true')
  for (const label of ['5', '15', '20', '30']) expect(within(length).getByRole('button', { name: label }).getAttribute('aria-pressed')).toBe('false')
  expect(window.citadex.workspace.studioSourceSelection).toHaveBeenCalledWith(notebook.id)
  expect(within(sheet).getByRole('checkbox', { name: 'Include Ready Source' }).getAttribute('aria-checked')).toBe('true')
  expect(within(sheet).getByRole('checkbox', { name: 'Include Reading Source' }).getAttribute('aria-disabled')).toBe('true')
  expect(within(sheet).getByText('Sources')).toBeDefined()
})

test('Deep Dive Audio saves each Studio Source selection change and requires a ticked ready Source', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'first', title: 'First Source' }), source({ id: 'second', title: 'Second Source' })]
  studioSourceSelection = ['first', 'second']
  selectedSources = ['first']
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Include First Source' })
  await user.click(screen.getByRole('button', { name: 'Deep Dive Audio' }))
  const sheet = screen.getByRole('dialog', { name: 'Deep Dive Audio' })
  await user.click(within(sheet).getByRole('checkbox', { name: 'Include First Source' }))
  expect(window.citadex.workspace.setStudioSourceSelection).toHaveBeenLastCalledWith(notebook.id, ['second'])
  await user.click(within(sheet).getByRole('checkbox', { name: 'Include Second Source' }))
  expect(window.citadex.workspace.setStudioSourceSelection).toHaveBeenLastCalledWith(notebook.id, [])
  const generate = within(sheet).getByRole('button', { name: 'Generate now' })
  expect(generate.hasAttribute('disabled')).toBe(true)
  expect(document.getElementById(generate.getAttribute('aria-describedby')!)?.textContent).toBe('Tick at least one Source')
  await user.click(within(sheet).getByRole('checkbox', { name: 'Include First Source' }))
  expect(generate.hasAttribute('disabled')).toBe(false)
  expect(window.citadex.workspace.setStudioSourceSelection).toHaveBeenLastCalledWith(notebook.id, ['first'])
  expect(window.citadex.workspace.setChatSourceSelection).not.toHaveBeenCalled()
})

test('Generate now queues the chosen length and ticked ready Sources in Artifacts with the tool icon', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'first', title: 'First Source' }), source({ id: 'second', title: 'Second Source' }), source({ id: 'reading', title: 'Reading Source', state: 'reading' })]
  studioSourceSelection = ['first', 'second', 'reading']
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Include First Source' })
  await user.click(screen.getByRole('button', { name: 'Deep Dive Audio' }))
  const sheet = screen.getByRole('dialog', { name: 'Deep Dive Audio' })
  await user.click(within(sheet).getByRole('button', { name: '15' }))
  await user.click(within(sheet).getByRole('checkbox', { name: 'Include Second Source' }))
  await user.click(within(sheet).getByRole('button', { name: 'Generate now' }))
  expect(window.citadex.jobs.startDeepDive).toHaveBeenCalledWith(notebook.id, { minutes: 15, sourceIds: ['first'], lineUp: {
    hosts: [
      { slot: 1, voiceId: 'david', roleId: 'lead' },
      { slot: 2, voiceId: 'siren', roleId: 'curious-co-host' },
    ],
  } })
  expect(screen.queryByRole('dialog', { name: 'Deep Dive Audio' })).toBeNull()
  const row = within(screen.getByRole('region', { name: 'Artifacts' })).getByRole('group', { name: 'Deep Dive Audio' })
  expect(within(row).getByText('Queued')).toBeDefined()
  expect(row.querySelector('.bg-cobalt svg.lucide-play')).not.toBeNull()
})

test('Deep Dive Audio shows a danger toast when the job cannot start', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'first', title: 'First Source' })]
  studioSourceSelection = ['first']
  vi.mocked(window.citadex.jobs.startDeepDive).mockRejectedValueOnce(new Error('Queue unavailable'))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Include First Source' })
  await user.click(screen.getByRole('button', { name: 'Deep Dive Audio' }))
  await user.click(screen.getByRole('button', { name: 'Generate now' }))
  const message = await screen.findByText('Could not start the Deep Dive. Try again.')
  expect(message.closest('[role="status"]')?.querySelector('.text-danger-fill')).not.toBeNull()
  expect(screen.getByRole('dialog', { name: 'Deep Dive Audio' })).toBeDefined()
})

async function openRowMenu(user: ReturnType<typeof userEvent.setup>, row: HTMLElement) {
  within(row).getByRole('button', { name: 'More options for Research podcast' }).focus()
  await user.keyboard('{Enter}')
}

test.each(['queued', 'running', 'waiting', 'paused', 'failed', 'done'] as const)('Studio Artifacts shows a %s job and its actions', async state => {
  const user = userEvent.setup()
  notebookJobs = [outputJob({ state, progress: 0.4, step: state === 'waiting' ? 'Waiting for the chat to finish' : 'Writing the script', error: state === 'failed' ? 'The audio engine closed. Your script is kept.' : null })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = screen.getByRole('region', { name: 'Artifacts' })
  const row = await within(outputs).findByRole('group', { name: 'Research podcast' })
  expect(window.citadex.jobs.list).toHaveBeenCalledWith(notebook.id)
  if (state === 'queued') expect(within(row).getByText('Queued')).toBeDefined()
  if (state === 'running') {
    expect(within(row).getByText('Writing the script · step 2 of 4')).toBeDefined()
    expect(within(row).getByRole('progressbar', { name: 'Research podcast progress' }).getAttribute('aria-valuenow')).toBe('40')
  } else expect(within(row).queryByRole('progressbar')).toBeNull()
  if (state === 'waiting') expect(within(row).getByText('Waiting for the chat to finish')).toBeDefined()
  if (state === 'failed') {
    expect(within(row).getByText('Failed')).toBeDefined()
    expect(within(row).getByText('The audio engine closed. Your script is kept.')).toBeDefined()
    await user.click(within(row).getByRole('button', { name: 'Retry Research podcast' }))
    expect(window.citadex.jobs.retry).toHaveBeenCalledWith('job-1')
  }
  if (['queued', 'running', 'waiting'].includes(state)) expect(row.getAttribute('aria-busy')).toBe('true')
  else expect(row.hasAttribute('aria-busy')).toBe(false)
  if (state === 'running' || state === 'waiting') {
    await user.click(within(row).getByRole('button', { name: 'Pause Research podcast' }))
    expect(window.citadex.jobs.pause).toHaveBeenCalledWith('job-1')
    await openRowMenu(user, row)
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel' }))
    expect(window.citadex.jobs.cancel).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Cancel demo' }))
    expect(window.citadex.jobs.cancel).toHaveBeenCalledWith('job-1')
  }
  if (state === 'queued') {
    await openRowMenu(user, row)
    await user.click(await screen.findByRole('menuitem', { name: 'Pause' }))
    expect(window.citadex.jobs.pause).toHaveBeenCalledWith('job-1')
  }
  if (state === 'paused') {
    expect(within(row).getByText('Paused')).toBeDefined()
    await user.click(within(row).getByRole('button', { name: 'Resume Research podcast' }))
    expect(window.citadex.jobs.resume).toHaveBeenCalledWith('job-1')
  }
  if (state === 'done') expect(within(row).queryByRole('button', { name: /^(Pause|Resume|Cancel) / })).toBeNull()
  if (state === 'done') expect(within(row).getByText('Ready')).toBeDefined()
})

test('Studio Artifacts removes a failed job with an Undo toast', async () => {
  const user = userEvent.setup()
  notebookJobs = [outputJob({ state: 'failed', error: 'Stopped.' })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await within(screen.getByRole('region', { name: 'Artifacts' })).findByRole('group', { name: 'Research podcast' })
  await openRowMenu(user, row)
  await user.click(await screen.findByRole('menuitem', { name: 'Remove' }))
  expect(window.citadex.jobs.remove).toHaveBeenCalledWith('job-1')
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(window.citadex.jobs.undoRemove).toHaveBeenCalledWith('job-1')
})

test.each([
  ['pause', 'running', 'Pause Research podcast', 'Could not pause this job. Try again.'],
  ['resume', 'paused', 'Resume Research podcast', 'Could not resume this job. Try again.'],
  ['retry', 'failed', 'Retry Research podcast', 'Could not retry this job. Try again.'],
] as const)('Studio Artifacts shows a danger toast when %s fails', async (action, state, button, message) => {
  const user = userEvent.setup()
  notebookJobs = [outputJob({ state })]
  vi.mocked(window.citadex.jobs[action]).mockRejectedValueOnce(new Error('nope'))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await within(screen.getByRole('region', { name: 'Artifacts' })).findByRole('group', { name: 'Research podcast' })
  await user.click(within(row).getByRole('button', { name: button }))
  const text = await screen.findByText(message)
  expect(text.closest('[role="status"]')?.querySelector('.text-danger-fill')).not.toBeNull()
})

test('Studio Artifacts shows a danger toast when cancel or remove fails', async () => {
  const user = userEvent.setup()
  notebookJobs = [outputJob({ state: 'running' })]
  vi.mocked(window.citadex.jobs.cancel).mockRejectedValueOnce(new Error('nope'))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await within(screen.getByRole('region', { name: 'Artifacts' })).findByRole('group', { name: 'Research podcast' })
  await openRowMenu(user, row)
  await user.click(await screen.findByRole('menuitem', { name: 'Cancel' }))
  await user.click(await screen.findByRole('button', { name: 'Cancel demo' }))
  expect(await screen.findByText('Could not cancel this job. Try again.')).toBeDefined()
})

test('Studio Artifacts renders the newest job first', async () => {
  notebookJobs = [outputJob({ id: 'newer', title: 'Newer output' }), outputJob({ id: 'older', title: 'Older output' })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = screen.getByRole('region', { name: 'Artifacts' })
  const older = await within(outputs).findByRole('group', { name: 'Older output' })
  const newer = within(outputs).getByRole('group', { name: 'Newer output' })
  expect(newer.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('Studio Artifacts places a newly pushed job before existing jobs', async () => {
  notebookJobs = [outputJob({ id: 'older', title: 'Older output', state: 'done' })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = screen.getByRole('region', { name: 'Artifacts' })
  const older = await within(outputs).findByRole('group', { name: 'Older output' })
  act(() => jobListener?.(outputJob({ id: 'newer', title: 'Newer output', state: 'queued' })))
  const newer = within(outputs).getByRole('group', { name: 'Newer output' })
  expect(newer.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('Studio Artifacts follows changes for this Notebook, removes cancellations and unsubscribes', async () => {
  const view = render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = screen.getByRole('region', { name: 'Artifacts' })
  expect(await within(outputs).findByText('Artifacts you create will appear here.')).toBeDefined()
  act(() => jobListener?.(outputJob({ notebookId: 'other-notebook' })))
  expect(within(outputs).queryByRole('group')).toBeNull()
  act(() => jobListener?.(outputJob({ state: 'running', progress: 0.5 })))
  expect(within(outputs).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50')
  act(() => jobListener?.(outputJob({ state: 'cancelled' })))
  expect(within(outputs).queryByRole('group')).toBeNull()
  expect(within(outputs).getByText('Artifacts you create will appear here.')).toBeDefined()
  view.unmount()
  expect(jobListener).toBeUndefined()
})

test('shows Chat questions and live answer steps while preparing an answer', async () => {
  const user = userEvent.setup()
  let finishAsk!: (message: { id: string; chatId: string; role: 'assistant'; text: string; created: string; units: { id: string; kind: 'connective'; text: string; citations: never[] }[]; cutUnits: never[]; report: null }) => void
  askChat.mockReturnValue(new Promise(resolve => { finishAsk = resolve }))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })
  await waitFor(() => expect(window.citadex.chat.messages).toHaveBeenCalledWith('chat-1'))
  const composer = await screen.findByRole('textbox', { name: /Ask a question/ })
  expect((composer as HTMLTextAreaElement).disabled).toBe(false)
  fireEvent.change(composer, { target: { value: 'What did the study find?' } })
  expect((composer as HTMLTextAreaElement).value).toBe('What did the study find?')
  expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(false)
  await user.click(screen.getByRole('button', { name: 'Send' }))

  expect(askChat).toHaveBeenCalledWith('chat-1', 'What did the study find?')
  expect(screen.getByRole('article', { name: 'Question' }).textContent).toBe('What did the study find?')
  act(() => progressListener?.({ chatId: 'chat-1', type: 'finding' }))
  act(() => progressListener?.({ chatId: 'chat-1', type: 'writing' }))
  act(() => progressListener?.({ chatId: 'chat-1', type: 'checking', count: 3 }))
  const steps = screen.getByRole('list', { name: 'Answer steps' })
  expect(steps.textContent).toBe('Finding passagesWritingChecking 3 claims')
  expect(composer.matches(':disabled')).toBe(true)
  await act(async () => finishAsk({ id: 'answer-1', chatId: 'chat-1', role: 'assistant', text: 'Stored answer', created: '2026-03-18T12:00:00.000Z', units: [{ id: 'unit-1', kind: 'connective', text: 'Stored answer', citations: [] }], cutUnits: [], report: null }))
  expect(screen.getByText('Stored answer')).toBeDefined()
})

test('updates the open Chat title after its first question', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.workspace.listChats)
    .mockResolvedValueOnce([chat('chat-1', 'New chat')])
    .mockResolvedValueOnce([chat('chat-1', 'What did the study find?')])
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  const composer = await screen.findByRole('textbox', { name: /Ask a question/ })
  fireEvent.change(composer, { target: { value: 'What did the study find?' } })
  await user.click(screen.getByRole('button', { name: 'Send' }))

  const chatRegion = screen.getByRole('region', { name: 'Chat' })
  expect(await within(chatRegion).findByRole('heading', { name: 'What did the study find?' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'More options for What did the study find?' })).toBeDefined()
})

test('loads stored Chat turns, numbers citations per answer and opens a cited Source', async () => {
  const stored = {
    id: 'answer-stored', chatId: 'chat-1', role: 'assistant' as const, text: 'The study found an effect.', created: '2026-03-18T12:00:00.000Z',
    units: [
      { id: 'unit-1', kind: 'factual' as const, text: 'The study found an effect.', citations: [{ sourceId: 'source-1', sourceTitle: 'Methods', location: { type: 'page' as const, number: 2 }, passage: { page: 2, text: 'A cited passage from the Source.' }, quote: 'A cited passage' }] },
      { id: 'unit-2', kind: 'factual' as const, text: 'It was measured at follow-up.', citations: [{ sourceId: 'source-1', sourceTitle: 'Methods', location: { type: 'page' as const, number: 2 }, passage: { page: 2, text: 'A cited passage from the Source.' }, quote: 'A cited passage' }] },
    ], cutUnits: [{ id: 'cut-1', kind: 'factual' as const, text: 'A removed unsupported sentence.', citations: [] }],
    report: { units: [], cuts: ['cut-1'], passedAfterRepair: [] },
  }
  vi.mocked(window.citadex.chat.messages).mockResolvedValueOnce([
    { ...stored, id: 'question-stored', role: 'user', text: 'What happened?', units: [], cutUnits: [], report: null },
    stored,
  ])
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  expect(await screen.findByText('What happened?')).toBeDefined()
  expect(await screen.findByText('The study found an effect.')).toBeDefined()
  const citations = await screen.findAllByRole('button', { name: 'Citation 1: Methods, p. 2' })
  expect(citations).toHaveLength(2)
  await user.hover(citations[0])
  expect(await screen.findByText('A cited passage')).toBeDefined()
  expect(screen.getByText('Click to open the Source')).toBeDefined()
  screen.getByRole('log', { name: 'Chat messages' }).scrollTop = 42
  await user.click(citations[0])
  expect(await screen.findByLabelText('Cited passage')).toBeDefined()
  expect(screen.getByRole('region', { name: 'Source viewer' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to chat' }))
  expect(screen.getByRole('region', { name: 'Chat' })).toBeDefined()
  expect(screen.getByRole('log', { name: 'Chat messages' }).scrollTop).toBe(42)
  await user.click(screen.getByRole('button', { name: /1 sentence removed: not supported by your Sources/ }))
  expect(screen.getByText('A removed unsupported sentence.')).toBeDefined()
})

test('shows waiting and failure states and retries the failed question', async () => {
  let rejectAsk!: (reason: Error) => void
  askChat.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectAsk = reject }))
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })
  await waitFor(() => expect(progressListener).toBeDefined())
  const composer = await screen.findByRole('textbox', { name: /Ask a question/ })
  fireEvent.change(composer, { target: { value: 'Explain the result' } })
  await user.click(screen.getByRole('button', { name: 'Send' }))
  act(() => progressListener?.({ chatId: 'chat-1', type: 'waiting', message: 'Waiting for the podcast to finish its current step' }))
  expect(screen.getByText('Waiting for the podcast to finish its current step')).toBeDefined()
  await act(async () => rejectAsk(new Error('The answer could not be prepared.')))
  expect(screen.getByText('The answer could not be prepared.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(askChat).toHaveBeenCalledTimes(2))
  expect(askChat).toHaveBeenLastCalledWith('chat-1', 'Explain the result')
})

test('shows the Sources, resizable Chats and Studio panels with the latest Chat open', async () => {
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  const chatHeader = (await screen.findByRole('region', { name: 'Chat' })).querySelector('[data-area="chat-header"]')
  expect(chatHeader).not.toBeNull()
  expect(within(chatHeader as HTMLElement).getByRole('heading', { name: 'Latest Chat' })).toBeDefined()
  expect(chatHeader?.classList.contains('panel-header')).toBe(true)
  expect(chatHeader?.classList.contains('border-b')).toBe(true)
  expect(chatHeader?.classList.contains('border-line')).toBe(true)
  expect(chatHeader?.querySelector('.panel-title')).not.toBeNull()
  expect(await screen.findAllByRole('heading', { name: 'Sources' })).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'Chats' })).toBeDefined()
  expect(screen.getAllByRole('heading', { name: 'Studio' })).toHaveLength(1)
  expect(screen.getByRole('separator', { name: 'Resize Sources and Chats' })).toBeDefined()
  expect(screen.getAllByText('Latest Chat')).toHaveLength(2)
  expect(screen.getByText('Add sources, then ask a question about them.')).toBeDefined()
  const sources = screen.getByRole('region', { name: 'Sources' })
  const addSources = within(sources).getAllByRole('button', { name: 'Add sources' })[0]
  expect(addSources.hasAttribute('disabled')).toBe(false)
  expect(addSources.closest('section')).toBe(sources)
  const sourceSelection = within(sources).getByRole('region', { name: 'Notebook Sources' })
  expect(sourceSelection.textContent).toContain('No Sources yet.')
  expect(within(sourceSelection).getByRole('heading', { name: 'Notebook Sources' })).toBeDefined()
  const studio = screen.getByRole('region', { name: 'Studio' })
  expect(within(studio).getByRole('button', { name: 'Deep Dive Audio' })).toBeDefined()
  expect(within(studio).getByRole('button', { name: 'Collapse Studio' })).toBeDefined()
  expect(within(studio).queryByRole('button', { name: 'Explore Studio' })).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Chat' })).queryByRole('button', { name: /Back/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'Back to Home' })).toBeDefined()
})

test('Notebook exposes both panel width handles and marks the selected compact Chat', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.workspace.listChats).mockResolvedValue([chat('chat-1', 'Latest Chat'), chat('chat-2', 'Earlier Chat')])
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const chats = await screen.findByRole('navigation', { name: 'Chats' })
  expect(within(chats).getByRole('button', { name: 'Latest Chat', current: 'page' })).toBeDefined()
  for (const name of ['Resize Sources panel', 'Resize Studio panel']) expect(screen.getByRole('separator', { name }).getAttribute('aria-orientation')).toBe('vertical')
  await user.click(within(chats).getByRole('button', { name: 'Earlier Chat' }))
  expect(within(chats).getByRole('button', { name: 'Earlier Chat', current: 'page' })).toBeDefined()
  expect(within(chats).getByRole('button', { name: 'Latest Chat' }).hasAttribute('aria-current')).toBe(false)
})

test('Notebook restores side panel widths from the app-wide storage key', async () => {
  localStorage.setItem('notebook-panel-widths.left', '400')
  localStorage.setItem('notebook-panel-widths.right', '420')
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  expect(screen.getByRole('separator', { name: 'Resize Sources panel' }).getAttribute('aria-valuetext')).toBe('400 pixels')
  expect(screen.getByRole('separator', { name: 'Resize Studio panel' }).getAttribute('aria-valuetext')).toBe('420 pixels')
})

test('Sources can collapse to a persistent rail with Add sources while Studio is collapsed too', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  const collapseSources = await screen.findByRole('button', { name: 'Collapse Sources' })
  collapseSources.focus()
  await user.keyboard('{Enter}')
  expect(localStorage.getItem('notebook.notebook-1.sources-panel')).toBe('collapsed')
  const sourcesRail = screen.getByRole('navigation', { name: 'Sources' })
  expect(sourcesRail.classList.contains('w-14')).toBe(true)
  expect(within(sourcesRail).getByRole('button', { name: 'Expand Sources' })).toBeDefined()
  await user.click(within(sourcesRail).getByRole('button', { name: 'Add sources' }))
  expect(await screen.findByRole('dialog', { name: 'Add sources' })).toBeDefined()
  await user.click(within(screen.getByRole('dialog', { name: 'Add sources' })).getByRole('button', { name: 'Close' }))

  await user.click(screen.getByRole('button', { name: 'Collapse Studio' }))
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
  expect(screen.getByRole('navigation', { name: 'Sources' })).toBeDefined()

  cleanup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  expect(screen.getByRole('navigation', { name: 'Sources' })).toBeDefined()
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
})

const source = (overrides: Partial<Source> = {}): Source => ({ id: 'source-1', sha256: 'hash', originalFilename: 'Methods.pdf', storedPath: 'D:/Library/Methods.pdf', type: 'pdf', userTitle: null, parserTitle: null, propertyTitle: null, title: 'Methods', state: 'ready', error: null, missingOnDisk: false, created: '2026-03-18T12:00:00.000Z', ...overrides })

test('Search your Library adds a matching Source to this Notebook', async () => {
  const user = userEvent.setup()
  const result = Object.assign(source({ id: 'source-2', title: 'Methods in learning' }), { tags: ['HCI', 'Reading list', 'Research'] })
  recentLibrarySources.mockResolvedValue([Object.assign(source({ id: 'recent-1', title: 'Recently imported' }), { tags: ['AI'] })])
  searchLibrary.mockResolvedValue([result])
  addToNotebook.mockResolvedValue(result)
  notebookSources = []
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const sources = within(screen.getByRole('region', { name: 'Sources' }))
  await user.click(sources.getByRole('button', { name: 'Search your Library' }))
  const dialog = screen.getByRole('dialog', { name: 'Search your Library' })
  const search = within(dialog).getByRole('searchbox', { name: 'Search your Library' })
  expect(document.activeElement).toBe(search)
  expect(await within(dialog).findByText('Recently added')).toBeDefined()
  expect(within(dialog).getByText('Recently imported')).toBeDefined()
  expect(within(dialog).getByText('Search by title or tag.')).toBeDefined()
  await user.type(search, 'method')

  const resultRow = (await within(dialog).findByText('Methods in learning')).closest('[role="listitem"]') as HTMLElement
  expect(within(resultRow).getByText('HCI')).toBeDefined()
  expect(within(resultRow).getByText('Reading list')).toBeDefined()
  expect(within(resultRow).getByText('+1')).toBeDefined()
  await user.click(within(resultRow).getByRole('button', { name: 'Add' }))

  expect(searchLibrary).toHaveBeenLastCalledWith(notebook.id, 'method')
  expect(addToNotebook).toHaveBeenCalledWith(notebook.id, result.id)
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(await screen.findByRole('group', { name: 'Methods in learning' })).toBeDefined()
  expect(await screen.findByText('Added to this Notebook')).toBeDefined()
})

test('Search your Library explains when there are no other Library Sources', async () => {
  const user = userEvent.setup()
  recentLibrarySources.mockResolvedValue([])
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(within(screen.getByRole('region', { name: 'Sources' })).getByRole('button', { name: 'Search your Library' }))
  const dialog = screen.getByRole('dialog', { name: 'Search your Library' })
  expect(await within(dialog).findByText('Your Library has no other Sources yet.')).toBeDefined()
  const search = within(dialog).getByRole('searchbox', { name: 'Search your Library' })
  await user.type(search, 'absent')
  expect(await within(dialog).findByText('No matching Sources.')).toBeDefined()
})

test('Add sources can keep a file Notebook-only and shows its mark and changed status with Re-read', async () => {
  const user = userEvent.setup()
  notebookSources = []
  const privateSource = source({ notebookOnly: true, storedPath: 'D:/papers/Methods.pdf', changedOnDisk: true })
  libraryImport.mockResolvedValue([{ outcome: 'added', source: privateSource }])
  rereadSource.mockResolvedValue({ ...privateSource, changedOnDisk: false })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(within(screen.getByRole('region', { name: 'Sources' })).getAllByRole('button', { name: 'Add sources' })[0])
  const sheet = screen.getByRole('dialog', { name: 'Add sources' })
  await user.click(within(sheet).getByRole('checkbox', { name: "Keep in this Notebook only (don't add to the Library)" }))
  await user.click(within(sheet).getByRole('button', { name: 'Browse files' }))

  await waitFor(() => expect(libraryImport).toHaveBeenCalledWith('notebook-1', ['D:/papers/selected.pdf'], { notebookOnly: true }))
  await user.click(within(sheet).getByRole('button', { name: 'Done' }))
  const row = await screen.findByRole('group', { name: 'Methods' })
  expect(within(row).getByRole('img', { name: 'Notebook-only · read from D:/papers/Methods.pdf, not in your Library' })).toBeDefined()
  expect(within(row).getByText('Changed on disk')).toBeDefined()
  await user.click(within(row).getByRole('button', { name: 'More options for Methods' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Re-read' }))
  await waitFor(() => expect(rereadSource).toHaveBeenCalledWith('source-1'))
  expect(await screen.findByText('Source re-read')).toBeDefined()
  await user.click(within(screen.getByRole('group', { name: 'Methods' })).getByRole('button', { name: 'More options for Methods' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Add to Library' }))
  await waitFor(() => expect(addSourceToLibrary).toHaveBeenCalledWith('source-1'))
  expect(await screen.findByText('Added to your Library')).toBeDefined()
})

test('missing Notebook-only Sources can locate a matching file or confirm re-reading a changed file', async () => {
  const user = userEvent.setup()
  const privateSource = source({ notebookOnly: true, storedPath: 'D:/papers/missing.pdf' })
  notebookSources = [privateSource]
  viewerResult = { kind: 'missing', title: 'Methods', fileName: 'Methods.pdf', message: "Can't find Methods.pdf at D:/papers/missing.pdf" }
  locateSource.mockImplementation(async (_id: string, _path: string, allowChanged?: boolean) => {
    if (!allowChanged) throw new Error('The selected file has changed. Re-read this Source to use it.')
    return { ...privateSource, changedOnDisk: false }
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'Methods' }))
  const viewer = await screen.findByRole('region', { name: 'Methods' })
  expect(within(viewer).getByText("Can't find Methods.pdf at D:/papers/missing.pdf")).toBeDefined()
  await user.click(within(viewer).getByRole('button', { name: 'Locate file' }))
  const confirm = await screen.findByRole('alertdialog', { name: 'This file has changed' })
  expect(within(confirm).getByText('The selected file is different. Re-read it to update this Notebook-only Source.')).toBeDefined()
  await user.click(within(confirm).getByRole('button', { name: 'Re-read' }))
  await waitFor(() => expect(locateSource).toHaveBeenLastCalledWith('source-1', 'D:/papers/selected.pdf', true))
  await waitFor(() => expect(rereadSource).toHaveBeenCalledWith('source-1'))
  expect(await screen.findByText('Source re-read')).toBeDefined()
})

test('a missing Notebook-only Source offers Locate file from its row Menu and clears File not found after locating', async () => {
  const user = userEvent.setup()
  const privateSource = source({ notebookOnly: true, missingOnDisk: true, storedPath: 'D:/papers/missing.pdf' })
  notebookSources = [privateSource]
  locateSource.mockResolvedValue({ ...privateSource, missingOnDisk: false, storedPath: 'D:/papers/selected.pdf' })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await screen.findByRole('group', { name: 'Methods' })
  expect(within(row).getByText('File not found')).toBeDefined()
  expect(within(row).queryByText('Changed on disk')).toBeNull()
  await user.click(within(row).getByRole('button', { name: 'More options for Methods' }))
  expect(screen.queryByRole('menuitem', { name: 'Re-read' })).toBeNull()
  await user.click(await screen.findByRole('menuitem', { name: 'Locate file' }))
  await waitFor(() => expect(locateSource).toHaveBeenCalledWith('source-1', 'D:/papers/selected.pdf', false))
  expect(await screen.findByText('File located')).toBeDefined()
  expect(screen.queryByText('File not found')).toBeNull()
})

test('an unchanged Notebook-only Source does not offer Re-read or Locate file', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ notebookOnly: true, changedOnDisk: false })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await screen.findByRole('group', { name: 'Methods' })
  await user.click(within(row).getByRole('button', { name: 'More options for Methods' }))
  expect(await screen.findByRole('menuitem', { name: 'Add to Library' })).toBeDefined()
  expect(screen.queryByRole('menuitem', { name: 'Re-read' })).toBeNull()
  expect(screen.queryByRole('menuitem', { name: 'Locate file' })).toBeNull()
})

test.each(['row', 'known link', 'unknown link'] as const)('viewer fallback uses readable Source details for a %s', async entry => {
  const user = userEvent.setup()
  const sourceId = 'de76af83-fd22-4c2a-9b07-7452c08d5de1'
  notebookSources = entry === 'unknown link' ? [] : [source({ id: sourceId })]
  viewerSource.mockRejectedValue(new Error('Source not found'))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}}
    source={entry === 'row' ? undefined : { sourceId }} />)
  if (entry === 'row') await user.click(await screen.findByRole('button', { name: 'Methods' }))
  const message = entry === 'unknown link' ? "Can't open this Source" : "Can't find Methods.pdf at D:/Library/Methods.pdf"
  expect(await screen.findByText(message)).toBeDefined()
  expect(screen.getByRole('region', { name: 'Source viewer' }).textContent).not.toContain(sourceId)
})

test('Rename saves a user title and Remove from Notebook clears membership and selection', async () => {
  const user = userEvent.setup()
  notebookSources = [source()]
  selectedSources = ['source-1']
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await screen.findByRole('group', { name: 'Methods' })
  await user.click(within(row).getByRole('button', { name: 'More options for Methods' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  const dialog = screen.getByRole('dialog', { name: 'Rename Source' })
  await user.clear(within(dialog).getByRole('textbox', { name: 'Source title' }))
  await user.type(within(dialog).getByRole('textbox', { name: 'Source title' }), 'My methods')
  await user.click(within(dialog).getByRole('button', { name: 'Save source title' }))
  expect(renameSource).toHaveBeenCalledWith('source-1', 'My methods')
  expect(await screen.findByRole('group', { name: 'My methods' })).toBeDefined()

  const renamedRow = screen.getByRole('group', { name: 'My methods' })
  await user.click(within(renamedRow).getByRole('button', { name: 'More options for My methods' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Remove from Notebook' }))
  await waitFor(() => expect(removeFromNotebook).toHaveBeenCalledWith(notebook.id, 'source-1'))
  expect(screen.queryByRole('group', { name: 'My methods' })).toBeNull()
  expect(screen.getByText('0 sources')).toBeDefined()
})

test('opens a Source from its title and returns to the Chat with Back', async () => {
  notebookSources = [source({ type: 'docx' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'Methods' }))
  expect(viewerSource).toHaveBeenCalledWith('source-1')
  expect(await screen.findByRole('heading', { name: 'Page 2' })).toBeDefined()
  expect(screen.getByText('A cited passage from the Source.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to chat' }))
  expect(screen.getByRole('region', { name: 'Chat' })).toBeDefined()
})

test('opens a Source with a page and quote, and shows the missing-file Alert', async () => {
  notebookSources = [source({ type: 'docx' })]
  const user = userEvent.setup()
  const citation = { sourceId: 'source-1', page: 2, quote: 'A cited passage from the Source.' }
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} source={citation} />)
  expect(await screen.findByLabelText('Cited passage')).toBeDefined()
  expect(viewerSource).toHaveBeenCalledWith('source-1')
  await user.click(screen.getByRole('button', { name: 'Back to chat' }))

  viewerResult = { kind: 'missing', title: 'Methods', fileName: 'Methods.docx', message: "Can't find Methods.docx at D:/Library/Methods.docx" }
  await user.click(screen.getByRole('button', { name: 'Methods' }))
  expect((await screen.findByRole('alert')).textContent).toContain("Can't find Methods.docx at D:/Library/Methods.docx")
})

test.each(['queued', 'ready'] as const)('an empty Chat with %s Sources shows the question hint without Add sources', async (state) => {
  notebookSources = [source({ state })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('group', { name: 'Methods' })
  const chat = screen.getByRole('region', { name: 'Chat' })
  expect(within(chat).getByText('Ask a question about your Sources.')).toBeDefined()
  expect(within(chat).queryByText('Add sources, then ask a question about them.')).toBeNull()
  expect(within(chat).queryByRole('heading', { name: 'Start a Chat' })).toBeNull()
  expect(within(chat).queryByRole('button', { name: 'Add sources' })).toBeNull()
})

test('adds and selects new Sources from events before import returns, and ignores other Notebooks', async () => {
  const user = userEvent.setup()
  let finishIntake!: (outcomes: SourceImportOutcome[]) => void
  libraryImport.mockReturnValue(new Promise<SourceImportOutcome[]>(resolve => { finishIntake = resolve }))
  let finishInitialList!: (sources: NotebookSource[]) => void
  vi.mocked(window.citadex.library.listNotebookSources).mockReturnValueOnce(new Promise<NotebookSource[]>(resolve => { finishInitialList = resolve }))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })
  await user.click(within(screen.getByRole('region', { name: 'Sources' })).getByRole('button', { name: 'Add sources' }))
  const sheet = screen.getByRole('dialog', { name: 'Add sources' })
  await user.click(within(sheet).getByRole('button', { name: 'Browse files' }))
  await waitFor(() => expect(libraryImport).toHaveBeenCalled())
  await user.click(within(sheet).getByRole('button', { name: 'Done' }))

  act(() => stateListener?.({ ...source({ state: 'queued' }), notebookIds: ['another-notebook'] }))
  expect(screen.queryByRole('group', { name: 'Methods' })).toBeNull()
  selectedSources = ['source-1']
  act(() => stateListener?.({ ...source({ state: 'queued' }), notebookIds: [notebook.id] }))
  const row = await screen.findByRole('group', { name: 'Methods' })
  expect(within(row).getByText('Queued')).toBeDefined()
  const checkbox = within(row).getByRole('checkbox', { name: 'Include Methods' })
  await waitFor(() => expect(checkbox.getAttribute('aria-checked')).toBe('true'))
  expect(checkbox.getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByText('1 source')).toBeDefined()
  await act(async () => { finishInitialList([]) })
  expect(screen.getByRole('group', { name: 'Methods' })).toBe(row)

  act(() => stateListener?.({ ...source({ state: 'reading' }), notebookIds: [notebook.id] }))
  expect(within(row).getByText('Reading')).toBeDefined()
  act(() => stateListener?.({ ...source(), notebookIds: [notebook.id] }))
  act(() => stateListener?.({ ...source({ title: 'Unrelated update' }), notebookIds: ['another-notebook'] }))
  await act(async () => { finishIntake([{ outcome: 'added', source: source({ state: 'queued' }) }]) })
  expect(screen.getAllByRole('group', { name: 'Methods' })).toHaveLength(1)
  expect(screen.queryByRole('group', { name: 'Unrelated update' })).toBeNull()
  expect(within(row).queryByText('Queued')).toBeNull()
  expect(within(row).queryByText('Reading')).toBeNull()
  expect(within(row).getByRole('checkbox', { name: 'Include Methods' }).hasAttribute('disabled')).toBe(false)
})

test('adds Sources from dropped and browsed files, shows skipped reasons and duplicate confirmation', async () => {
  const user = userEvent.setup()
  libraryImport.mockImplementation(async (_notebookId: string, paths: string[]) => {
    if (paths[0]?.endsWith('selected.pdf')) {
      notebookSources = [source()]
      selectedSources = ['source-1']
      return [{ outcome: 'added', source: source() }]
    }
    return [
      { outcome: 'skipped', reason: 'Not a supported file type' },
      { outcome: 'duplicate', source: source(), message: 'Already in your Library · added to this Notebook' },
    ]
  })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(within(screen.getByRole('region', { name: 'Sources' })).getAllByRole('button', { name: 'Add sources' })[0])
  const sheet = screen.getByRole('dialog', { name: 'Add sources' })
  expect(within(sheet).getByText('PDF, DOCX, PPTX or XLSX')).toBeDefined()
  expect(within(sheet).getByRole('button', { name: 'Browse files' })).toBeDefined()
  expect(within(sheet).getByRole('button', { name: 'Browse folder' })).toBeDefined()
  fireEvent.drop(within(sheet).getByRole('button', { name: /Drag and drop your files/ }), { dataTransfer: { files: [new File(['pdf'], 'selected.pdf', { type: 'application/pdf' })] } })
  await waitFor(() => expect(libraryImport).toHaveBeenCalledWith('notebook-1', ['D:/dropped/selected.pdf'], { notebookOnly: false }))
  await user.click(within(sheet).getByRole('button', { name: 'Browse files' }))
  await waitFor(() => expect(browseFiles).toHaveBeenCalledOnce())
  await user.click(within(sheet).getByRole('button', { name: 'Browse folder' }))
  await waitFor(() => expect(libraryImport).toHaveBeenCalledWith('notebook-1', ['D:/papers/nested/selected.docx'], { notebookOnly: false }))
  expect(within(sheet).getByRole('alert').textContent).toContain('Not a supported file type')
  expect(await screen.findByText('Already in your Library · added to this Notebook')).toBeDefined()
  await user.click(within(sheet).getByRole('button', { name: 'Done' }))
  expect(screen.queryByRole('dialog', { name: 'Add sources' })).toBeNull()
  expect(await screen.findByRole('group', { name: 'Methods' })).toBeDefined()
  expect(screen.getByText('1 source')).toBeDefined()
  expect(browseFolder).toHaveBeenCalledOnce()
})

test('shows live Source states, retries failed Sources and saves Chat Source selection', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ state: 'queued' })]
  selectedSources = []
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = await screen.findByRole('group', { name: 'Methods' })
  const checkbox = within(row).getByRole('checkbox', { name: 'Include Methods' })
  expect(checkbox.getAttribute('aria-disabled')).toBe('true')
  act(() => stateListener?.({ ...source({ state: 'reading' }), notebookIds: [notebook.id] }))
  expect(within(row).getByText('Reading')).toBeDefined()
  act(() => stateListener?.({ ...source({ state: 'failed', error: 'Could not read this Source.' }), notebookIds: [notebook.id] }))
  expect(within(row).getByText('Could not read this Source.')).toBeDefined()
  await user.click(within(row).getByRole('button', { name: 'Retry Methods' }))
  expect(window.citadex.library.retry).toHaveBeenCalledWith('source-1')
  notebookSources = [source({ state: 'ready' })]
  act(() => stateListener?.({ ...source({ state: 'ready' }), notebookIds: [notebook.id] }))
  const readyRow = await screen.findByRole('group', { name: 'Methods' })
  const readyCheckbox = within(readyRow).getByRole('checkbox', { name: 'Include Methods' })
  await user.click(readyCheckbox)
  await waitFor(() => expect(window.citadex.workspace.setChatSourceSelection).toHaveBeenCalledWith('chat-1', ['source-1']))
  expect(screen.getByText('1 source')).toBeDefined()
})

test.each([900, 1279])('starts Studio in its 56px rail at %ipx so the Chat keeps the remaining width', async (width) => {
  setViewport(width)
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })

  expect(screen.getByRole('separator', { name: 'Resize Sources and Chats' })).toBeDefined()
  const rail = screen.getByRole('navigation', { name: 'Studio' })
  expect(rail.classList.contains('w-14')).toBe(true)
  expect(screen.queryByRole('separator', { name: 'Resize Studio panel' })).toBeNull()
  expect(screen.getByRole('separator', { name: 'Resize Sources panel' })).toBeDefined()
  const expand = within(rail).getByRole('button', { name: 'Expand Studio' })
  await user.hover(expand)
  expect(await screen.findByRole('tooltip', { name: 'Expand Studio' })).toBeDefined()
  await user.click(expand)
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
  expect(screen.queryByRole('navigation', { name: 'Studio' })).toBeNull()
})

test('remembers expanded and collapsed Studio choices separately for each Notebook viewer', async () => {
  setViewport(900)
  const user = userEvent.setup()
  const renderViewer = (viewerNotebook = notebook) => render(<NotebookScreen notebook={viewerNotebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const first = renderViewer()
  await user.click(screen.getByRole('button', { name: 'Expand Studio' }))
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
  first.unmount()

  const otherNotebook = { ...notebook, id: 'notebook-2', title: 'Other Notebook' }
  const other = renderViewer(otherNotebook)
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
  other.unmount()

  const reopened = renderViewer()
  await user.click(screen.getByRole('button', { name: 'Collapse Studio' }))
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
  reopened.unmount()

  setViewport(1280)
  const collapsed = renderViewer()
  expect(screen.getByRole('button', { name: 'Expand Studio' })).toBeDefined()
  collapsed.unmount()
  renderViewer(otherNotebook)
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
})

test('updates the default on resize and keeps Studio full width below 900px without losing a desktop choice', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
  setViewport(1279)
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
  setViewport(899)
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Collapse Studio' })).toBeNull()
  expect(screen.queryByRole('separator', { name: 'Resize Sources and Chats' })).toBeNull()
  setViewport(900)
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
  setViewport(1280)
  await user.click(screen.getByRole('button', { name: 'Collapse Studio' }))
  setViewport(375)
  const studio = screen.getByRole('region', { name: 'Studio' })
  expect(studio.classList.contains('max-panel-stack:w-full')).toBe(true)
  expect(screen.queryByRole('navigation', { name: 'Studio' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Collapse Studio' })).toBeNull()
  setViewport(1280)
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
})

test('fills the desktop viewport with independent columns and a pinned, readable Chat composer', async () => {
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })

  const layout = screen.getByRole('main', { name: 'Research' })
  const root = layout.parentElement!
  for (const className of ['flex', 'flex-col', 'min-panel-stack:h-screen', 'min-panel-stack:overflow-hidden']) expect(root.classList.contains(className)).toBe(true)
  expect(screen.getByRole('banner').classList.contains('shrink-0')).toBe(true)
  for (const className of ['min-h-0', 'flex-1', 'min-panel-stack:overflow-hidden']) expect(layout.classList.contains(className)).toBe(true)
  expect(layout.classList.contains('overflow-auto')).toBe(false)

  const chatRegion = screen.getByRole('region', { name: 'Chat' })
  const columns = screen.getByRole('separator', { name: 'Resize Sources panel' }).parentElement!
  expect(columns.closest('main')).toBe(layout)
  expect(chatRegion.closest('[data-panel]')!.parentElement).toBe(columns)
  expect(chatRegion.classList.contains('h-full')).toBe(true)
  expect(chatRegion.classList.contains('overflow-hidden')).toBe(true)
  const messages = within(chatRegion).getByRole('log', { name: 'Chat messages' })
  for (const className of ['min-h-0', 'flex-1', 'overflow-y-auto']) expect(messages.classList.contains(className)).toBe(true)
  const composer = within(chatRegion).getByRole('group', { name: 'Chat composer' })
  expect(messages.nextElementSibling).toBe(composer)
  expect(composer.classList.contains('shrink-0')).toBe(true)
  for (const element of [messages.firstElementChild!, composer]) {
    for (const className of ['mx-auto', 'w-full', 'max-w-measure']) expect(element.classList.contains(className)).toBe(true)
  }

  for (const name of ['Sources', 'Studio']) {
    const panel = screen.getByRole('region', { name })
    expect(panel.closest('[data-panel]')!.parentElement).toBe(columns)
    expect(screen.getByRole('separator', { name: `Resize ${name} panel` }).getAttribute('aria-orientation')).toBe('vertical')
    expect(panel.style.getPropertyValue('--panel-width')).not.toContain('360px')
  }
})

test('stacks the panels below the Chat without a split handle on a compact screen', async () => {
  vi.stubGlobal('matchMedia', vi.fn(() => Object.assign(new EventTarget(), { matches: true, media: '(width < 900px)' })))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })

  expect(screen.queryByRole('separator')).toBeNull()
  const chatRegion = screen.getByRole('region', { name: 'Chat' })
  const sources = screen.getByRole('region', { name: 'Sources' })
  const studio = screen.getByRole('region', { name: 'Studio' })
  expect(within(sources).queryByRole('button', { name: 'Collapse Sources' })).toBeNull()
  expect(chatRegion.compareDocumentPosition(sources) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(sources.compareDocumentPosition(studio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  for (const panel of [sources, studio]) {
    expect(panel.classList.contains('max-panel-stack:w-full')).toBe(true)
    expect(panel.classList.contains('max-panel-stack:h-auto')).toBe(true)
  }
})

test('creates, renames and moves a Chat to Trash', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'New chat' }))
  const chatMenu = await screen.findByRole('button', { name: 'More options for New chat' })
  await user.click(chatMenu)
  await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Methods review' } })
  await user.click(screen.getByRole('button', { name: 'Save chat' }))
  expect(await screen.findAllByText('Methods review')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'More options for Methods review' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Move Chat to Trash' })).getByRole('button', { name: 'Move to Trash' }))
  await waitFor(() => expect(window.citadex.workspace.deleteChat).toHaveBeenCalledWith('chat-2'))
})

test('renames a Note from its Artifacts menu', async () => {
  notebookNotes = [note({ title: 'Research note' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'More options for Research note' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  const field = screen.getByRole('textbox', { name: 'Note title' })
  expect(field).toHaveProperty('value', 'Research note')
  await user.clear(field)
  await user.type(field, 'Methods summary')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => expect(window.citadex.workspace.renameNote).toHaveBeenCalledWith('note-1', 'Methods summary'))
  expect(await screen.findByRole('button', { name: 'Open Methods summary' })).toBeDefined()
})

test('deletes an open Note immediately and offers Undo', async () => {
  notebookNotes = [note({ title: 'Research note' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Research note' }))

  await user.click(screen.getByRole('button', { name: 'More options for Research note' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

  expect(window.citadex.workspace.deleteNote).toHaveBeenCalledExactlyOnceWith('note-1')
  expect(screen.queryByRole('textbox', { name: 'Note text' })).toBeNull()
  expect((await screen.findByText('Note moved to Trash')).closest('[role="status"]')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDefined()
})

test('Undo restores a deleted Note to Artifacts', async () => {
  notebookNotes = [note({ title: 'Research note' })]
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'More options for Research note' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
  await user.click(await screen.findByRole('button', { name: 'Undo' }))

  expect(window.citadex.workspace.restoreTrashItem).toHaveBeenCalledExactlyOnceWith('note-1')
  expect(await screen.findByRole('button', { name: 'Open Research note' })).toBeDefined()
})

test('Notebook Sources show enrichment progress and update it from a pushed Source event', async () => {
  const publish = (updated: SourceStateChange) => stateListener?.(updated)
  notebookSources = [source({ title: 'A paper', enrichment: { state: 'running', step: 'figures', done: 3, total: 12 } })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = within(await screen.findByRole('group', { name: 'A paper' }))
  expect(row.getByText(/Enriching.*figures 3 of 12/)).toBeDefined()
  expect(row.getByRole('img', { name: 'Enriching' })).toBeDefined()
  act(() => publish?.({ ...source({ title: 'A paper', enrichment: { state: 'running', step: 'tables', done: null, total: null } }), notebookIds: [notebook.id] }))
  expect(await row.findByText(/Enriching.*tables/)).toBeDefined()
})



test('Notebook Sources show Enriching with a Spinner before the enrichment step is known', async () => {
  notebookSources = [source({ title: 'Starting paper', enrichment: { state: 'running', step: null, done: null, total: null } })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = within(await screen.findByRole('group', { name: 'Starting paper' }))
  expect(row.getByText('Enriching')).toBeDefined()
  expect(row.getByRole('img', { name: 'Enriching' })).toBeDefined()
})

test('Notebook Sources say Waiting to enrich for queued enrichment without a Spinner', async () => {
  notebookSources = [source({ title: 'Queued paper', enrichment: { state: 'queued', step: null, done: null, total: null } })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const row = within(await screen.findByRole('group', { name: 'Queued paper' }))
  expect(row.getByText('Waiting to enrich')).toBeDefined()
  expect(row.queryByRole('img', { name: 'Enriching' })).toBeNull()
  expect((row.getByRole('checkbox', { name: 'Include Queued paper' }) as HTMLButtonElement).disabled).toBe(false)
})

test('Notebook Source menus enrich eligible PDFs and retry failed enrichment', async () => {
  const user = userEvent.setup()
  notebookSources = [
    source({ id: 'plain-pdf', title: 'Plain PDF', enrichment: null }),
    source({ id: 'failed-pdf', title: 'Failed PDF', enrichment: { state: 'failed', step: null, done: null, total: null } }),
    source({ id: 'note', title: 'My note', type: 'note', enrichment: null }),
  ]
  Object.assign(window.citadex.library, { enrichNow: vi.fn(async () => {}) })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const plainMenu = within(await screen.findByRole('group', { name: 'Plain PDF' })).getByRole('button', { name: 'More options for Plain PDF' })
  await user.click(plainMenu)
  await user.click(await screen.findByRole('menuitem', { name: 'Enrich now' }))
  expect(window.citadex.library.enrichNow).toHaveBeenCalledWith('plain-pdf')
  expect(await screen.findByText('Enriching Plain PDF in the background')).toBeDefined()
  const failedMenu = within(screen.getByRole('group', { name: 'Failed PDF' })).getByRole('button', { name: 'More options for Failed PDF' })
  await user.click(failedMenu)
  await user.click(await screen.findByRole('menuitem', { name: 'Enrich again' }))
  expect(window.citadex.library.enrichNow).toHaveBeenCalledWith('failed-pdf')
  const noteMenu = within(screen.getByRole('group', { name: 'My note' })).getByRole('button', { name: 'More options for My note' })
  await user.click(noteMenu)
  expect(screen.queryByRole('menuitem', { name: /Enrich (now|again)/ })).toBeNull()
})

test('Make video on a Slides Artifact opens the Video sheet in deck mode with that deck chosen, from the row and from the deck view', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [slidesArtifact()]
  vi.mocked(window.citadex.artifacts.getSlides).mockResolvedValue(slidesArtifact())
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = within(await screen.findByRole('region', { name: 'Artifacts' }))
  await user.click(await outputs.findByRole('button', { name: 'More options for Methods deck' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Make video' }))
  let dialog = await screen.findByRole('dialog', { name: 'Video' })
  expect(within(dialog).getByRole('button', { name: 'Explain a slide deck' }).getAttribute('aria-pressed')).toBe('true')
  expect(within(dialog).getByRole('combobox', { name: 'Slide deck' }).textContent).toContain('Methods deck')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Video' })).toBeNull())
  await user.click(await outputs.findByRole('button', { name: 'Open Methods deck' }))
  await screen.findByRole('region', { name: 'Slides' })
  await user.click(within(screen.getByRole('region', { name: 'Slides' })).getByRole('button', { name: 'More options for Methods deck' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Make video' }))
  dialog = await screen.findByRole('dialog', { name: 'Video' })
  expect(within(dialog).getByRole('combobox', { name: 'Slide deck' }).textContent).toContain('Methods deck')
})

async function openArtifactMenu(user: ReturnType<typeof userEvent.setup>, title: string) {
  const row = within(await screen.findByRole('group', { name: title }))
  await user.click(row.getByRole('button', { name: `More options for ${title}` }))
  return within(await screen.findByRole('menu', { name: `More options for ${title}` }))
}

test('Artifact rows all use the control-xs More options trigger', async () => {
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [podcast(), slidesArtifact(), videoArtifact()]
  notebookNotes = [note({ title: 'Research note' })]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = within(await screen.findByRole('region', { name: 'Artifacts' }))
  for (const title of ['Methods podcast', 'Methods deck', 'Methods video', 'Research note']) {
    const trigger = within(await outputs.findByRole('group', { name: title })).getByRole('button', { name: `More options for ${title}` })
    expect(trigger.classList.contains('size-control-xs'), title).toBe(true)
  }
})

test('the podcast row menu is Rename, a separator and Delete (no export exists yet)', async () => {
  const user = userEvent.setup()
  notebookArtifacts = [podcast()]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const menu = await openArtifactMenu(user, 'Methods podcast')
  expect(menu.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Rename', 'Delete'])
  expect(menu.getAllByRole('separator')).toHaveLength(1)
})

test('the slides row menu has Rename, both exports, Make video and Delete, and each works', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [slidesArtifact()]
  const exportSlides = vi.fn(async () => null)
  Object.assign(window.citadex.artifacts, { exportSlides })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  let menu = await openArtifactMenu(user, 'Methods deck')
  expect(menu.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Rename', 'Export as PPTX', 'Export as PDF', 'Make video', 'Delete'])
  expect(menu.getAllByRole('separator')).toHaveLength(1)
  await user.click(menu.getByRole('menuitem', { name: 'Export as PPTX' }))
  await waitFor(() => expect(exportSlides).toHaveBeenCalledWith('slides-1', 'pptx'))
  menu = await openArtifactMenu(user, 'Methods deck')
  await user.click(menu.getByRole('menuitem', { name: 'Export as PDF' }))
  await waitFor(() => expect(exportSlides).toHaveBeenCalledWith('slides-1', 'pdf'))
  menu = await openArtifactMenu(user, 'Methods deck')
  await user.click(menu.getByRole('menuitem', { name: 'Rename' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Rename slide deck' }))
  const title = dialog.getByRole('textbox', { name: 'Slide deck title' })
  await user.clear(title)
  await user.type(title, 'Methods slides')
  await user.click(dialog.getByRole('button', { name: 'Save' }))
  expect(window.citadex.artifacts.rename).toHaveBeenCalledExactlyOnceWith('slides-1', 'Methods slides')
  expect(await screen.findByRole('group', { name: 'Methods slides' })).toBeDefined()
})

test('a failed export from a row shows a danger Toast', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [slidesArtifact()]
  Object.assign(window.citadex.artifacts, { exportSlides: vi.fn(async () => { throw new Error('Cannot save the file. Choose another location.') }) })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const menu = await openArtifactMenu(user, 'Methods deck')
  await user.click(menu.getByRole('menuitem', { name: 'Export as PDF' }))
  expect(await screen.findByText(/Cannot save the file/)).toBeDefined()
})

test('the slides row Delete moves the deck to Trash and closes it when open', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [slidesArtifact()]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Open Methods deck' }))
  await screen.findByRole('region', { name: 'Slides' })
  const menu = await openArtifactMenu(user, 'Methods deck')
  await user.click(menu.getByRole('menuitem', { name: 'Delete' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Move slide deck to Trash' }))
  expect(dialog.getByText('This slide deck will stay in Trash for 30 days.')).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Move to Trash' }))
  expect(window.citadex.artifacts.trash).toHaveBeenCalledExactlyOnceWith('slides-1')
  expect(await screen.findByText('Slide deck moved to Trash')).toBeDefined()
  expect(screen.queryByRole('region', { name: 'Slides' })).toBeNull()
})

test('the video row menu reads its formats when opened: one format offers Make 9:16, both offer two exports', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [videoArtifact()]
  const startVideoFormat = vi.fn(async () => ({}))
  Object.assign(window.citadex.jobs, { startVideoFormat })
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  let menu = await openArtifactMenu(user, 'Methods video')
  await waitFor(() => expect(menu.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Rename', 'Export MP4', 'Make 9:16 version', 'Delete']))
  expect(menu.getAllByRole('separator')).toHaveLength(1)
  await user.click(menu.getByRole('menuitem', { name: 'Export MP4' }))
  await waitFor(() => expect(window.citadex.artifacts.exportVideo).toHaveBeenCalledWith('video-1', 'landscape'))
  menu = await openArtifactMenu(user, 'Methods video')
  await waitFor(() => expect(menu.queryByRole('menuitem', { name: 'Make 9:16 version' })).not.toBeNull())
  await user.click(menu.getByRole('menuitem', { name: 'Make 9:16 version' }))
  await waitFor(() => expect(startVideoFormat).toHaveBeenCalledWith(notebook.id, { artifactId: 'video-1', format: '9:16' }))
  expect((await screen.findAllByText(/Making the 9:16 version/)).length).toBeGreaterThan(0)

  const loaded = videoArtifact()
  vi.mocked(window.citadex.artifacts.getVideo).mockResolvedValue({ ...loaded, formats: { ...loaded.formats, portrait: 'D:/Artifacts/video-1/video-portrait.mp4' } })
  menu = await openArtifactMenu(user, 'Methods video')
  await waitFor(() => expect(menu.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Rename', 'Export MP4 (16:9)', 'Export MP4 (9:16)', 'Delete']))
  await user.click(menu.getByRole('menuitem', { name: 'Export MP4 (9:16)' }))
  await waitFor(() => expect(window.citadex.artifacts.exportVideo).toHaveBeenCalledWith('video-1', 'portrait'))
})

test('the video row Rename and Delete work from the row', async () => {
  const user = userEvent.setup()
  notebookSources = [source({ id: 'source-1', title: 'Methods' })]
  notebookArtifacts = [videoArtifact()]
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  let menu = await openArtifactMenu(user, 'Methods video')
  await user.click(menu.getByRole('menuitem', { name: 'Rename' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Rename video' }))
  expect(dialog.getByRole('textbox', { name: 'Video title' })).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Cancel' }))
  menu = await openArtifactMenu(user, 'Methods video')
  await user.click(menu.getByRole('menuitem', { name: 'Delete' }))
  await user.click(within(await screen.findByRole('dialog', { name: 'Move video to Trash' })).getByRole('button', { name: 'Move to Trash' }))
  expect(window.citadex.artifacts.trash).toHaveBeenCalledExactlyOnceWith('video-1')
})

test('Jobs that cannot be loaded show a danger Alert, not muted text', async () => {
  vi.mocked(window.citadex.jobs.list).mockRejectedValue(new Error('offline'))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  const outputs = within(await screen.findByRole('region', { name: 'Artifacts' }))
  const alert = await outputs.findByRole('alert')
  expect(alert.className).toContain('border-danger')
  expect(alert.textContent).toContain('Could not load jobs')
  expect(alert.textContent).toContain('Reopen this Notebook to try again.')
})
