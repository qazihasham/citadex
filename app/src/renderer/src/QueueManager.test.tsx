// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { Job } from '../../shared/jobs'
import { ToastProvider } from './components'
import { renderWithTooltipProvider as render } from './components/test-utils'
import { QueueManager } from './QueueManager'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const job: Job = {
  id: 'job-1', notebookId: 'notebook-1', notebookName: 'Research', queueOrder: 0, removed: false,
  type: 'deep-dive', title: 'Methods overview', input: { minutes: 10, lineUp: { hosts: [{ slot: 1, voiceId: 'david', roleId: 'lead' }] }, focus: 'Compare the methods' },
  state: 'running', error: null, currentStage: 'illustrations', step: 'Illustration 4 of 9', stageIndex: 1, stageCount: 2, progress: 0.4,
  stages: [
    { name: 'script', step: 'Write script', state: 'done', progress: 1, outputPath: null, error: null, startedAt: '2026-11-14T08:00:00.000Z', finishedAt: '2026-11-14T08:01:05.000Z' },
    { name: 'illustrations', step: 'Draw illustrations', state: 'running', progress: 0.4, outputPath: null, error: null, startedAt: '2026-11-14T08:01:05.000Z', finishedAt: null },
  ],
}

test('Queue manager shows live Jobs and expanded step times, current item and settings', async () => {
  vi.setSystemTime(new Date('2026-11-14T08:01:35.000Z'))
  const user = userEvent.setup()
  render(<ToastProvider><QueueManager jobs={[job]} paused={false} onPauseQueue={vi.fn()} onResumeQueue={vi.fn()} onDismissJob={vi.fn()} onOpenJob={vi.fn()} onBack={vi.fn()} /></ToastProvider>)

  expect(screen.getByRole('heading', { name: 'Queue manager' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Running' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Show details for Methods overview' }))

  expect(screen.getByText('Write script')).toBeTruthy()
  expect(screen.getByText('Time taken · 1:05')).toBeTruthy()
  expect(screen.getByText('Elapsed · 0:30')).toBeTruthy()
  expect(screen.getByText('Current item:').parentElement?.textContent).toContain('Illustration 4 of 9')
  expect(screen.getByText('Length: 10 minutes')).toBeTruthy()
  expect(screen.getByText('Line-up: Host 1 (David, Lead)')).toBeTruthy()
  expect(screen.getByText('Focus: Compare the methods')).toBeTruthy()
})

test('Queue manager shares Sheet actions for queue controls, Job actions, reorder and Undo', async () => {
  const user = userEvent.setup()
  const api = {
    pauseQueue: vi.fn(async () => {}), resumeQueue: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}), retry: vi.fn(async () => {}), move: vi.fn(async () => job), runNext: vi.fn(async () => job),
    remove: vi.fn(async () => {}), undoRemove: vi.fn(async () => job),
  }
  vi.stubGlobal('citadex', { jobs: api })
  const queued = { ...job, id: 'queued-1', title: 'Queued overview', state: 'queued' as const, step: '', progress: null }
  const queuedSecond = { ...queued, id: 'queued-2', title: 'Second overview', queueOrder: 1 }
  render(<ToastProvider><QueueManager jobs={[job, queued, queuedSecond]} paused={false} onPauseQueue={() => void api.pauseQueue()} onResumeQueue={() => void api.resumeQueue()} onDismissJob={vi.fn()} onOpenJob={vi.fn()} onBack={vi.fn()} /></ToastProvider>)

  await user.click(screen.getByRole('button', { name: 'Pause queue' }))
  expect(api.pauseQueue).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('button', { name: 'More options for Methods overview' }))
  await user.click(screen.getByRole('menuitem', { name: 'Cancel' }))
  expect(await screen.findByRole('alertdialog', { name: 'Cancel this Deep Dive Audio?' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Cancel Deep Dive Audio' }))
  expect(api.cancel).toHaveBeenCalledWith('job-1')

  const handle = screen.getByRole('button', { name: 'Reorder Queued overview' })
  handle.focus()
  await user.keyboard('[Space]{ArrowDown}[Space]')
  expect(api.move).toHaveBeenCalledWith('queued-1', 1)

  await user.click(screen.getByRole('button', { name: 'More options for Queued overview' }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove' }))
  expect(api.remove).toHaveBeenCalledWith('queued-1')
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(api.undoRemove).toHaveBeenCalledWith('queued-1')
})

test('step and Job errors show as danger Alerts, and a failed step keeps its Retry button', async () => {
  const user = userEvent.setup()
  const retry = vi.fn(async () => job)
  vi.stubGlobal('citadex', { jobs: { retry } })
  const failed: Job = { ...job, state: 'failed', error: 'The audio engine closed.', stages: [
    { ...job.stages[0] },
    { ...job.stages[1], state: 'failed', error: 'Voicing stopped: the audio engine closed.', finishedAt: '2026-11-14T08:02:00.000Z' },
  ] }
  render(<ToastProvider><QueueManager jobs={[failed]} paused={false} onPauseQueue={vi.fn()} onResumeQueue={vi.fn()} onDismissJob={vi.fn()} onOpenJob={vi.fn()} onBack={vi.fn()} /></ToastProvider>)
  await user.click(screen.getByRole('button', { name: 'Show details for Methods overview' }))
  const alerts = screen.getAllByRole('alert')
  expect(alerts.length).toBeGreaterThanOrEqual(1)
  for (const alert of alerts) expect(alert.className).toContain('border-danger')
  const stepAlert = alerts.find(alert => alert.textContent?.includes('Voicing stopped: the audio engine closed.'))!
  expect(stepAlert).toBeDefined()
  await user.click(within(stepAlert).getByRole('button', { name: 'Retry' }))
  await waitFor(() => expect(retry).toHaveBeenCalledWith('job-1'))
})

test('a Job error that no step carries shows as a danger Alert', async () => {
  const user = userEvent.setup()
  const failed: Job = { ...job, state: 'failed', error: 'The Queue stopped before this Job started.' }
  render(<ToastProvider><QueueManager jobs={[failed]} paused={false} onPauseQueue={vi.fn()} onResumeQueue={vi.fn()} onDismissJob={vi.fn()} onOpenJob={vi.fn()} onBack={vi.fn()} /></ToastProvider>)
  await user.click(screen.getByRole('button', { name: 'Show details for Methods overview' }))
  const alert = screen.getByRole('alert')
  expect(alert.className).toContain('border-danger')
  expect(alert.textContent).toContain('The Queue stopped before this Job started.')
})
