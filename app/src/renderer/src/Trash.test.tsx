// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { TrashItem } from '../../shared/citadex'
import { renderWithTooltipProvider } from './components/test-utils'
import { Trash } from './Trash'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test.each([null, { id: 'n1', title: 'Research', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 1, tags: [] }])('Trash labels a Source and restores it with result %j', async result => {
  const user = userEvent.setup()
  const restoreTrashItem = vi.fn(async () => result)
  vi.stubGlobal('citadex', { workspace: {
    trash: vi.fn(async () => [{ id: 's1', kind: 'Source', title: 'Methods', deletedAt: '2026-03-18T12:00:00.000Z', expiresAt: '2026-04-17T12:00:00.000Z' }]),
    restoreTrashItem,
  } })
  renderWithTooltipProvider(<Trash onBack={() => {}} />)
  expect(document.querySelectorAll('[data-area="trash"]')).toHaveLength(1)
  expect(await screen.findByText('Source · Deleted Mar 18, 2026 · Deleted forever in 0 days')).toBeDefined()
  screen.getByRole('button', { name: 'Restore' }).focus()
  await user.keyboard('{Enter}')
  expect(restoreTrashItem).toHaveBeenCalledWith('s1')
  expect(await screen.findByText('Trash is empty')).toBeDefined()
  const message = "Restored to your Library. It isn't in any Notebook now."
  if (result === null) expect(await screen.findByText(message)).toBeDefined()
  else expect(screen.queryByText(message)).toBeNull()
})

test('places Back to Home beside the Trash title and keeps Empty Trash secondary in the header', async () => {
  const user = userEvent.setup()
  const onBack = vi.fn()
  vi.stubGlobal('citadex', { workspace: { trash: vi.fn(async () => [{ id: 'n1', kind: 'Notebook', title: 'Research notes', deletedAt: '2026-03-18T12:00:00.000Z', expiresAt: '2026-04-17T12:00:00.000Z' }]) } })
  renderWithTooltipProvider(<Trash onBack={onBack} />)

  const header = within(screen.getByRole('banner'))
  const back = header.getByRole('button', { name: 'Back to Home' })
  const title = header.getByRole('heading', { name: 'Trash', level: 1 })
  expect(back.parentElement).toBe(title.parentElement)
  expect(back.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  const empty = await header.findByRole('button', { name: 'Empty Trash' })
  expect(empty.getAttribute('data-variant')).toBe('tonal')
  await user.click(back)
  expect(onBack).toHaveBeenCalledOnce()
})

test('lists deleted Notebooks, restores an item, and confirms permanent deletion', async () => {
  const user = userEvent.setup()
  const item: TrashItem = { id: 'n1', kind: 'Notebook', title: 'Research notes', deletedAt: '2026-03-18T12:00:00.000Z', expiresAt: '2026-04-17T12:00:00.000Z' }
  const items = [item]
  const workspace = {
    trash: vi.fn(async () => [...items]),
    restoreTrashItem: vi.fn(async (id: string) => { items.splice(items.findIndex(value => value.id === id), 1); return { id, title: 'Research notes', projectId: null, created: item.deletedAt, lastOpened: null, lastActivity: item.deletedAt, sourceCount: 0, tags: [] } }),
    deleteForever: vi.fn(async (id: string) => { items.splice(items.findIndex(value => value.id === id), 1) }),
    emptyTrash: vi.fn(async () => { items.length = 0 }),
  }
  vi.stubGlobal('citadex', { workspace })
  renderWithTooltipProvider(<Trash onBack={() => {}} />)

  expect(await screen.findByText('Deleted Mar 18, 2026 · Deleted forever in 0 days')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Restore' }).getAttribute('data-variant')).toBe('ghost')
  expect(screen.queryByRole('button', { name: 'Delete forever' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Restore' }))
  expect(workspace.restoreTrashItem).toHaveBeenCalledWith('n1')
  expect(await screen.findByText('Trash is empty')).toBeDefined()

  items.push(item)
  cleanup()
  renderWithTooltipProvider(<Trash onBack={() => {}} />)
  await screen.findByText('Research notes')
  await user.click(screen.getByRole('button', { name: 'More options for Research notes' }))
  const deleteItem = screen.getByRole('menuitem', { name: 'Delete forever' })
  expect(deleteItem.classList.contains('text-danger')).toBe(true)
  await user.click(deleteItem)
  const dialog = within(screen.getByRole('alertdialog', { name: 'Delete Notebook forever' }))
  expect(workspace.deleteForever).not.toHaveBeenCalled()
  expect(dialog.getByRole('button', { name: 'Delete forever' }).getAttribute('data-variant')).toBe('danger')
  await user.click(dialog.getByRole('button', { name: 'Delete forever' }))
  expect(workspace.deleteForever).toHaveBeenCalledWith('n1')
  expect(await screen.findByText('Trash is empty')).toBeDefined()
})

test('Empty Trash requires confirmation and Cancel keeps the Notebooks', async () => {
  const user = userEvent.setup()
  const emptyTrash = vi.fn(async () => {})
  vi.stubGlobal('citadex', { workspace: { trash: vi.fn(async () => [{ id: 'n1', kind: 'Notebook', title: 'Research notes', deletedAt: '2026-03-18T12:00:00.000Z', expiresAt: '2026-04-17T12:00:00.000Z' }]), emptyTrash } })
  renderWithTooltipProvider(<Trash onBack={() => {}} />)

  await user.click(await screen.findByRole('button', { name: 'Empty Trash' }))
  let dialog = within(screen.getByRole('alertdialog', { name: 'Empty Trash' }))
  expect(emptyTrash).not.toHaveBeenCalled()
  await user.click(dialog.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('Research notes')).toBeDefined()
  expect(emptyTrash).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Empty Trash' }))
  dialog = within(screen.getByRole('alertdialog', { name: 'Empty Trash' }))
  const confirm = dialog.getByRole('button', { name: 'Empty Trash' })
  expect(confirm.getAttribute('data-variant')).toBe('danger')
  await user.click(confirm)
  expect(emptyTrash).toHaveBeenCalledOnce()
  expect(await screen.findByText('Trash is empty')).toBeDefined()
})

test('gives the row text remaining width and allows deletion metadata to wrap to two lines', async () => {
  vi.stubGlobal('citadex', { workspace: { trash: vi.fn(async () => [{ id: 'n1', kind: 'Notebook', title: 'HCI reading list', deletedAt: '2026-11-09T12:00:00.000Z', expiresAt: '2026-12-09T12:00:00.000Z' }]) } })
  renderWithTooltipProvider(<Trash onBack={() => {}} />)

  const title = await screen.findByText('HCI reading list')
  const meta = screen.getByText(/^Deleted Nov 9, 2026/)
  expect(title.parentElement?.classList.contains('min-w-0')).toBe(true)
  expect(title.parentElement?.classList.contains('flex-1')).toBe(true)
  expect(meta.classList.contains('line-clamp-2')).toBe(true)
  expect(meta.classList.contains('whitespace-nowrap')).toBe(false)
  const actions = screen.getByRole('button', { name: 'Restore' }).parentElement
  expect(actions?.classList.contains('shrink-0')).toBe(true)
  expect(within(screen.getByRole('listitem')).getAllByRole('button')).toHaveLength(2)
})
