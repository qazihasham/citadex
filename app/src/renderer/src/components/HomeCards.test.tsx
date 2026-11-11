// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { AppIcon } from './AppIcon'
import { EmptyState } from './EmptyState'
import { NotebookCard } from './NotebookCard'
import { ProjectCard } from './ProjectCard'

afterEach(cleanup)

test('opens a Project when its title text is clicked', async () => {
  const onOpen = vi.fn()
  const user = userEvent.setup()
  render(<ProjectCard title="Research" count={1} color="project-ocean" href="/projects/research" onOpen={onOpen} />)

  await user.click(screen.getByRole('heading', { name: 'Research' }))

  expect(onOpen).toHaveBeenCalledOnce()
})

test('opens a Notebook when its title text is clicked', async () => {
  const onOpen = vi.fn()
  const user = userEvent.setup()
  render(<NotebookCard title="Research notes" meta="1 source" href="/notebooks/research" onOpen={onOpen} />)

  await user.click(screen.getByRole('heading', { name: 'Research notes' }))

  expect(onOpen).toHaveBeenCalledOnce()
})

test('shows Notebook tags below its meta and omits them when untagged', () => {
  const { rerender } = render(<NotebookCard title="Research notes" meta="Never opened · 0 sources" href="/notebooks/research" tags={['Research', 'Industry']} />)
  expect(screen.getByText('Research')).toBeDefined()
  expect(screen.getByText('Industry')).toBeDefined()
  rerender(<NotebookCard title="Research notes" meta="Never opened · 0 sources" href="/notebooks/research" />)
  expect(screen.queryByText('Industry')).toBeNull()
})

test('opens a Notebook from its named card link and keeps options separately clickable', () => {
  const onMenu = vi.fn()
  const { container } = render(<NotebookCard title="Cognitive science" meta="Mar 18, 2026 · 1 source" color="project-pine" href="/notebooks/cognitive-science" onMenu={onMenu} />)
  const link = screen.getByRole('link', { name: 'Open Cognitive science' })
  expect(link.getAttribute('href')).toBe('/notebooks/cognitive-science')
  expect(container.querySelector('.bg-project-pine')).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'More options for Cognitive science' }))
  expect(onMenu).toHaveBeenCalledOnce()
})

test('shows singular and plural notebook counts and keeps project options clickable', () => {
  const onMenu = vi.fn()
  const { rerender } = render(<ProjectCard title="Research" count={1} color="project-ocean" href="/projects/research" onMenu={onMenu} />)
  expect(screen.getByText('1 notebook')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'More options for Research' }))
  expect(onMenu).toHaveBeenCalledOnce()
  rerender(<ProjectCard title="Research" count={3} color="project-ocean" href="/projects/research" />)
  expect(screen.getByText('3 notebooks')).toBeDefined()
})

test('renders Project and Notebook card titles through two-line truncation', () => {
  const { rerender } = render(<ProjectCard title="LongProjectName" count={1} color="project-ocean" href="/projects/long" />)
  expect(screen.getByRole('heading', { name: 'LongProjectName' }).className).toContain('line-clamp-2')
  expect(screen.getByRole('heading', { name: 'LongProjectName' }).className).toContain('wrap-anywhere')

  rerender(<NotebookCard title="LongNotebookName" meta="1 source" href="/notebooks/long" />)
  expect(screen.getByRole('heading', { name: 'LongNotebookName' }).className).toContain('line-clamp-2')
  expect(screen.getByRole('heading', { name: 'LongNotebookName' }).className).toContain('wrap-anywhere')
})

test('uses the requested AppIcon size and token color and presents an actionable empty state', () => {
  const { container } = render(<><AppIcon size="lg" color="project-cocoa" /><EmptyState title="No notebooks" action={<button>New notebook</button>}>Create a Notebook to get started.</EmptyState></>)
  expect(container.querySelector('.bg-project-cocoa.size-14')).not.toBeNull()
  expect(screen.getByRole('heading', { name: 'No notebooks' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'New notebook' })).toBeDefined()
})

test('uses the saturated foreground token for the Project cover and count pill', () => {
  render(<ProjectCard title="Research" count={1} description="Studies of learning." updated="2h ago" color="project-ocean" href="/projects/research" />)
  expect(screen.getByRole('article').classList.contains('text-on-saturated')).toBe(true)
  expect(screen.getByText('1 notebook').classList.contains('bg-on-saturated/15')).toBe(true)
  expect(screen.getByText('Studies of learning.').classList.contains('text-on-saturated/85')).toBe(true)
  expect(screen.getByText('Updated 2h ago').classList.contains('text-on-saturated/80')).toBe(true)
})
