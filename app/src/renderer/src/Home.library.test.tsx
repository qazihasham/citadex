// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { Home } from './Home'
import type { BibliographicDetails, DuplicatePair, LibrarySource, SourceStateChange } from '../../shared/citadex'

const source: LibrarySource = {
  id: 'source-1', sha256: 'hash', originalFilename: 'research.docx', storedPath: 'library/research.docx',
  type: 'docx', missingOnDisk: false, userTitle: null, parserTitle: null, propertyTitle: null, possibleDuplicate: false, yourNote: false,
  title: 'Research methods', state: 'ready', error: null, created: '2026-03-18T12:00:00.000Z', notebookCount: 2, tags: [], authorsShort: '', year: '',
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('citadex', {
    workspace: {
      list: vi.fn(async () => []),
      recentNotebooks: vi.fn(async () => []),
      listProjects: vi.fn(async () => []),
    },
    settings: { get: vi.fn(async () => 'grid'), set: vi.fn(async () => {}) },
    tags: {
      list: vi.fn(async () => [{ id: 'hci', name: 'HCI', usageCount: 1 }]),
      sourceTags: vi.fn(async () => []),
      create: vi.fn(async (_kind: string, name: string) => ({ id: 'new-tag', name })),
      setSourceTags: vi.fn(async () => {}),
    },
    library: {
      listLibrary: vi.fn(async () => [source]), onStateChange: vi.fn(() => () => {}),
      viewerSource: vi.fn(async () => ({ kind: 'text', title: source.title, fileName: source.originalFilename, blocks: [{ location: 'Page 1', text: 'A passage from the Source.' }] })),
      rename: vi.fn(async (_id: string, title: string) => ({ ...source, userTitle: title, title })),
    },
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function showHome() {
  return render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)
}

test('Library identifies Your note beside the Source title with a Tooltip', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([
    { ...source, type: 'note', title: 'My synthesis', yourNote: true },
    { ...source, id: 'paper' },
  ])
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const grid = within(await screen.findByRole('grid', { name: 'Library Sources' }))
  const rows = grid.getAllByRole('row')
  const ownRow = within(rows.find(row => row.textContent?.includes('My synthesis'))!)
  const mark = ownRow.getByRole('img', { name: 'Your note' })
  await user.hover(mark)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Your note')
  expect(within(rows.find(row => row.textContent?.includes(source.title))!).queryByRole('img', { name: 'Your note' })).toBeNull()
})

const duplicatePair: DuplicatePair = {
  newer: { id: source.id, title: source.title, added: source.created, notebooks: ['Research'], details: {
    fields: { type: 'article', authors: [{ given: 'Ada', family: 'Ng' }], year: '2026', venue: 'Methods journal', volume: '', issue: '', pages: '1–12', doi: '10.1234/methods', url: '', citationKey: 'ng2026' }, origins: {}, aiPages: {},
  } },
  older: { id: 'older', title: 'Research methods preprint', added: '2025-03-18T12:00:00.000Z', notebooks: ['Research', 'Fieldwork'], details: {
    fields: { type: 'preprint', authors: [{ given: 'Ada', family: 'Ng' }], year: '2025', venue: '', volume: '', issue: '', pages: '', doi: '10.1234/methods', url: '', citationKey: 'ng2025' }, origins: {}, aiPages: {},
  } },
}

test('Library Possible duplicate Badge opens the comparison with the keyboard and Keep both clears it', async () => {
  const user = userEvent.setup()
  let possibleDuplicate = true
  vi.mocked(window.citadex.library.listLibrary).mockImplementation(async () => [{ ...source, possibleDuplicate }])
  Object.assign(window.citadex, { duplicates: {
    forSource: vi.fn(async () => duplicatePair),
    keepBoth: vi.fn(async () => { possibleDuplicate = false }), replace: vi.fn(),
  } })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const row = within(await screen.findByRole('row'))
  const badge = row.getByRole('button', { name: 'Compare possible duplicate' })
  expect(badge.textContent).toBe('Possible duplicate')
  expect(badge.closest('p')).not.toBeNull()
  badge.focus()
  await user.keyboard('{Enter}')
  const dialog = within(await screen.findByRole('dialog', { name: 'Possible duplicate' }))
  expect(window.citadex.duplicates.forSource).toHaveBeenCalledWith(source.id)
  expect(dialog.getByText(duplicatePair.older.title)).toBeDefined()
  expect(dialog.getByText(source.title)).toBeDefined()
  expect(dialog.getByText('Methods journal')).toBeDefined()
  await waitFor(() => expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' })))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(badge))
  await user.keyboard(' ')
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep both' }))
  expect(window.citadex.duplicates.keepBoth).toHaveBeenCalledExactlyOnceWith(source.id, 'older')
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Compare possible duplicate' })).toBeNull()
  })
  expect(screen.getByRole('button', { name: source.title })).toBeDefined()
  expect(window.citadex.library.viewerSource).not.toHaveBeenCalled()
})

