// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { JobList, JobRow } from './JobRow'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const queuedJob = { id: 'job-1', title: 'Learning audio', tool: 'Audio', notebook: 'Learning', state: 'queued' as const }
const mixedJobs = [
  { ...queuedJob, id: 'running', title: 'Current audio', state: 'running' as const, color: 'berry' as const, icon: 'play' as const },
  { ...queuedJob, id: 'first', title: 'First audio', color: 'berry' as const, icon: 'play' as const },
  { ...queuedJob, id: 'waiting', title: 'Waiting audio', state: 'waiting' as const, color: 'berry' as const, icon: 'play' as const },
  { ...queuedJob, id: 'second', title: 'Second audio', state: 'paused' as const, color: 'berry' as const, icon: 'play' as const },
  { ...queuedJob, id: 'done', title: 'Ready audio', state: 'done' as const, color: 'berry' as const, icon: 'play' as const },
  { ...queuedJob, id: 'failed', title: 'Failed audio', state: 'failed' as const, color: 'berry' as const, icon: 'play' as const },
]

test('menu moves use indices among queued and paused Jobs and disable both ends', async () => {
  const user = userEvent.setup()
  const onMove = vi.fn()
  const onAction = vi.fn()
  render(<JobList jobs={mixedJobs} label="Queued" onAction={onAction} onMove={onMove} />)

  await user.click(screen.getByRole('button', { name: 'More options for First audio' }))
  expect(screen.getByRole('menuitem', { name: 'Move up' }).getAttribute('aria-disabled')).toBe('true')
  await user.click(screen.getByRole('menuitem', { name: 'Move down' }))
  expect(onMove).toHaveBeenLastCalledWith('first', 1)

  await user.click(screen.getByRole('button', { name: 'More options for Second audio' }))
  expect(screen.getByRole('menuitem', { name: 'Move down' }).getAttribute('aria-disabled')).toBe('true')
  await user.click(screen.getByRole('menuitem', { name: 'Move up' }))
  expect(onMove).toHaveBeenLastCalledWith('second', 0)

  await user.click(screen.getByRole('button', { name: 'More options for Second audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Run next' }))
  expect(onMove.mock.calls).toEqual([['first', 1], ['second', 0], ['second', 0]])
  expect(onAction).not.toHaveBeenCalled()
})

