// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { Home } from './Home'
import type { LibrarySource, SourceStateChange } from '../../shared/citadex'

const source: LibrarySource = {
  id: 'source-1', sha256: 'hash', originalFilename: 'research.docx', storedPath: 'library/research.docx',
  type: 'docx', missingOnDisk: false, userTitle: null, parserTitle: null, propertyTitle: null,
  title: 'Research methods', state: 'ready', error: null, created: '2026-03-18T12:00:00.000Z', notebookCount: 2, tags: [],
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

test('Library lists Sources with usage and added dates, without selection tickboxes', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const grid = await screen.findByRole('grid', { name: 'Library Sources' })
  expect(within(grid).getByRole('button', { name: 'Research methods' })).toBeDefined()
  expect(within(grid).getByText('Used in 2 Notebooks · Added Mar 18, 2026')).toBeDefined()
  expect(within(grid).queryByRole('checkbox')).toBeNull()
  expect(window.citadex.library.listLibrary).toHaveBeenCalledWith({ sort: 'added', query: '', inNoNotebook: false })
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

  await user.click(screen.getByRole('button', { name: `Options for ${source.title}` }))
  expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Open', 'Rename'])
  await user.click(screen.getByRole('menuitem', { name: 'Open' }))
  expect(await screen.findByText('A passage from the Source.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to Library' }))
  expect(screen.getByRole('grid', { name: 'Library Sources' })).toBeDefined()
})

test('Rename focuses the Source title, validates it, saves it and refreshes the list', async () => {
  const user = userEvent.setup()
  showHome()
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const options = await screen.findByRole('button', { name: `Options for ${source.title}` })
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