test('Library Replace re-lists Sources and its Toast Undo restores the older Source from Trash', async () => {
  const user = userEvent.setup()
  const older = { ...source, id: 'older', title: duplicatePair.older.title, created: duplicatePair.older.added }
  let items = [{ ...source, possibleDuplicate: true }, older]
  vi.mocked(window.citadex.library.listLibrary).mockImplementation(async () => items)
  Object.assign(window.citadex, { duplicates: {
    forSource: vi.fn(async () => duplicatePair), keepBoth: vi.fn(),
    replace: vi.fn(async () => { items = [{ ...source, notebookCount: 3 }] }),
  } })
  Object.assign(window.citadex.workspace, { restoreTrashItem: vi.fn(async () => { items = [source, older]; return null }) })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(await screen.findByRole('button', { name: 'Compare possible duplicate' }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Replace' }))
  expect(window.citadex.duplicates.replace).toHaveBeenCalledExactlyOnceWith(source.id, older.id)
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: older.title })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Compare possible duplicate' })).toBeNull()
  })
  expect(screen.getByText(/Used in 3 Notebooks/)).toBeDefined()
  expect(await screen.findByText('Replaced. The older copy is in Trash.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(window.citadex.workspace.restoreTrashItem).toHaveBeenCalledExactlyOnceWith(older.id)
  expect(await screen.findByRole('button', { name: older.title })).toBeDefined()
})

test('Library comparison menu opens with the keyboard and Cancel restores focus to the menu trigger', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([{ ...source, possibleDuplicate: true }])
  Object.assign(window.citadex, { duplicates: { forSource: vi.fn(async () => duplicatePair) } })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const trigger = await screen.findByRole('button', { name: `More options for ${source.title}` })
  trigger.focus()
  await user.keyboard('{Enter}')
  const action = screen.getByRole('menuitem', { name: 'Compare possible duplicate' })
  action.focus()
  await user.keyboard('{Enter}')
  const cancel = within(await screen.findByRole('dialog', { name: 'Possible duplicate' })).getByRole('button', { name: 'Cancel' })
  await waitFor(() => expect(document.activeElement).toBe(cancel))
  await user.keyboard('{Enter}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
})

