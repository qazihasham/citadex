// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { Home } from './Home'
import type { LibraryListOptions, LibrarySource } from '../../shared/citadex'

const sources: LibrarySource[] = ['Alpha', 'Beta', 'Gamma', 'Delta'].map((title, index) => ({
  id: title, title, sha256: title, originalFilename: `${title}.pdf`, storedPath: `${title}.pdf`,
  type: 'pdf', missingOnDisk: false, userTitle: null, parserTitle: null, propertyTitle: null,
  state: 'ready', error: null, created: '2026-03-18T12:00:00.000Z', notebookCount: index,
  tags: index < 2 ? ['HCI', 'Shared'] : ['Shared'], authorsShort: '', year: '', possibleDuplicate: false, yourNote: false,
}))
const tags = ['HCI', 'Shared', 'AI'].map(name => ({ id: name, name, usageCount: 2 }))

beforeEach(() => {
  localStorage.setItem('home.tab', 'library')
  vi.stubGlobal('citadex', {
    workspace: { list: vi.fn(async () => []), recentNotebooks: vi.fn(async () => []), listProjects: vi.fn(async () => []) },
    settings: { get: vi.fn(async () => 'grid') },
    tags: { list: vi.fn(async () => tags) },
    library: {
      listLibrary: vi.fn(async (options: LibraryListOptions = {}) => {
        const filtered = sources.filter(item => (!options.tagId || item.tags.includes(options.tagId)) &&
          (!options.inNoNotebook || item.notebookCount === 0) &&
          (!options.query || item.title.toLowerCase().includes(options.query.toLowerCase())))
        return options.sort === 'title' ? [...filtered].sort((a, b) => a.title.localeCompare(b.title)) : filtered
      }),
      onStateChange: vi.fn(() => () => {}), viewerSource: vi.fn(),
    },
  })
})

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

async function showLibrary() {
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)
  await screen.findByRole('button', { name: 'Alpha' })
}
const tick = (name: string) => screen.getByRole('checkbox', { name: `Select ${name}` })
const selection = () => screen.getByRole('toolbar', { name: 'Selection' })

test('ticks, Shift-selects the current filtered order, selects all, and clears with Clear or Escape', async () => {
  const user = userEvent.setup()
  await showLibrary()
  await user.click(screen.getByRole('button', { name: 'HCI' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Gamma' })).toBeNull())
  await user.click(tick('Alpha'))
  expect(within(selection()).getByText('1 selected')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'HCI' })).toBeNull()
  await user.click(within(selection()).getByRole('button', { name: 'Select all 2' }))
  expect(tick('Alpha').getAttribute('aria-checked')).toBe('true')
  expect(tick('Beta').getAttribute('aria-checked')).toBe('true')
  await user.click(within(selection()).getByRole('button', { name: 'Clear' }))
  expect(document.activeElement).toBe(screen.getByRole('grid', { name: 'Library Sources' }))
  await user.click(screen.getByRole('button', { name: 'All' }))
  await user.click(screen.getByRole('combobox', { name: 'Sort Library' }))
  await user.click(screen.getByRole('option', { name: 'Title' }))
  await waitFor(() => expect(screen.getAllByRole('checkbox').map(item => item.getAttribute('aria-label'))).toEqual(['Select Alpha', 'Select Beta', 'Select Delta', 'Select Gamma']))
  await user.click(tick('Beta'))
  await user.keyboard('{Shift>}')
  await user.click(tick('Gamma'))
  await user.keyboard('{/Shift}')
  expect(within(selection()).getByText('3 selected')).toBeDefined()
  expect(tick('Delta').getAttribute('aria-checked')).toBe('true')
  expect(tick('Alpha').getAttribute('aria-checked')).toBe('false')
  expect(window.citadex.library.viewerSource).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('grid', { name: 'Library Sources' }))
  tick('Alpha').focus()
  await user.keyboard(' ')
  within(selection()).getByRole('button', { name: 'Clear' }).focus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
})

