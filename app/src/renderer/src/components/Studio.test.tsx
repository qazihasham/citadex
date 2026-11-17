// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { StudioTile } from './StudioTile'
import { OptionCards } from './OptionCards'
import { OutputRow } from './OutputRow'

afterEach(cleanup)

test('StudioTile invokes its action and disabled tiles explain why they are unavailable', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<><StudioTile label="Audio overview" description="Listen to your sources." icon="play" color="cobalt" onClick={onClick} /><StudioTile label="Video overview" description="Watch an overview." icon="slides" color="indigo" disabledReason="Add a source first." onClick={onClick} /></>)

  await user.click(screen.getByRole('button', { name: 'Audio overview' }))
  await user.click(screen.getByRole('button', { name: 'Video overview' }))

  expect(onClick).toHaveBeenCalledOnce()
  const disabledTile = screen.getByRole('button', { name: 'Video overview' })
  expect(disabledTile.getAttribute('aria-disabled')).toBe('true')
  expect(document.getElementById(disabledTile.getAttribute('aria-describedby')!)?.textContent).toBe('Add a source first.')
})

test('OptionCards selects an option with arrow keys inside its radiogroup', async () => {
  const user = userEvent.setup()
  render(<OptionCards label="Podcast length" defaultValue="short" options={[
    { value: 'short', title: 'Short', description: 'A quick overview.' },
    { value: 'medium', title: 'Medium', description: 'A balanced overview.' },
    { value: 'long', title: 'Long', description: 'A detailed overview.' },
  ]} />)

  await user.tab()
  await user.keyboard('{ArrowRight}')

  expect(screen.getByRole('radio', { name: /Medium/ }).getAttribute('aria-checked')).toBe('true')
  expect(screen.getByRole('radio', { name: /Short/ }).getAttribute('aria-checked')).toBe('false')
})

test.each([undefined, 'compact'] as const)('OptionCards renders a visible check on an accent indicator in the %s variant', variant => {
  render(<OptionCards label="Video focus" variant={variant} defaultValue="ideas" options={[
    { value: 'ideas', title: 'Key ideas', icon: 'book' },
    { value: 'evidence', title: 'Evidence', icon: 'search' },
  ]} />)

  const check = screen.getByRole('radio', { name: 'Key ideas' }).querySelector('svg.lucide-check')
  expect(check).not.toBeNull()
  expect(check?.classList.contains('invisible')).toBe(false)
  expect(check?.parentElement?.classList.contains('bg-accent')).toBe(true)
  expect(check?.parentElement?.classList.contains('text-on-saturated')).toBe(true)
  expect(check?.parentElement?.classList.contains('bg-surface-3')).toBe(false)
  expect(check?.parentElement?.classList.contains('bg-transparent')).toBe(false)
})

test('OptionCards keeps unselected compact choices inside a bordered card', () => {
  render(<OptionCards label="Video focus" variant="compact" defaultValue="ideas" options={[
    { value: 'ideas', title: 'Key ideas', icon: 'book' },
    { value: 'evidence', title: 'Evidence', icon: 'search' },
  ]} />)

  const unselected = screen.getByRole('radio', { name: 'Evidence' })
  expect(unselected.classList.contains('border-line-strong')).toBe(true)
  expect(unselected.classList.contains('bg-surface-2')).toBe(true)
  expect(unselected.classList.contains('border-transparent')).toBe(false)
  expect(unselected.classList.contains('bg-transparent')).toBe(false)

  const selected = screen.getByRole('radio', { name: 'Key ideas' })
  expect(selected.classList.contains('bg-selected')).toBe(true)
  expect(selected.classList.contains('bg-surface-2')).toBe(false)
})

test('OutputRow exposes the current progress value and pauses while running', async () => {
  const user = userEvent.setup()
  const onJobAction = vi.fn()
  render(<OutputRow title="Deep dive audio" meta="Ready" icon="play" color="cobalt" job={{ state: 'running', step: 'Writing the script · step 2 of 4', progress: 0.37 }} onJobAction={onJobAction} />)

  expect(screen.getByText('Writing the script · step 2 of 4')).toBeDefined()
  expect(screen.getByRole('progressbar', { name: 'Deep dive audio progress' }).getAttribute('aria-valuenow')).toBe('37')
  await user.click(screen.getByRole('button', { name: 'Pause Deep dive audio' }))
  expect(onJobAction).toHaveBeenCalledWith('pause')
})

test('OutputRow offers Retry when failed and opens a completed output', async () => {
  const user = userEvent.setup()
  const onJobAction = vi.fn()
  const onOpen = vi.fn()
  render(<><OutputRow title="Failed audio" meta="Voicing stopped: the audio engine closed." icon="play" color="cobalt" job={{ state: 'failed' }} onJobAction={onJobAction} /><OutputRow title="Completed audio" meta="8:22 · Explainer · 1 source · 2d ago" icon="play" color="cobalt" job={{ state: 'done' }} onOpen={onOpen} /></>)

  expect(screen.getByText('Voicing stopped: the audio engine closed.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Retry Failed audio' }))
  await user.click(screen.getByRole('button', { name: 'Open Completed audio' }))
  expect(onJobAction).toHaveBeenCalledWith('retry')
  expect(onOpen).toHaveBeenCalledOnce()
})

test('OutputRow shows queued work as busy without a quick action', () => {
  render(<OutputRow title="Queued audio" meta="" icon="play" color="cobalt" job={{ state: 'queued' }} onJobAction={() => {}} />)

  expect(screen.getByRole('group', { name: 'Queued audio' }).getAttribute('aria-busy')).toBe('true')
  expect(screen.getByText('Queued')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Pause Queued audio' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Cancel Queued audio' })).toBeNull()
})