test('Library Copy to Notebook searches, disables existing membership and copies the keyboard selection with a Toast', async () => {
  const user = userEvent.setup()
  const notebooks = ['Existing', 'Methods', 'Fieldwork'].map(title => ({ id: title, title, projectId: null, sourceCount: 0, tags: [], created: source.created, lastOpened: null, lastActivity: source.created }))
  vi.mocked(window.citadex.workspace.list).mockResolvedValue(notebooks)
  Object.assign(window.citadex.library, {
    sourceUsage: vi.fn(async () => ({ notebooks: [{ id: 'Existing', title: 'Existing' }] })),
    copyToNotebooks: vi.fn(async () => ({ ok: true, sourceId: source.id, added: ['Methods', 'Fieldwork'] })),
  })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const trigger = await screen.findByRole('button', { name: `More options for ${source.title}` })
  trigger.focus()
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('menuitem', { name: 'Move to Notebook' })).toBeNull()
  await user.click(screen.getByRole('menuitem', { name: 'Copy to Notebook' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Copy to Notebook' }))
  const search = dialog.getByRole('searchbox', { name: 'Find a Notebook' })
  await waitFor(() => expect(document.activeElement).toBe(search))
  const existing = dialog.getByRole('checkbox', { name: 'Existing' })
  expect(existing.getAttribute('aria-checked')).toBe('true')
  expect(existing.hasAttribute('disabled')).toBe(true)
  expect(dialog.getByText('Already in this Notebook').id).toBe(existing.getAttribute('aria-describedby'))
  expect(dialog.getByRole('button', { name: 'Copy' }).hasAttribute('disabled')).toBe(true)
  await user.type(search, 'no match')
  expect(dialog.queryByRole('checkbox')).toBeNull()
  await user.click(dialog.getAllByRole('button', { name: 'Clear search' })[1])
  await user.type(search, 'mEtHoDs')
  expect(dialog.queryByRole('checkbox', { name: 'Fieldwork' })).toBeNull()
  await user.tab()
  await user.tab()
  expect(document.activeElement).toBe(dialog.getByRole('checkbox', { name: 'Methods' }))
  await user.keyboard(' ')
  await user.clear(search)
  await user.click(dialog.getByRole('checkbox', { name: 'Fieldwork' }))
  await user.click(dialog.getByRole('button', { name: 'Copy' }))
  expect(window.citadex.library.copyToNotebooks).toHaveBeenCalledExactlyOnceWith(source.id, ['Methods', 'Fieldwork'])
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByText('Copied to 2 Notebooks')).toBeDefined()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
})

test('Delete from Library confirms usage, lists at most five Notebooks, and cancels with keyboard focus restored', async () => {
  const user = userEvent.setup()
  Object.assign(window.citadex.library, {
    sourceUsage: vi.fn(async () => ({ notebooks: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta'].map(title => ({ id: title, title })) })),
    deleteFromLibrary: vi.fn(async () => {}),
  })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const trigger = await screen.findByRole('button', { name: `More options for ${source.title}` })
  trigger.focus()
  await user.keyboard('{Enter}')
  const action = screen.getByRole('menuitem', { name: 'Delete from Library' })
  expect(action.classList.contains('text-danger')).toBe(true)
  await user.click(action)
  const dialog = within(await screen.findByRole('dialog', { name: 'Delete “Research methods” from your Library?' }))
  expect(window.citadex.library.sourceUsage).toHaveBeenCalledWith(source.id)
  expect(dialog.getByText("It's used in 7 Notebooks and will be removed from them. You can restore it from Trash for 30 days.")).toBeDefined()
  for (const title of ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon']) expect(dialog.getByText(title)).toBeDefined()
  expect(dialog.queryByText('Zeta')).toBeNull()
  expect(dialog.queryByText('Eta')).toBeNull()
  expect(dialog.getByText('and 2 more')).toBeDefined()
  expect(dialog.getByRole('button', { name: 'Delete from Library' }).getAttribute('data-variant')).toBe('danger')
  expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' }))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(window.citadex.library.deleteFromLibrary).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Delete from Library' }))
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([])
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete from Library' }))
  expect(window.citadex.library.deleteFromLibrary).toHaveBeenCalledWith(source.id)
  expect(await screen.findByRole('heading', { name: 'Your Library is empty' })).toBeDefined()
})

test('Library Bibliographic details saves only changed fields and shows their saved origins on reopening', async () => {
  const user = userEvent.setup()
  let details: BibliographicDetails = {
    fields: { type: 'article', authors: [{ given: 'Ada', family: 'Ng' }], year: '2024', venue: 'Nature', volume: '', issue: '', pages: '', doi: '10.1234/methods', url: '', citationKey: 'ng2024' },
    origins: { authors: 'pdf', year: 'bibtex', venue: 'ai', doi: 'user' }, aiPages: { venue: 2 },
  }
  Object.assign(window.citadex.library, {
    details: vi.fn(async () => details),
    setDetails: vi.fn(async (_id: string, partial: Partial<BibliographicDetails['fields']>) => {
      details = { ...details, fields: { ...details.fields, ...partial }, origins: { ...details.origins, authors: 'user', year: 'user' } }
      return details
    }),
  })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const trigger = await screen.findByRole('button', { name: `More options for ${source.title}` })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Bibliographic details' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  expect(window.citadex.library.details).toHaveBeenCalledWith(source.id)
  expect(dialog.getByText('From the PDF')).toBeDefined()
  expect(dialog.getByText('From BibTeX')).toBeDefined()
  expect(dialog.getByText('Found by AI on page 2')).toBeDefined()
  expect(dialog.getByText('Edited by you')).toBeDefined()
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  await user.clear(dialog.getByRole('textbox', { name: 'Year' }))
  await user.type(dialog.getByRole('textbox', { name: 'Year' }), '2025')
  await user.clear(dialog.getByRole('textbox', { name: 'Family' }))
  await user.type(dialog.getByRole('textbox', { name: 'Family' }), 'Patel')
  await user.type(dialog.getByRole('textbox', { name: 'Venue' }), 'x')
  await user.keyboard('{Backspace}')
  expect(window.citadex.library.setDetails).not.toHaveBeenCalled()
  await user.click(dialog.getByRole('button', { name: 'Save details' }))
  await waitFor(() => expect(window.citadex.library.setDetails).toHaveBeenCalledExactlyOnceWith(source.id, { authors: [{ given: 'Ada', family: 'Patel' }], year: '2025' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Bibliographic details' }))
  const reopened = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  expect(reopened.getAllByText('Edited by you')).toHaveLength(3)
  expect(reopened.queryByText('From the PDF')).toBeNull()
  expect(reopened.queryByText('From BibTeX')).toBeNull()
  expect(reopened.getByText('Found by AI on page 2')).toBeDefined()
})

test('Library Tags menu applies, removes and creates Source tags and returns focus to the row menu', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const trigger = await screen.findByRole('button', { name: `More options for ${source.title}` })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  const input = await screen.findByRole('combobox', { name: 'Find or create a tag' })
  expect(document.activeElement).toBe(input)
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.setSourceTags).toHaveBeenLastCalledWith(source.id, ['hci']))
  expect(screen.getByRole('option', { name: 'HCI', selected: true })).toBeDefined()
  await user.keyboard(' ')
  await waitFor(() => expect(window.citadex.tags.setSourceTags).toHaveBeenLastCalledWith(source.id, []))
  await user.type(input, 'CG')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.create).toHaveBeenCalledWith('source', 'CG'))
  await waitFor(() => expect(window.citadex.tags.setSourceTags).toHaveBeenLastCalledWith(source.id, ['new-tag']))
  expect(screen.getByRole('option', { name: 'CG', selected: true })).toBeDefined()
  await user.type(input, 'HCI')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(screen.queryByRole('listbox')).toBeNull()
  await user.click(trigger)
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  const reopened = await screen.findByRole<HTMLInputElement>('combobox', { name: 'Find or create a tag' })
  expect(reopened.value).toBe('')
  expect(document.activeElement).toBe(reopened)
})

