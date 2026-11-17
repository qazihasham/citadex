// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { OutputRow, type OutputJob } from './OutputRow'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(cleanup)

test('failed OutputRow keeps its Badge at text width', () => {
  render(<OutputRow title="Failed overview" meta="Generation stopped" icon="play" color="berry" job={{ state: 'failed' }} />)

  expect(screen.getByText('Failed').className.split(' ')).toContain('self-start')
})

test('OutputRow truncates its Artifact name through TruncatedText without a title and keeps open action', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const title = 'A long Artifact title'
  render(<OutputRow title={title} meta="Ready" icon="play" color="berry" job={{ state: 'done' }} onOpen={onOpen} />)
  const nameButton = screen.getByRole('button', { name: `Open ${title}` })
  expect(nameButton.hasAttribute('title')).toBe(false)
  expect(nameButton.querySelector('.wrap-anywhere.pointer-events-auto')?.textContent).toBe(title)
  expect(nameButton.className.split(' ')).toContain('output-row-open-target')
  const endSlot = screen.getByRole('group').lastElementChild as HTMLElement
  expect(endSlot.className.split(' ')).toContain('relative')
  expect(screen.getAllByRole('button', { name: `Open ${title}` })).toHaveLength(1)
  await user.click(nameButton)
  expect(onOpen).toHaveBeenCalledOnce()
})

test('OutputRow menu keeps its action without opening the Artifact', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const onMenu = vi.fn()
  render(<OutputRow title="Ready overview" meta="Ready" icon="play" color="berry" job={{ state: 'done' }} onOpen={onOpen} onMenu={onMenu} />)

  await user.click(screen.getByRole('button', { name: 'More options for Ready overview' }))

  expect(onMenu).toHaveBeenCalledOnce()
  expect(onOpen).not.toHaveBeenCalled()
})

type JobCase = { name: string; job: OutputJob; quick?: string; items: string[] }
const jobCases: JobCase[] = [
  { name: 'queued', job: { state: 'queued' }, items: ['Pause', 'Remove'] },
  { name: 'running', job: { state: 'running', step: 'Writing' }, quick: 'Pause Audio', items: ['Pause', 'Cancel'] },
  { name: 'waiting', job: { state: 'waiting', step: 'Waiting for the chat to finish' }, quick: 'Pause Audio', items: ['Pause', 'Cancel'] },
  { name: 'paused', job: { state: 'paused' }, quick: 'Resume Audio', items: ['Resume', 'Remove'] },
  { name: 'failed', job: { state: 'failed' }, quick: 'Retry Audio', items: ['Retry', 'Remove'] },
]

test.each(jobCases)('$name OutputRow has the right quick action and menu items', async ({ job, quick, items }) => {
  const user = userEvent.setup()
  const onJobAction = vi.fn()
  render(<OutputRow title="Audio" meta="x" icon="play" color="cobalt" job={job} onJobAction={onJobAction} />)
  const row = screen.getByRole('group', { name: 'Audio' })
  const names = within(row).getAllByRole('button').map(button => button.getAttribute('aria-label'))
  expect(names).toEqual(quick ? [quick, 'More options for Audio'] : ['More options for Audio'])
  await user.click(screen.getByRole('button', { name: 'More options for Audio' }))
  const menu = await screen.findByRole('menu', { name: 'More options for Audio' })
  expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(items)
  expect(within(menu).getAllByRole('separator')).toHaveLength(1)
  await user.click(within(menu).getByRole('menuitem', { name: items[1] }))
  expect(onJobAction).toHaveBeenCalledWith(items[1].toLowerCase())
})

test.each([['running', 'Pause Audio', 'pause'], ['paused', 'Resume Audio', 'resume'], ['failed', 'Retry Audio', 'retry']] as const)('%s quick action calls onJobAction', async (state, label, action) => {
  const user = userEvent.setup()
  const onJobAction = vi.fn()
  render(<OutputRow title="Audio" meta="x" icon="play" color="cobalt" job={state === 'running' ? { state, step: 'Writing' } : { state }} onJobAction={onJobAction} />)
  await user.click(screen.getByRole('button', { name: label }))
  expect(onJobAction).toHaveBeenCalledWith(action)
})

test('paused OutputRow says Paused with a pause Icon, no Progress and no busy state', () => {
  render(<OutputRow title="Audio" meta="Ready" icon="play" color="cobalt" job={{ state: 'paused' }} onJobAction={() => {}} />)
  const row = screen.getByRole('group', { name: 'Audio' })
  expect(within(row).getByText('Paused').parentElement?.querySelector('svg.lucide-pause')).not.toBeNull()
  expect(within(row).queryByRole('progressbar')).toBeNull()
})

test.each([['running', 'Pause Audio', 'Pause'], ['paused', 'Resume Audio', 'Resume']] as const)('the %s quick-action Tooltip says only the verb', async (state, name, verb) => {
  const user = userEvent.setup()
  render(<OutputRow title="Audio" meta="x" icon="play" color="cobalt" job={state === 'running' ? { state: 'running', step: 'Writing' } : { state: 'paused' }} onJobAction={vi.fn()} />)
  await user.hover(screen.getByRole('button', { name }))
  expect((await screen.findByRole('tooltip')).textContent).toBe(verb)
})

test('the More options button of a done row is control-xs, like Job rows', () => {
  render(<OutputRow title="Ready overview" meta="Ready" icon="play" color="berry" job={{ state: 'done' }} onMenu={() => {}} />)
  expect(screen.getByRole('button', { name: 'More options for Ready overview' }).classList.contains('size-control-xs')).toBe(true)
})
