// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import { afterEach, expect, test } from 'vitest'
import { Gallery } from './Gallery'
import userEvent from '@testing-library/user-event'

afterEach(cleanup)

test('the gallery confirmation Sheet still renders without a tool icon', async () => {
  const user = userEvent.setup()
  render(<Gallery />)
  await user.click(screen.getByRole('button', { name: 'Delete role' }))
  const sheet = screen.getByRole('alertdialog', { name: 'Delete role?' })
  expect(within(sheet).getByRole('heading', { name: 'Delete role?' })).toBeDefined()
  expect(within(sheet).getByText('This removes the Role from your Settings.')).toBeDefined()
  expect(within(sheet).getByRole('button', { name: 'Cancel' })).toBeDefined()
  await user.click(within(sheet).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('lists all six component modules in the gallery', () => {
  render(<Gallery />)
  for (const name of ['Icon', 'Spinner', 'Button', 'IconButton', 'TextField', 'Select', 'SegmentedControl', 'Tabs', 'Panel', 'PanelSection', 'ListRow', 'SetupCheck']) {
    expect(screen.getByRole('heading', { name })).toBeDefined()
  }
  for (const name of ['AppBar', 'AppIcon', 'NotebookCard, ProjectCard and CardGrid', 'EmptyState']) expect(screen.getByRole('heading', { name })).toBeDefined()
  for (const name of ['Checkbox', 'Badge', 'Progress', 'SourceRow', 'Dropzone', 'Toast', 'SearchField', 'ResizableSplit', 'Composer']) expect(screen.getByRole('heading', { name })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Show default' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Show danger' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Show with Undo' })).toBeDefined()
  expect(screen.getAllByRole('searchbox', { name: 'Search notebooks' })).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Retry Failed import.xlsx' })).toBeDefined()
  expect(screen.getByRole('img', { name: 'Notebook-only · read from C:/Research/notebook-only.pdf, not in your Library' })).toBeDefined()
  expect(screen.getByRole('link', { name: 'Open Cognitive science' })).toBeDefined()
  expect(screen.getByText('3 notebooks')).toBeDefined()
  expect(screen.getByRole('region', { name: 'Studio' })).toBeDefined()
  expect(within(screen.getByRole('region', { name: 'Studio' })).getByRole('region', { name: 'Sources' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'Artifacts' })).toBeDefined()
  expect(screen.getByRole('group', { name: 'Host count' })).toBeDefined()
  expect(screen.getByRole('navigation', { name: 'Home sections' })).toBeDefined()
  expect(within(screen.getByRole('navigation', { name: 'Home sections' })).getByRole('button', { name: 'Library' }).querySelector('svg')).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Hosts 4' }).getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByRole('link', { name: 'Open Cognitive science' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Delete role' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'StudioTile' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Audio overview' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Video overview' }).getAttribute('disabled')).toBe('')
  expect(screen.getByRole('heading', { name: 'OptionCards' })).toBeDefined()
  expect(screen.getByRole('radiogroup', { name: 'Podcast length' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'OutputRow' })).toBeDefined()
  expect(screen.getAllByText('Waiting').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Checking').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Passed').length).toBeGreaterThan(0)
  expect(screen.getByRole('button', { name: 'Choose folder' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Cancel Writing the script' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Retry Failed overview' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Open Completed overview' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'PodcastPlayer, TranscriptLine and VerificationReport' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'Podcast player: Learning and memory' })).toBeDefined()
  expect(screen.getByRole('listitem', { current: true })).toBeDefined()
  expect(screen.getByRole('button', { name: /48 units · 31 factual, 31 checked/ })).toBeDefined()
})