test('Library shows Source tags and filters by one tag at a time, with All clearing the filter', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.tags.list).mockResolvedValue([
    { id: 'hci', name: 'HCI', usageCount: 1 }, { id: 'ai', name: 'AI', usageCount: 1 },
  ])
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([{ ...source, tags: ['HCI', 'AI'] }])
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const row = within(await screen.findByRole('row'))
  expect(row.getByText('HCI')).toBeDefined()
  expect(row.getByText('AI')).toBeDefined()
  const hci = await screen.findByRole('button', { name: 'HCI' })
  hci.focus()
  await user.keyboard(' ')
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query: '', inNoNotebook: false, tagId: 'hci' }))
  await user.click(screen.getByRole('button', { name: 'AI' }))
  expect(hci.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByRole('button', { name: 'AI' }).getAttribute('aria-pressed')).toBe('true')
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query: '', inNoNotebook: false, tagId: 'ai' }))
  await user.click(screen.getByRole('button', { name: 'In no Notebook' }))
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query: '', inNoNotebook: true, tagId: 'ai' }))
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([])
  await user.click(hci)
  expect(await screen.findByRole('heading', { name: 'No Sources match.' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query: '', inNoNotebook: false }))
  await user.click(hci)
  await user.click(screen.getByRole('button', { name: 'All' }))
  expect(hci.getAttribute('aria-pressed')).toBe('false')
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query: '', inNoNotebook: false }))
})