test('search and sort clear selection, and Select all covers only Sources shown by search or In no Notebook', async () => {
  const user = userEvent.setup()
  await showLibrary()
  await user.click(tick('Beta'))
  await user.type(screen.getByRole('searchbox', { name: 'Search your Library' }), 'Al')
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
  await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1))
  await user.click(tick('Alpha'))
  expect(within(selection()).queryByRole('button', { name: /Select all/ })).toBeNull()
  await user.clear(screen.getByRole('searchbox', { name: 'Search your Library' }))
  await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(4))
  await user.click(tick('Alpha'))
  await user.click(screen.getByRole('combobox', { name: 'Sort Library' }))
  await user.click(screen.getByRole('option', { name: 'Title' }))
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'In no Notebook' }))
  await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1))
  await user.click(tick('Alpha'))
  expect(within(selection()).queryByRole('button', { name: /Select all/ })).toBeNull()
})

test('bulk Copy uses the existing multi-Notebook picker, re-lists and confirms the counts in a Toast', async () => {
  const user = userEvent.setup()
  const notebooks = ['Methods', 'Fieldwork'].map(title => ({ id: title, title, projectId: null, sourceCount: 0, tags: [], created: sources[0].created, lastOpened: null, lastActivity: sources[0].created }))
  vi.mocked(window.citadex.workspace.list).mockResolvedValue(notebooks)
  Object.assign(window.citadex.library, { copyManyToNotebooks: vi.fn(async () => {}) })
  await showLibrary()
  await user.click(tick('Alpha'))
  await user.click(within(selection()).getByRole('button', { name: 'Select all 4' }))
  await user.click(within(selection()).getByRole('button', { name: 'Copy to Notebook…' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Copy to Notebook' }))
  expect(document.activeElement).toBe(dialog.getByRole('searchbox', { name: 'Find a Notebook' }))
  expect(dialog.getByRole('button', { name: 'Copy' }).hasAttribute('disabled')).toBe(true)
  await user.type(dialog.getByRole('searchbox'), 'Methods')
  expect(dialog.queryByRole('checkbox', { name: 'Fieldwork' })).toBeNull()
  dialog.getByRole('checkbox', { name: 'Methods' }).focus()
  await user.keyboard(' ')
  await user.clear(dialog.getByRole('searchbox'))
  await user.click(dialog.getByRole('checkbox', { name: 'Fieldwork' }))
  vi.mocked(window.citadex.library.listLibrary).mockClear()
  await user.click(dialog.getByRole('button', { name: 'Copy' }))
  await waitFor(() => expect(window.citadex.library.copyManyToNotebooks).toHaveBeenCalledExactlyOnceWith(['Alpha', 'Beta', 'Gamma', 'Delta'], ['Methods', 'Fieldwork']))
  expect(await screen.findByText('Copied 4 Sources to 2 Notebooks')).toBeDefined()
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.citadex.library.listLibrary).toHaveBeenCalled()
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('grid', { name: 'Library Sources' })))
})

test('bulk Tags shows all, mixed and unticked tags and adds a mixed tag to every ticked Source', async () => {
  const user = userEvent.setup()
  Object.assign(window.citadex.tags, { addTagToSources: vi.fn(async () => {}) })
  await showLibrary()
  await user.click(tick('Alpha'))
  await user.click(tick('Gamma'))
  await user.click(within(selection()).getByRole('button', { name: 'Tags' }))
  const input = await screen.findByRole('combobox', { name: 'Find or create a tag' })
  expect(document.activeElement).toBe(input)
  expect(screen.getByRole('option', { name: 'Shared' }).getAttribute('aria-checked')).toBe('true')
  expect(screen.getByRole('option', { name: 'AI' }).getAttribute('aria-checked')).toBe('false')
  const mixed = screen.getByRole('option', { name: 'HCI' })
  expect(mixed.getAttribute('aria-checked')).toBe('mixed')
  expect(mixed.textContent).toContain('−')
  await user.type(input, 'HCI')
  vi.mocked(window.citadex.library.listLibrary).mockClear()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.addTagToSources).toHaveBeenCalledExactlyOnceWith('HCI', ['Alpha', 'Gamma']))
  expect(await screen.findByText('Tagged 2 Sources')).toBeDefined()
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
  expect(screen.queryByRole('listbox', { name: 'Tags' })).toBeNull()
  expect(window.citadex.library.listLibrary).toHaveBeenCalled()
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('grid', { name: 'Library Sources' })))
})

