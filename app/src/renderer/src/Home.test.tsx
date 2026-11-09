// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import type { Notebook } from '../../shared/citadex'
import { Home } from './Home'

afterEach(cleanup)

const notebook = (id: string, title: string): Notebook => ({
  id,
  title,
  projectId: null,
  created: '2026-03-18T12:00:00.000Z',
  lastOpened: null,
  lastActivity: '2026-03-18T12:00:00.000Z',
  sourceCount: 0,
})

beforeEach(() => {
  const allNotebooks = [notebook('first', 'Recent research'), notebook('second', 'Older research')]
  vi.stubGlobal('citadex', {
    workspace: {
      list: vi.fn(async () => allNotebooks),
      recentNotebooks: vi.fn(async () => allNotebooks.slice(0, 1)),
      listProjects: vi.fn(async () => []),
    },
    settings: { get: vi.fn(async () => 'grid'), set: vi.fn(async () => {}) },
  })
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
  })
  render(<Home onSettings={() => {}} onTrash={() => {}} onOpen={() => {}} />)

  await screen.findByText('No notebooks yet')
  expect(screen.queryByRole('region', { name: 'Recent Notebooks' })).toBeNull()
})