test('a failed tag creation while another change is saving restores saved tags and allows retry', async () => {
  const user = userEvent.setup()
  let finishSave = () => {}
  vi.mocked(window.citadex.tags.setSourceTags).mockImplementationOnce(() => new Promise<void>(resolve => { finishSave = resolve }))
  vi.mocked(window.citadex.tags.create).mockRejectedValueOnce(new Error('Could not create tag'))
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(await screen.findByRole('button', { name: `More options for ${source.title}` }))
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  const input = await screen.findByRole('combobox', { name: 'Find or create a tag' })
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.setSourceTags).toHaveBeenCalledWith(source.id, ['hci']))
  await user.type(input, 'CG')
  await user.keyboard('{Enter}')
  // The first bridge write can remain pending across event-loop turns.
  await act(async () => { await new Promise(resolve => window.setTimeout(resolve, 0)) })
  vi.mocked(window.citadex.tags.sourceTags).mockResolvedValue([{ id: 'hci', name: 'HCI' }])
  await act(async () => { finishSave() })
  expect(await screen.findByText('Could not save Source tags. Try again.')).toBeDefined()
  await waitFor(() => expect(screen.queryByRole('option', { name: 'CG', selected: true })).toBeNull())
  expect(screen.getByRole('option', { name: 'HCI', selected: true })).toBeDefined()
  await user.type(input, 'CG')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.setSourceTags).toHaveBeenLastCalledWith(source.id, ['hci', 'new-tag']))
  expect(screen.getByRole('option', { name: 'CG', selected: true })).toBeDefined()
})

test('Home tabs switch contents by keyboard and remember the chosen tab', async () => {
  const user = userEvent.setup()
  const first = showHome()
  await screen.findByText('No notebooks yet')
  const tabs = screen.getByRole('navigation', { name: 'Home views' })
  expect(within(tabs).getByRole('button', { name: 'Notebooks' }).getAttribute('aria-pressed')).toBe('true')
  within(tabs).getByRole('button', { name: 'Library' }).focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { name: 'Library' })).toBeDefined()
  expect(screen.queryByRole('heading', { name: 'Projects' })).toBeNull()
  expect(localStorage.getItem('home.tab')).toBe('library')

  first.unmount()
  showHome()
  expect(screen.getByRole('button', { name: 'Library' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('heading', { name: 'Library' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Notebooks' }))
  expect(await screen.findByRole('heading', { name: 'Projects' })).toBeDefined()
  expect(localStorage.getItem('home.tab')).toBe('notebooks')
})

test('Library lists Sources with usage and added dates, with selection tickboxes', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const grid = await screen.findByRole('grid', { name: 'Library Sources' })
  expect(within(grid).getByRole('button', { name: 'Research methods' })).toBeDefined()
  expect(within(grid).getByText('Used in 2 Notebooks · Added Mar 18, 2026')).toBeDefined()
  expect(within(grid).getAllByRole('checkbox')).toHaveLength(1)
  expect(within(grid).getByRole('checkbox', { name: 'Select Research methods' })).toBeDefined()
  expect(window.citadex.library.listLibrary).toHaveBeenCalledWith({ sort: 'added', query: '', inNoNotebook: false })
})

test('Library exports selected Sources and the whole Library, and stays quiet when export is cancelled', async () => {
  const user = userEvent.setup()
  const exportBibtex = vi.fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ path: 'C:\\Exports\\selected.bib', count: 1 })
    .mockResolvedValueOnce({ path: 'C:\\Exports\\citadex.bib', count: 1 })
  Object.assign(window.citadex.library, { exportBibtex })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(await screen.findByRole('checkbox', { name: `Select ${source.title}` }))
  await user.click(screen.getByRole('button', { name: 'More options for selection' }))
  await user.click(screen.getByRole('menuitem', { name: 'Export BibTeX' }))
  expect(screen.queryByRole('status')).toBeNull()
  expect(exportBibtex).toHaveBeenLastCalledWith({ sourceIds: [source.id] })
  await user.click(screen.getByRole('button', { name: 'More options for selection' }))
  await user.click(screen.getByRole('menuitem', { name: 'Export BibTeX' }))
  expect(exportBibtex).toHaveBeenLastCalledWith({ sourceIds: [source.id] })
  expect(await screen.findByText('Exported 1 Source to selected.bib')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Clear' }))
  await user.click(screen.getByRole('button', { name: 'More options for Library' }))
  await user.click(screen.getByRole('menuitem', { name: 'Export whole Library as BibTeX' }))
  expect(exportBibtex).toHaveBeenLastCalledWith({ all: true })
  expect(await screen.findByText('Exported 1 Source to citadex.bib')).toBeDefined()
})

test('Import BibTeX calls the bridge and stays quiet when the file picker is cancelled', async () => {
  const user = userEvent.setup()
  const importBibtex = vi.fn(async () => null)
  Object.assign(window.citadex.library, { importBibtex })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const options = screen.getByRole('button', { name: 'More options for Library' })
  options.focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Export whole Library as BibTeX' }))
  await user.keyboard('{ArrowDown}{Enter}')
  expect(importBibtex).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog', { name: 'BibTeX import' })).toBeNull()
  expect(screen.getByText('Importing BibTeX…')).toBeDefined()
})

test('BibTeX import shows a toast and disables its menu item while the bridge is working', async () => {
  const user = userEvent.setup()
  let finishImport: (report: null) => void = () => {}
  const importBibtex = vi.fn(() => new Promise<null>(resolve => { finishImport = resolve }))
  Object.assign(window.citadex.library, { importBibtex })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(screen.getByRole('button', { name: 'More options for Library' }))
  await user.click(screen.getByRole('menuitem', { name: 'Import BibTeX' }))
  expect(await screen.findByText('Importing BibTeX…')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'More options for Library' }))
  expect(screen.getByRole('menuitem', { name: 'Import BibTeX' }).getAttribute('aria-disabled')).toBe('true')
  await act(async () => { finishImport(null) })
})