test('bulk Tags removes a shared tag and can create and apply a new Source tag', async () => {
  const user = userEvent.setup()
  Object.assign(window.citadex.tags, {
    removeTagFromSources: vi.fn(async () => {}), addTagToSources: vi.fn(async () => {}),
    create: vi.fn(async (_kind: string, name: string) => ({ id: 'new-tag', name })),
  })
  await showLibrary()
  await user.click(tick('Alpha'))
  await user.click(tick('Beta'))
  await user.click(within(selection()).getByRole('button', { name: 'Tags' }))
  await user.click(await screen.findByRole('option', { name: 'Shared' }))
  expect(window.citadex.tags.removeTagFromSources).toHaveBeenCalledExactlyOnceWith('Shared', ['Alpha', 'Beta'])
  expect(await screen.findByText('Removed tag from 2 Sources')).toBeDefined()
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
  await user.click(tick('Beta'))
  await user.click(within(selection()).getByRole('button', { name: 'Tags' }))
  await user.type(await screen.findByRole('combobox', { name: 'Find or create a tag' }), 'CG')
  await user.keyboard('{Enter}')
  expect(window.citadex.tags.create).toHaveBeenCalledExactlyOnceWith('source', 'CG')
  await waitFor(() => expect(window.citadex.tags.addTagToSources).toHaveBeenCalledExactlyOnceWith('new-tag', ['Beta']))
  expect(await screen.findByText('Tagged 1 Source')).toBeDefined()
})

test('bulk Delete combines usage in one dialog, truncates the Notebook list and confirms deletion with a Toast', async () => {
  const user = userEvent.setup()
  Object.assign(window.citadex.library, {
    usageOfMany: vi.fn(async () => ({ sourceCount: 4, notebooks: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map(title => ({ id: title, title })) })),
    deleteManyFromLibrary: vi.fn(async () => {}),
  })
  await showLibrary()
  await user.click(tick('Alpha'))
  await user.click(within(selection()).getByRole('button', { name: 'Select all 4' }))
  const trigger = within(selection()).getByRole('button', { name: 'Delete from Library' })
  expect(trigger.getAttribute('data-variant')).toBe('danger')
  await user.click(trigger)
  const dialog = within(await screen.findByRole('dialog', { name: 'Delete 4 Sources from your Library?' }))
  expect(window.citadex.library.usageOfMany).toHaveBeenCalledWith(['Alpha', 'Beta', 'Gamma', 'Delta'])
  expect(dialog.getByText("They're used in 6 Notebooks and will be removed from them. You can restore them from Trash for 30 days.")).toBeDefined()
  for (const title of ['One', 'Two', 'Three', 'Four', 'Five']) expect(dialog.getByText(title)).toBeDefined()
  expect(dialog.queryByText('Six')).toBeNull()
  expect(dialog.getByText('and 1 more')).toBeDefined()
  expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' }))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(window.citadex.library.deleteManyFromLibrary).not.toHaveBeenCalled()
  expect(within(selection()).getByText('4 selected')).toBeDefined()
  await user.click(trigger)
  vi.mocked(window.citadex.library.listLibrary).mockResolvedValue([])
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete from Library' }))
  expect(window.citadex.library.deleteManyFromLibrary).toHaveBeenCalledExactlyOnceWith(['Alpha', 'Beta', 'Gamma', 'Delta'])
  expect(await screen.findByText('Deleted 4 Sources from your Library')).toBeDefined()
  expect(await screen.findByRole('heading', { name: 'Your Library is empty' })).toBeDefined()
  expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull()
})
