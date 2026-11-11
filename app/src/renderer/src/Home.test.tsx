// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import type { Notebook } from '../../shared/citadex'
import { Home } from './Home'
import userEvent from '@testing-library/user-event'

afterEach(cleanup)

const notebook = (id: string, title: string): Notebook => ({
  id,
  title,
  projectId: null,
  created: '2026-03-18T12:00:00.000Z',
  lastOpened: null,
  lastActivity: '2026-03-18T12:00:00.000Z',
  sourceCount: 0,
  tags: [],
})

beforeEach(() => {
  localStorage.clear()
  const allNotebooks = [notebook('first', 'Recent research'), notebook('second', 'Older research')]
  vi.stubGlobal('citadex', {
    workspace: {
      list: vi.fn(async () => allNotebooks),
      recentNotebooks: vi.fn(async () => allNotebooks.slice(0, 1)),
      listProjects: vi.fn(async () => []),
    },
    settings: { get: vi.fn(async () => 'grid'), set: vi.fn(async () => {}) },
    tags: { list: vi.fn(async () => []), notebookTags: vi.fn(async () => []), setNotebookTags: vi.fn(async () => {}), create: vi.fn() },
  })
})

test('filters only all Notebooks by one Notebook tag and clears with All', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.workspace.list).mockResolvedValue([
    { ...notebook('first', 'Recent research'), tags: ['Research'] },
    { ...notebook('second', 'Industry notes'), tags: ['Industry'] },
  ])
  vi.mocked(window.citadex.tags.list).mockResolvedValue([
    { id: 'industry', name: 'Industry', usageCount: 1 },
    { id: 'personal', name: 'Personal', usageCount: 0 },
    { id: 'research', name: 'Research', usageCount: 1 },
  ])
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)
  const all = within(screen.getByRole('region', { name: 'Notebooks' }))
  await all.findByRole('link', { name: 'Open Industry notes' })
  expect(all.getByText('Industry', { selector: 'span[title]' })).toBeDefined()
  const industry = all.getByRole('button', { name: 'Industry' })
  industry.focus()
  await user.keyboard('{Enter}')
  expect(industry.getAttribute('aria-pressed')).toBe('true')
  expect(all.queryByRole('link', { name: 'Open Recent research' })).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Recent Notebooks' })).getByRole('link', { name: 'Open Recent research' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'Projects' })).toBeDefined()
  await user.click(all.getByRole('button', { name: 'Personal' }))
  expect(all.getByText('No Notebooks match.')).toBeDefined()
  await user.click(all.getByRole('button', { name: 'All' }))
  expect(all.getAllByRole('link')).toHaveLength(2)
  expect(window.citadex.tags.notebookTags).not.toHaveBeenCalled()
  expect(window.citadex.tags.list).toHaveBeenCalledWith('notebook')
})

test('names Home and each selected tab with its data area', async () => {
  const user = userEvent.setup()
  Object.assign(window.citadex, { library: { listLibrary: vi.fn(async () => []), onStateChange: vi.fn(() => () => {}) } })
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)
  await screen.findByRole('region', { name: 'Notebooks' })
  expect(document.querySelectorAll('[data-area="home"]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-area="app-bar"]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-area="home-notebooks"]')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Library' }))
  expect(await screen.findByRole('heading', { name: 'Library' })).toBeDefined()
  expect(document.querySelectorAll('[data-area="home"]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-area="app-bar"]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-area="home-library"]')).toHaveLength(1)
})

test.each(['grid', 'list'])('applies and creates Notebook tags from the %s menu and returns focus', async mode => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.settings.get).mockResolvedValue(mode)
  vi.mocked(window.citadex.tags.list).mockResolvedValue([{ id: 'research', name: 'Research', usageCount: 0 }])
  vi.mocked(window.citadex.tags.create).mockResolvedValue({ id: 'industry', name: 'Industry' })
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)
  const all = within(screen.getByRole('region', { name: 'Notebooks' }))
  const trigger = await all.findByRole('button', { name: 'More options for Recent research' })
  trigger.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('menuitem', { name: 'Tags' }))
  const input = await screen.findByRole('combobox', { name: 'Find or create a tag' })
  expect(document.activeElement).toBe(input)
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.citadex.tags.setNotebookTags).toHaveBeenCalledWith('first', ['research']))
  await user.type(input, 'Industry{Enter}')
  await waitFor(() => expect(window.citadex.tags.setNotebookTags).toHaveBeenLastCalledWith('first', ['research', 'industry']))
  expect(window.citadex.tags.create).toHaveBeenCalledWith('notebook', 'Industry')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(all.getByText('Industry', { selector: 'span[title]' })).toBeDefined()
  expect(within(screen.getByRole('region', { name: 'Recent Notebooks' })).getByText('Industry', { selector: 'span[title]' })).toBeDefined()
  expect(all.getByRole('button', { name: 'Industry' })).toBeDefined()
})

test('shows Recent Notebooks between Projects and all Notebooks', async () => {
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)

  const recent = await screen.findByRole('region', { name: 'Recent Notebooks' })
  expect(within(recent).getByRole('link', { name: 'Open Recent research' })).toBeDefined()
  expect(within(recent).queryByRole('link', { name: 'Open Older research' })).toBeNull()

  await waitFor(() => expect(screen.getAllByRole('heading', { name: 'Notebooks' })).toHaveLength(1))
  const regions = screen.getAllByRole('region')
  expect(regions.findIndex(region => region.getAttribute('aria-labelledby') === 'projects-title')).toBeLessThan(regions.indexOf(recent))
  expect(regions.indexOf(recent)).toBeLessThan(regions.findIndex(region => region.getAttribute('aria-labelledby') === 'notebooks-title'))
})

test('shows singular and plural source counts on Notebook cards', async () => {
  const one = { ...notebook('one', 'One source'), sourceCount: 1 }
  const three = { ...notebook('three', 'Three sources'), sourceCount: 3 }
  vi.stubGlobal('citadex', {
    workspace: { list: vi.fn(async () => [notebook('zero', 'No sources'), one, three]), recentNotebooks: vi.fn(async () => []), listProjects: vi.fn(async () => []) },
    settings: { get: vi.fn(async () => 'grid'), set: vi.fn(async () => {}) },
    tags: { list: vi.fn(async () => []) },
  })
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)

  expect((await screen.findAllByText('Never opened · 0 sources')).length).toBeGreaterThan(0)
  expect(screen.getByText('Never opened · 1 source')).toBeDefined()
  expect(screen.getByText('Never opened · 3 sources')).toBeDefined()
})

test('hides Recent Notebooks when there are no Notebooks', async () => {
  vi.stubGlobal('citadex', {
    workspace: { list: vi.fn(async () => []), recentNotebooks: vi.fn(async () => []), listProjects: vi.fn(async () => []) },
    settings: { get: vi.fn(async () => 'grid'), set: vi.fn(async () => {}) },
    tags: { list: vi.fn(async () => []) },
  })
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)

  await screen.findByText('No notebooks yet')
  expect(screen.queryByRole('region', { name: 'Recent Notebooks' })).toBeNull()
})