test('BibTeX import shows its report and refreshes the Library after Done', async () => {
  const user = userEvent.setup()
  Object.assign(window.citadex.library, { importBibtex: vi.fn(async () => ({
    matched: 12,
    imported: 5,
    skipped: [{ key: 'unmatched-key', title: 'Unmatched paper', reason: 'No matching Source in the Library' }],
  })) })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(screen.getByRole('button', { name: 'More options for Library' }))
  await user.click(screen.getByRole('menuitem', { name: 'Import BibTeX' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'BibTeX import' }))
  expect(dialog.getByText('12 matched · 5 imported · 1 skipped')).toBeDefined()
  expect(dialog.getByText('Unmatched paper')).toBeDefined()
  expect(dialog.getByText('No matching Source in the Library')).toBeDefined()
  const listCallsBeforeDone = vi.mocked(window.citadex.library.listLibrary).mock.calls.length
  await user.click(dialog.getByRole('button', { name: 'Done' }))
  expect(screen.queryByRole('dialog', { name: 'BibTeX import' })).toBeNull()
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenCalledTimes(listCallsBeforeDone + 1))
})

test('Citation key clash is shown inline and leaves Bibliographic details open', async () => {
  const user = userEvent.setup()
  const details: BibliographicDetails = { fields: { type: 'article', authors: [], year: '', venue: '', volume: '', issue: '', pages: '', doi: '', url: '', citationKey: 'used-key' }, origins: {}, aiPages: {} }
  Object.assign(window.citadex.library, {
    details: vi.fn(async () => details),
    setDetails: vi.fn(async () => { throw new Error('Citation key “used-key” is already used by another Source.') }),
  })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(await screen.findByRole('button', { name: `More options for ${source.title}` }))
  await user.click(screen.getByRole('menuitem', { name: 'Bibliographic details' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Bibliographic details' }))
  await user.click(dialog.getByRole('button', { name: 'Save details' }))
  expect(await dialog.findByText('Citation key “used-key” is already used by another Source.')).toBeDefined()
  expect(screen.getByRole('dialog', { name: 'Bibliographic details' })).toBeDefined()
})

test('Library rows show the shortened authors and year provided by listLibrary', async () => {
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([{ ...source, authorsShort: 'Ng, Patel et al.', year: '2024' }])
  showHome()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Library' }))
  const row = within(await screen.findByRole('row'))
  expect(row.getByText('Ng, Patel et al. · 2024 · Used in 2 Notebooks · Added Mar 18, 2026')).toBeDefined()
})

test.each(['Patel', '10.1234/methods'])('Library search passes the author or DOI query %s to listLibrary', async query => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await screen.findByRole('row')
  await user.type(screen.getByRole('searchbox', { name: 'Search your Library' }), query)
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query, inNoNotebook: false }))
})