test('queued JobRow shows its Notebook and accessible reorder and menu controls', () => {
  render(<JobRow job={queuedJob} color="berry" icon="play" onAction={vi.fn()} />)

  expect(screen.getByText('Queued · Learning')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reorder Learning audio' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'More options for Learning audio' })).toBeTruthy()
})

test('JobRow reveals its manager details from an accessible disclosure button', async () => {
  const user = userEvent.setup()
  const onToggleExpanded = vi.fn()
  render(<JobRow job={queuedJob} color="berry" icon="play" onAction={vi.fn()} onToggleExpanded={onToggleExpanded} details={<p>Step details</p>} />)

  await user.click(screen.getByRole('button', { name: 'Show details for Learning audio' }))
  expect(onToggleExpanded).toHaveBeenCalledOnce()
})

test.each([
  ['running', 'Drawing Illustrations', 'Pause Learning audio'],
  ['waiting', 'Waiting for the chat to finish', undefined],
  ['queued', 'Queued · Learning', undefined],
  ['paused', 'Paused · Learning', 'Resume Learning audio'],
  ['failed', 'Failed', 'Retry Learning audio'],
  ['done', 'Done · Learning', undefined],
] as const)('%s JobRow renders its state and only the matching quick action', (state, text, quickAction) => {
  render(<JobRow job={{ ...queuedJob, state, step: state === 'running' ? 'Drawing Illustrations' : undefined, error: state === 'failed' ? 'The audio engine closed.' : undefined }} color="berry" icon="play" onAction={vi.fn()} />)

  expect(screen.getByText(text)).toBeTruthy()
  if (quickAction) expect(screen.getByRole('button', { name: quickAction })).toBeTruthy()
  else expect(screen.queryByRole('button', { name: /^(Pause|Resume|Retry) Learning audio$/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'More options for Learning audio' })).toBeTruthy()
})

test.each([
  ['running', [['Pause', 'pause'], ['Cancel', 'cancel']]],
  ['queued', [['Pause', 'pause'], ['Move up', 'move-up'], ['Move down', 'move-down'], ['Run next', 'run-next'], ['Remove', 'remove']]],
  ['paused', [['Resume', 'resume'], ['Move up', 'move-up'], ['Move down', 'move-down'], ['Run next', 'run-next'], ['Remove', 'remove']]],
  ['failed', [['Retry', 'retry'], ['Remove', 'remove']]],
  ['done', [['Open', 'open']]],
] as const)('%s menu only exposes the actions for that state', async (state, actions) => {
  const user = userEvent.setup()
  const onAction = vi.fn()
  render(<JobRow job={{ ...queuedJob, state }} color="berry" icon="play" onAction={onAction} />)
  await user.click(screen.getByRole('button', { name: 'More options for Learning audio' }))

  const menu = screen.getByRole('menu', { name: 'More options for Learning audio' })
  for (const [label] of actions) expect(within(menu).getByRole('menuitem', { name: label })).toBeTruthy()
  expect(within(menu).getAllByRole('menuitem')).toHaveLength(actions.length)
  for (const [index, [label, action]] of actions.entries()) {
    if (index > 0) await user.click(screen.getByRole('button', { name: 'More options for Learning audio' }))
    await user.click(screen.getByRole('menuitem', { name: label }))
    expect(onAction).toHaveBeenLastCalledWith(action)
  }
})

test('running quick action and menu actions are emitted through onAction', async () => {
  const user = userEvent.setup()
  const onAction = vi.fn()
  render(<JobRow job={{ ...queuedJob, state: 'running' }} color="berry" icon="play" onAction={onAction} />)
  await user.click(screen.getByRole('button', { name: 'Pause Learning audio' }))
  expect(onAction).toHaveBeenCalledWith('pause')
  await user.click(screen.getByRole('button', { name: 'More options for Learning audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Cancel' }))
  expect(onAction).toHaveBeenCalledWith('cancel')
})

test.each([
  ['paused', 'Resume', 'resume'],
  ['failed', 'Retry', 'retry'],
  ['done', 'Open', 'open'],
] as const)('%s exposes its labelled row action', async (state, label, action) => {
  const user = userEvent.setup()
  const onAction = vi.fn()
  render(<JobRow job={{ ...queuedJob, state }} color="berry" icon="play" onAction={onAction} />)
  await user.click(screen.getByRole('button', { name: `${label} Learning audio` }))
  expect(onAction.mock.calls).toEqual([[action]])
})

test.each(['[Space]', '{Enter}'])('keyboard %s previews only draggable Jobs and commits once on drop', async key => {
  const user = userEvent.setup()
  const onMove = vi.fn()
  render(<JobList jobs={mixedJobs} label="Queued" onAction={vi.fn()} onMove={onMove} />)

  const list = screen.getByRole('list', { name: 'Queued' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(6)
  expect(screen.queryByRole('button', { name: 'Reorder Current audio' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Reorder Failed audio' })).toBeNull()
  const handle = screen.getByRole('button', { name: 'Reorder First audio' })
  handle.focus()
  await user.keyboard(key)
  expect(screen.getByText('Lifted First audio, position 1 of 2')).toBeTruthy()
  expect(handle.getAttribute('aria-disabled')).toBe('false')
  await user.keyboard('{ArrowUp}')
  expect(onMove).not.toHaveBeenCalled()
  await user.keyboard('{ArrowDown}{ArrowDown}')
  expect(screen.getByText('Moved to position 2 of 2')).toBeTruthy()
  expect(within(list).getAllByRole('listitem').map(row => within(row).getByText(/^(Current|First|Second|Waiting|Ready|Failed) audio$/).textContent)).toEqual(['Current audio', 'Second audio', 'Waiting audio', 'First audio', 'Ready audio', 'Failed audio'])
  expect(document.activeElement).toBe(handle)
  expect(onMove).not.toHaveBeenCalled()
  await user.keyboard(key)

  expect(onMove.mock.calls).toEqual([['first', 1]])
  expect(screen.getByText('Dropped First audio at position 2 of 2')).toBeTruthy()
})

test('Escape restores the keyboard preview without moving any Job', async () => {
  const user = userEvent.setup()
  const onMove = vi.fn()
  render(<JobList jobs={mixedJobs} label="Queued" onAction={vi.fn()} onMove={onMove} />)
  const list = screen.getByRole('list', { name: 'Queued' })
  const originalRows = within(list).getAllByRole('listitem')
  screen.getByRole('button', { name: 'Reorder Second audio' }).focus()
  await user.keyboard('{Enter}{ArrowDown}{ArrowUp}')
  expect(screen.getByText('Moved to position 1 of 2')).toBeTruthy()
  expect(onMove).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')

  expect(within(list).getAllByRole('listitem')).toEqual(originalRows)
  expect(screen.getByText('Cancelled; Second audio is back at position 2')).toBeTruthy()
  expect(onMove).not.toHaveBeenCalled()
})

test('dropping an unchanged keyboard preview calls nothing', async () => {
  const user = userEvent.setup()
  const onMove = vi.fn()
  render(<JobList jobs={mixedJobs} label="Queued" onAction={vi.fn()} onMove={onMove} />)
  screen.getByRole('button', { name: 'Reorder First audio' }).focus()
  await user.keyboard('[Space]{ArrowUp}[Space]')
  expect(onMove).not.toHaveBeenCalled()
  expect(screen.getByText('Dropped First audio at position 1 of 2')).toBeTruthy()
})

test.each([
  ['First audio', 'first', 96, 380, 1],
  ['Second audio', 'second', 224, 8, 0],
] as const)('pointer reordering %s clamps to the draggable range', async (title, id, fromY, toY, index) => {
  const user = userEvent.setup()
  const onMove = vi.fn()
  render(<JobList jobs={mixedJobs} label="Queued" onAction={vi.fn()} onMove={onMove} />)
  const rows = within(screen.getByRole('list', { name: 'Queued' })).getAllByRole('listitem')
  rows.forEach((row, rowIndex) => {
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, rowIndex * 64, 400, 64))
  })
  const handle = screen.getByRole('button', { name: `Reorder ${title}` })
  await user.pointer({ target: handle, coords: { clientX: 14, clientY: fromY }, keys: '[MouseLeft>]' })
  expect(screen.getByText(`Lifted ${title}, position ${index === 1 ? 1 : 2} of 2`)).toBeTruthy()
  await user.pointer({ target: rows[index === 1 ? 5 : 0], coords: { clientX: 14, clientY: toY } })
  expect(onMove).not.toHaveBeenCalled()
  await user.pointer({ keys: '[/MouseLeft]' })

  expect(onMove.mock.calls).toEqual([[id, index]])
  expect(screen.getByText(`Dropped ${title} at position ${index + 1} of 2`)).toBeTruthy()
})

test('running progress uses the row size tokens and announces step changes without progress updates', () => {
  const { rerender } = render(<JobRow job={{ ...queuedJob, state: 'running', step: 'Voicing · 1 of 2', progress: 0.25 }} color="berry" icon="play" onAction={vi.fn()} />)
  expect(screen.getByRole('listitem').classList.contains('min-h-space-10')).toBe(true)
  expect(screen.getByRole('progressbar', { name: 'Learning audio progress' }).getAttribute('aria-valuenow')).toBe('25')
  const step = screen.getByText('Voicing · 1 of 2')
  expect(step.getAttribute('aria-live')).toBe('polite')
  rerender(<JobRow job={{ ...queuedJob, state: 'running', step: 'Voicing · 1 of 2', progress: 0.5 }} color="berry" icon="play" onAction={vi.fn()} />)
  expect(step.textContent).toBe('Voicing · 1 of 2')
  expect(screen.getByRole('progressbar', { name: 'Learning audio progress' }).getAttribute('aria-valuenow')).toBe('50')
  rerender(<JobRow job={queuedJob} color="berry" icon="play" onAction={vi.fn()} />)
  expect(screen.getByRole('listitem').classList.contains('min-h-control-lg')).toBe(true)
  expect(screen.queryByRole('progressbar')).toBeNull()
})
