// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './components/test-utils'
import type { Chat, Notebook } from '../../shared/citadex'
import { NotebookScreen } from './Notebook'

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.style.removeProperty('--breakpoint-panel-stack'); document.documentElement.style.removeProperty('--breakpoint-panel-expanded'); vi.unstubAllGlobals() })

const notebook: Notebook = { id: 'notebook-1', title: 'Research', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z' }
const chat = (id: string, title: string): Chat => ({ id, notebookId: notebook.id, title, created: '2026-03-18T12:00:00.000Z', lastActivity: '2026-03-18T12:00:00.000Z' })
let stackMedia: EventTarget & { matches: boolean; media: string }
let expandedMedia: EventTarget & { matches: boolean; media: string }

function setViewport(width: number) {
  act(() => {
    stackMedia.matches = width < 900
    expandedMedia.matches = width < 1280
    stackMedia.dispatchEvent(new Event('change'))
    expandedMedia.dispatchEvent(new Event('change'))
  })
}

beforeEach(() => {
  document.documentElement.style.setProperty('--breakpoint-panel-stack', '900px')
  document.documentElement.style.setProperty('--breakpoint-panel-expanded', '1280px')
  stackMedia = Object.assign(new EventTarget(), { matches: false, media: '(width < 900px)' })
  expandedMedia = Object.assign(new EventTarget(), { matches: false, media: '(width < 1280px)' })
  vi.stubGlobal('matchMedia', vi.fn((query: string) => query === expandedMedia.media ? expandedMedia : stackMedia))
  const firstChat = chat('chat-1', 'Latest Chat')
  vi.stubGlobal('citadex', { workspace: {
    listChats: vi.fn(async () => [firstChat]), createChat: vi.fn(async () => chat('chat-2', 'New chat')),
    chatSourceSelection: vi.fn(async () => []), setFirstQuestion: vi.fn(async (_id: string, question: string) => chat('chat-1', question)),
    renameChat: vi.fn(async (id: string, input: { title: string }) => chat(id, input.title)), deleteChat: vi.fn(async () => {}),
    rename: vi.fn(async (_id: string, input: { title: string }) => ({ ...notebook, title: input.title })), deleteNotebook: vi.fn(async () => {}),
  } })
})

test('shows the Sources, resizable Chats and Studio panels with the latest Chat open', async () => {
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  expect(await screen.findAllByRole('heading', { name: 'Sources' })).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'Chats' })).toBeDefined()
  expect(screen.getAllByRole('heading', { name: 'Studio' })).toHaveLength(1)
  expect(screen.getByRole('separator', { name: 'Resize Sources and Chats' })).toBeDefined()
  expect(screen.getAllByText('Latest Chat')).toHaveLength(2)
  expect(screen.getByText('Add sources, then ask a question about them.')).toBeDefined()
  const sources = screen.getByRole('region', { name: 'Sources' })
  const addSources = within(sources).getByRole('button', { name: 'Add sources' })
  expect(addSources.hasAttribute('disabled')).toBe(true)
  expect(addSources.closest('section')).toBe(sources)
  const sourceSelection = within(sources).getByRole('region', { name: 'Notebook Sources' })
  expect(sourceSelection.textContent).toBe('No Sources yet.')
  expect(within(sourceSelection).queryByRole('heading')).toBeNull()
  const studio = screen.getByRole('region', { name: 'Studio' })
  expect(within(studio).getByText('Studio tools arrive soon.')).toBeDefined()
  expect(within(studio).getByRole('button', { name: 'Collapse Studio' })).toBeDefined()
  expect(within(studio).queryByRole('button', { name: 'Explore Studio' })).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Chat' })).queryByRole('button', { name: /Back/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'Back to Home' })).toBeDefined()
})

test.each([900, 1279])('starts Studio in its 56px rail at %ipx so the Chat keeps the remaining width', async (width) => {
  setViewport(width)
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })

  expect(screen.getByRole('separator', { name: 'Resize Sources and Chats' })).toBeDefined()
  const rail = screen.getByRole('navigation', { name: 'Studio' })
  expect(rail.classList.contains('w-14')).toBe(true)
  expect(rail.parentElement!.classList.contains('min-panel-stack:flex-none')).toBe(true)
  expect(rail.parentElement!.classList.contains('min-panel-stack:w-(--panel-rail)')).toBe(true)
  expect(rail.parentElement!.classList.contains('min-panel-stack:min-w-(--panel-min)')).toBe(false)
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
  for (const className of ['min-h-0', 'flex-1', 'gap-4', 'min-panel-stack:flex-row', 'min-panel-stack:overflow-hidden']) expect(layout.classList.contains(className)).toBe(true)
  expect(layout.classList.contains('overflow-auto')).toBe(false)

  const chatRegion = screen.getByRole('region', { name: 'Chat' })
  expect(chatRegion.parentElement).toBe(layout)
  expect(chatRegion.classList.contains('min-panel-stack:grow')).toBe(true)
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
    const column = panel.parentElement!
    expect(column.parentElement).toBe(layout)
    for (const className of ['flex', 'min-h-0', 'min-panel-stack:basis-(--panel-w)', 'min-panel-stack:min-w-(--panel-min)']) expect(column.classList.contains(className)).toBe(true)
    expect(panel.style.getPropertyValue('--panel-width')).not.toContain('360px')
  }
})

test('stacks the panels below the Chat without a split handle on a compact screen', async () => {
  vi.stubGlobal('matchMedia', vi.fn(() => Object.assign(new EventTarget(), { matches: true, media: '(width < 900px)' })))
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)
  await screen.findByRole('heading', { name: 'Latest Chat' })

  expect(screen.queryByRole('separator', { name: 'Resize Sources and Chats' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Chat' }).classList.contains('order-1')).toBe(true)
  const sources = screen.getByRole('region', { name: 'Sources' })
  const studio = screen.getByRole('region', { name: 'Studio' })
  expect(sources.parentElement!.classList.contains('order-2')).toBe(true)
  expect(studio.parentElement!.classList.contains('order-3')).toBe(true)
  for (const panel of [sources, studio]) {
    expect(panel.classList.contains('max-panel-stack:w-full')).toBe(true)
    expect(panel.classList.contains('max-panel-stack:h-auto')).toBe(true)
  }
})

test('creates, renames and moves a Chat to Trash', async () => {
  const user = userEvent.setup()
  render(<NotebookScreen notebook={notebook} onBack={() => {}} onRename={() => {}} onDelete={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'New chat' }))
  const chatMenu = await screen.findByRole('button', { name: 'Options for New chat' })
  await user.click(chatMenu)
  await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Methods review' } })
  await user.click(screen.getByRole('button', { name: 'Save chat' }))
  expect(await screen.findAllByText('Methods review')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Options for Methods review' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Move Chat to Trash' })).getByRole('button', { name: 'Move to Trash' }))
  await waitFor(() => expect(window.citadex.workspace.deleteChat).toHaveBeenCalledWith('chat-2'))
})