test('sort and the In no Notebook toggle request the chosen Library options', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const sort = screen.getByRole('combobox', { name: 'Sort Library' })
  expect(sort.textContent).toContain('Date added')
  await user.click(sort)
  await user.click(screen.getByRole('option', { name: 'Title' }))
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'title', query: '', inNoNotebook: false }))
  const chip = screen.getByRole('button', { name: 'In no Notebook' })
  chip.focus()
  await user.keyboard(' ')
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'title', query: '', inNoNotebook: true }))
  expect(chip.getAttribute('aria-pressed')).toBe('true')
  await user.click(chip)
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'title', query: '', inNoNotebook: false }))
})

test('Library title search waits 150 ms after the last keystroke', async () => {
  showHome()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Library' }))
  await screen.findByRole('button', { name: source.title })
  vi.useFakeTimers()
  // Testing Library detects fake timers through this compatibility name.
  vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const list = vi.mocked(window.citadex.library.listLibrary)
  list.mockClear()
  await user.type(screen.getByRole('searchbox', { name: 'Search your Library' }), 'research')
  await act(async () => { await vi.advanceTimersByTimeAsync(149) })
  expect(list).not.toHaveBeenCalled()
  await user.type(screen.getByRole('searchbox'), ' methods')
  await act(async () => { await vi.advanceTimersByTimeAsync(149) })
  expect(list).not.toHaveBeenCalled()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(list).toHaveBeenCalledExactlyOnceWith({ sort: 'added', query: 'research methods', inNoNotebook: false })
})

test('Source state changes refresh the Library and the subscription ends on leaving it', async () => {
  const user = userEvent.setup()
  let stateChange: (change: SourceStateChange) => void = () => {}
  const unsubscribe = vi.fn()
  vi.mocked(window.citadex.library.onStateChange).mockImplementation(listener => {
    stateChange = listener
    return unsubscribe
  })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await screen.findByText('Used in 2 Notebooks · Added Mar 18, 2026')
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([{ ...source, notebookCount: 0 }])
  await act(async () => { stateChange({ ...source, notebookIds: [] }) })
  expect(await screen.findByText('In no Notebook · Added Mar 18, 2026')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Notebooks' }))
  expect(unsubscribe).toHaveBeenCalledOnce()
})

test('an empty Library explains where Sources will appear and has no action', async () => {
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([])
  showHome()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Library' }))
  const empty = (await screen.findByRole('heading', { name: 'Your Library is empty' })).parentElement!
  expect(within(empty).getByText('Sources you add to a Notebook appear here.')).toBeDefined()
  expect(within(empty).queryByRole('button')).toBeNull()
  expect(screen.queryByRole('grid')).toBeNull()
})

test('no matching Sources offers Clear search and restores the unfiltered Library', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await screen.findByRole('button', { name: source.title })
  await user.click(screen.getByRole('button', { name: 'In no Notebook' }))
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValueOnce([])
  await user.type(screen.getByRole('searchbox'), 'unmatched')
  const empty = (await screen.findByRole('heading', { name: 'No Sources match.' })).parentElement!
  expect(screen.queryByRole('heading', { name: 'Your Library is empty' })).toBeNull()
  await user.click(within(empty).getByRole('button', { name: 'Clear search' }))
  expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('')
  expect(screen.getByRole('button', { name: 'In no Notebook' }).getAttribute('aria-pressed')).toBe('false')
  expect(await screen.findByRole('button', { name: source.title })).toBeDefined()
  await waitFor(() => expect(window.citadex.library.listLibrary).toHaveBeenLastCalledWith({ sort: 'added', query: '', inNoNotebook: false }))
})

