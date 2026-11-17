import { useEffect, useState } from 'react'
import type { Job, JobState } from '../../shared/jobs'
import { Button, Icon, IconButton, JobList, PanelSection, Progress, QueueButton, type QueueJob } from './components'
import { formatDuration } from './components'
import { summarize, toolForJobType } from './tools'
import { useQueueActions } from './useQueueActions'

function sectionJobs(jobs: Job[], states: JobState[]): Array<QueueJob & { color: ReturnType<typeof toolForJobType>['color']; icon: ReturnType<typeof toolForJobType>['icon'] }> {
  return jobs.filter(job => states.includes(job.state)).map(job => {
    const tool = toolForJobType(job.type)
    return { id: job.id, title: job.title, tool: tool.label, color: tool.color, icon: tool.icon, notebook: job.notebookName, state: job.state as QueueJob['state'], step: job.step, progress: job.progress, error: job.error ?? undefined }
  })
}

function durationBetween(startedAt: string | null, finishedAt: string | null, now: number): number | undefined {
  if (!startedAt) return undefined
  const start = new Date(startedAt).getTime()
  const finish = finishedAt ? new Date(finishedAt).getTime() : now
  if (!Number.isFinite(start) || !Number.isFinite(finish) || finish < start) return undefined
  return Math.floor((finish - start) / 1000)
}

function StepDetails({ job, onRetry }: { job: Job; onRetry: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  const settings = summarize(job.type, job.input)
  useEffect(() => {
    if (job.state !== 'running') return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [job.state])
  return <div className="mt-3 flex min-w-0 flex-col gap-4">
    {job.step && <p className="m-0 text-meta text-ink-muted"><span className="font-medium text-ink">Current item:</span> {job.step}</p>}
    <ol aria-label={`Steps for ${job.title}`} className="m-0 flex list-none flex-col gap-3 p-0">
      {job.stages.map(stage => {
        const seconds = durationBetween(stage.startedAt, stage.finishedAt, now)
        const running = stage.state === 'running'
        const icon = stage.state === 'done' ? 'check-circle' : stage.state === 'failed' ? 'alert-triangle' : running ? 'loader' : stage.state === 'paused' ? 'pause' : 'pending'
        const label = stage.state === 'done' ? 'Done' : stage.state === 'failed' ? 'Failed' : running ? 'Running' : stage.state === 'paused' ? 'Paused' : 'Queued'
        return <li key={stage.name} className="flex min-w-0 items-start gap-3">
          <Icon name={icon} size={18} label={label} className={stage.state === 'failed' ? 'text-danger' : running ? 'text-accent' : 'text-ink-subtle'} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="min-w-0 text-label text-ink">{stage.step}</span>
              {seconds !== undefined && <span className="shrink-0 text-caption text-ink-subtle">{running ? 'Elapsed' : 'Time taken'} · {formatDuration(seconds)}</span>}
            </div>
            {stage.progress != null && <Progress variant="job" value={Math.round(stage.progress * 100)} max={100} label={`${stage.step} progress`} showValue={false} className="gap-0" />}
            {stage.error && <div className="flex min-w-0 flex-wrap items-center gap-2"><p role="alert" className="m-0 min-w-0 flex-1 text-caption text-ink-muted">{stage.error}</p><Button size="sm" variant="tonal" icon="retry" onClick={onRetry}>Retry</Button></div>}
          </div>
        </li>
      })}
    </ol>
    {job.error && !job.stages.some(stage => stage.error === job.error) && <p role="alert" className="m-0 text-caption text-ink-muted">{job.error}</p>}
    {settings.length > 0 && <div className="flex min-w-0 flex-col gap-2">
      <h3 className="m-0 text-label font-medium text-ink">Settings</h3>
      {settings.map(item => <p key={item} className="m-0 break-words text-meta text-ink-muted">{item}</p>)}
    </div>}
  </div>
}

export function QueueManager({ jobs, paused, onPauseQueue, onResumeQueue, onDismissJob, onOpenJob, onBack }: {
  jobs: Job[]; paused: boolean; onPauseQueue: () => void; onResumeQueue: () => void
  onDismissJob: (id: string) => void; onOpenJob: (job: Job) => void; onBack: () => void
}) {
  const [expandedId, setExpandedId] = useState<string>()
  const { onAction, onMove, cancelDialog } = useQueueActions({ jobs, onDismissJob, onOpenJob })
  const rowJobs = (states: JobState[]) => sectionJobs(jobs, states)
  const details = (row: QueueJob) => {
    const job = jobs.find(item => item.id === row.id)
    return job ? <StepDetails job={job} onRetry={() => void onAction(job.id, 'retry')} /> : null
  }
  const rows = (states: JobState[], label: string) => <JobList jobs={rowJobs(states)} label={`${label} Jobs`} onAction={(id, action) => void onAction(id, action)} onMove={(id, index) => void onMove(id, index)} expandedId={expandedId} details={details} onToggleExpanded={row => setExpandedId(current => current === row.id ? undefined : row.id)} />
  return <>
    <header className="app-bar">
      <div className="app-bar-brand flex min-w-0 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={onBack} />
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 truncate">Queue manager</h1>
      </div>
      <div className="app-bar-end"><QueueButton /><Button variant="tonal" size="sm" onClick={paused ? onResumeQueue : onPauseQueue}>{paused ? 'Resume queue' : 'Pause queue'}</Button></div>
    </header>
    <main className="mx-auto flex w-full max-w-content-max flex-col gap-6 px-6 py-8 max-compact:px-4" data-area="queue">
      <PanelSection title="Running">{rows(['running', 'waiting'], 'Running')}</PanelSection>
      <PanelSection title="Queued">{rows(['queued', 'paused'], 'Queued')}</PanelSection>
      <PanelSection title="Finished">{rows(['failed', 'done'], 'Finished')}</PanelSection>
    </main>
    {cancelDialog}
  </>
}
