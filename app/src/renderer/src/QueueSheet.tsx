import { useState } from 'react'
import type { Job, JobState } from '../../shared/jobs'
import { Button, Dialog, IconButton, JobList, PanelSection, Sheet, useToast, type JobAction, type QueueJob } from './components'
import { toolForJobType } from './tools'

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
  const { showToast } = useToast()
  const [cancelJob, setCancelJob] = useState<Job | null>(null)
  const cancelTool = cancelJob ? toolForJobType(cancelJob.type) : undefined
  const performAction = async (id: string, action: JobAction) => {
    const job = jobs.find(item => item.id === id)
    if (!job) return
    if (action === 'cancel') { setCancelJob(job); return }
    if (action === 'open') {
      onOpenJob(job)
      onDismissJob(id)
      return
    }
    if (action === 'remove') {
      await window.citadex.jobs.remove(id)
      showToast({ message: `Removed ${job.title}`, action: 'Undo', onAction: () => {
        void window.citadex.jobs.undoRemove(id)
      } })
      return
    }
    if (action === 'run-next') await window.citadex.jobs.runNext(id)
    else if (action === 'pause' || action === 'resume' || action === 'retry') await window.citadex.jobs[action](id)
  }
  const move = async (id: string, toIndex: number) => {
    await window.citadex.jobs.move(id, toIndex)
  }
  const confirmCancel = async () => {
    if (!cancelJob) return
    await window.citadex.jobs.cancel(cancelJob.id)
    setCancelJob(null)
  }
  const toRows = (states: JobState[]) => sectionJobs(jobs, states).map(job => {
    const tool = toolForJobType(job.tool)
    return { ...job, tool: tool.label, color: tool.color, icon: tool.icon }
  })
  const actions = <>
    <Button variant="tonal" size="sm" onClick={paused ? onResumeQueue : onPauseQueue}>{paused ? 'Resume queue' : 'Pause queue'}</Button>
    <IconButton icon="expand" label="Open Queue manager" size="md" onClick={onExpand} />
  </>

  return <>
    <Sheet title="Queue" side="end" open={open} onClose={() => onOpenChange(false)} headerActions={actions}>
      <PanelSection title="Running"><JobList jobs={toRows(['running', 'waiting'])} label="Running Jobs" onAction={(id, action) => void performAction(id, action)} onMove={(id, index) => void move(id, index)} /></PanelSection>
      <PanelSection title="Queued"><JobList jobs={toRows(['queued', 'paused'])} label="Queued Jobs" onAction={(id, action) => void performAction(id, action)} onMove={(id, index) => void move(id, index)} /></PanelSection>
      <PanelSection title="Finished"><JobList jobs={toRows(['failed', 'done'])} label="Finished Jobs" onAction={(id, action) => void performAction(id, action)} onMove={(id, index) => void move(id, index)} /></PanelSection>
    </Sheet>
    <Dialog open={cancelJob !== null} alert size="sm" title={`Cancel this ${cancelTool?.label ?? 'Job'}?`} onClose={() => setCancelJob(null)} footer={<>
      <Button variant="danger" onClick={() => void confirmCancel()}>Cancel {cancelTool?.label ?? 'Job'}</Button>
      <Button variant="ghost" onClick={() => setCancelJob(null)}>Keep going</Button>
    </>}>
      <p className="m-0 text-body text-ink">Work done so far is discarded.</p>
    </Dialog>
  </>
}