test('Open shows the Source viewer and Back returns to the Library with keyboard focus', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const rowTitle = await screen.findByRole('button', { name: source.title })
  rowTitle.focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('A passage from the Source.')).toBeDefined()
  expect(window.citadex.library.viewerSource).toHaveBeenCalledWith(source.id)
  expect(screen.queryByRole('navigation', { name: 'Home views' })).toBeNull()
  const back = screen.getByRole('button', { name: 'Back to Library' })
  expect(document.activeElement).toBe(back)
  await user.keyboard('{Enter}')
  expect(screen.queryByText('A passage from the Source.')).toBeNull()
  expect(screen.getByRole('button', { name: 'Library' }).getAttribute('aria-pressed')).toBe('true')
  expect(document.activeElement).toBe(screen.getByRole('grid', { name: 'Library Sources' }))

  await user.click(screen.getByRole('button', { name: `More options for ${source.title}` }))
  expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Open', 'Rename', 'Bibliographic details', 'Tags', 'Copy to Notebook', 'Delete from Library'])
  await user.click(screen.getByRole('menuitem', { name: 'Open' }))
  expect(await screen.findByText('A passage from the Source.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to Library' }))
  expect(screen.getByRole('grid', { name: 'Library Sources' })).toBeDefined()
})

test('Rename focuses the Source title, validates it, saves it and refreshes the list', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const options = await screen.findByRole('button', { name: `More options for ${source.title}` })
  await user.click(options)
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  const dialog = screen.getByRole('dialog', { name: 'Rename Source' })
  const title = within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Source title' })
  expect(title.value).toBe(source.title)
  expect(document.activeElement).toBe(title)
  await user.clear(title)
  await user.click(within(dialog).getByRole('button', { name: 'Save source title' }))
  expect(window.citadex.library.rename).not.toHaveBeenCalled()
  expect(within(dialog).getByText('Enter a Source title')).toBeDefined()
  await user.type(title, 'Updated research')
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([{ ...source, title: 'Updated research', userTitle: 'Updated research' }])
  await user.click(within(dialog).getByRole('button', { name: 'Save source title' }))
  await waitFor(() => expect(window.citadex.library.rename).toHaveBeenCalledExactlyOnceWith(source.id, 'Updated research'))
  expect(await screen.findByRole('button', { name: 'Updated research' })).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('Library marks queued and running enrichment and lets you enrich a PDF now or again', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([
    { ...source, id: 'queued', title: 'Queued PDF', type: 'pdf', enrichment: { state: 'queued', step: null, done: null, total: null } },
    { ...source, id: 'running', title: 'Running PDF', type: 'pdf', enrichment: { state: 'running', step: 'figures', done: 3, total: 12 } },
    { ...source, id: 'plain', title: 'Plain PDF', type: 'pdf', enrichment: null },
    { ...source, id: 'failed', title: 'Failed PDF', type: 'pdf', enrichment: { state: 'failed', step: null, done: null, total: null } },
    { ...source, id: 'note', title: 'My note', type: 'note', enrichment: null },
  ])
  Object.assign(window.citadex.library, { enrichNow: vi.fn(async () => {}) })
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const grid = within(await screen.findByRole('grid', { name: 'Library Sources' }))
  expect(within(grid.getByRole('row', { name: /Queued PDF/ })).getByText('Enriching')).toBeDefined()
  expect(within(grid.getByRole('row', { name: /Running PDF/ })).getByText('Enriching')).toBeDefined()
  const plainMenu = within(grid.getByRole('row', { name: /Plain PDF/ })).getByRole('button', { name: 'More options for Plain PDF' })
  await user.click(plainMenu)
  await user.click(await screen.findByRole('menuitem', { name: 'Enrich now' }))
  expect(window.citadex.library.enrichNow).toHaveBeenCalledExactlyOnceWith('plain')
  expect(await screen.findByText('Enriching Plain PDF in the background')).toBeDefined()
  const failedMenu = within(grid.getByRole('row', { name: /Failed PDF/ })).getByRole('button', { name: 'More options for Failed PDF' })
  await user.click(failedMenu)
  await user.click(await screen.findByRole('menuitem', { name: 'Enrich again' }))
  expect(window.citadex.library.enrichNow).toHaveBeenNthCalledWith(2, 'failed')
  for (const title of ['Queued PDF', 'Running PDF', 'My note']) {
    await user.click(within(grid.getByRole('row', { name: new RegExp(title) })).getByRole('button', { name: `More options for ${title}` }))
    expect(screen.queryByRole('menuitem', { name: /Enrich (now|again)/ })).toBeNull()
  }
})



