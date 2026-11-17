import type { Job, JobState } from '../../shared/jobs'
import { Button, IconButton, JobList, PanelSection, QUEUE_SHEET_ID, Sheet, type QueueJob } from './components'
import { toolForJobType } from './tools'
import { useQueueActions } from './useQueueActions'

function sectionJobs(jobs: Job[], states: JobState[]): QueueJob[] {
  return jobs.filter(job => states.includes(job.state)).map(job => ({
    id: job.id, title: job.title, tool: job.type, notebook: job.notebookName,
    state: job.state as QueueJob['state'], step: job.step, progress: job.progress, error: job.error ?? undefined,
  }))
}

export function QueueSheet({ jobs, paused, open, onOpenChange, onPauseQueue, onResumeQueue, onDismissJob, onExpand, onOpenJob }: {
  jobs: Job[]; paused: boolean; open: boolean; onOpenChange: (open: boolean) => void; onPauseQueue: () => void; onResumeQueue: () => void
  onDismissJob: (id: string) => void; onExpand: () => void; onOpenJob: (job: Job) => void
}) {
  const { onAction, onMove, cancelDialog } = useQueueActions({ jobs, onDismissJob, onOpenJob })
  const toRows = (states: JobState[]) => sectionJobs(jobs, states).map(job => {
    const tool = toolForJobType(job.tool)
    return { ...job, tool: tool.label, color: tool.color, icon: tool.icon }
  })
  const actions = <>
    <Button variant="tonal" size="sm" onClick={paused ? onResumeQueue : onPauseQueue}>{paused ? 'Resume queue' : 'Pause queue'}</Button>
    <IconButton icon="expand" label="Open Queue manager" size="md" onClick={onExpand} />
  </>

  return <>
    <Sheet id={QUEUE_SHEET_ID} title="Queue" side="end" open={open} onClose={() => onOpenChange(false)} headerActions={actions}>
      <PanelSection title="Running"><JobList jobs={toRows(['running', 'waiting'])} label="Running Jobs" onAction={(id, action) => void onAction(id, action)} onMove={(id, index) => void onMove(id, index)} /></PanelSection>
      <PanelSection title="Queued"><JobList jobs={toRows(['queued', 'paused'])} label="Queued Jobs" onAction={(id, action) => void onAction(id, action)} onMove={(id, index) => void onMove(id, index)} /></PanelSection>
      <PanelSection title="Finished"><JobList jobs={toRows(['failed', 'done'])} label="Finished Jobs" onAction={(id, action) => void onAction(id, action)} onMove={(id, index) => void onMove(id, index)} /></PanelSection>
    </Sheet>
    {cancelDialog}
  </>
}
