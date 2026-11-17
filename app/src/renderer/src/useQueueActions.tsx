import { useState } from 'react'
import type { Job } from '../../shared/jobs'
import { Button, Dialog, useToast, type JobAction } from './components'
import { toolForJobType } from './tools'

export function useQueueActions({ jobs, onDismissJob, onOpenJob }: {
  jobs: Job[]
  onDismissJob: (id: string) => void
  onOpenJob: (job: Job) => void
}) {
  const { showToast } = useToast()
  const [cancelJob, setCancelJob] = useState<Job | null>(null)
  const cancelTool = cancelJob ? toolForJobType(cancelJob.type) : undefined

  const failure = (action: string) => showToast({ message: `Could not ${action} this job. Try again.`, tone: 'danger' })

  const onAction = async (id: string, action: JobAction) => {
    const job = jobs.find(item => item.id === id)
    if (!job) return
    if (action === 'cancel') { setCancelJob(job); return }
    if (action === 'open') {
      onOpenJob(job)
      onDismissJob(id)
      return
    }
    try {
      if (action === 'remove') {
        await window.citadex.jobs.remove(id)
        showToast({ message: `Removed ${job.title}`, action: 'Undo', onAction: () => { void window.citadex.jobs.undoRemove(id) } })
        return
      }
      if (action === 'run-next') await window.citadex.jobs.runNext(id)
      else if (action === 'pause' || action === 'resume' || action === 'retry') await window.citadex.jobs[action](id)
    } catch { failure(action === 'run-next' ? 'run' : action) }
  }

  const onMove = async (id: string, toIndex: number) => { await window.citadex.jobs.move(id, toIndex) }
  const confirmCancel = async () => {
    if (!cancelJob) return
    const id = cancelJob.id
    setCancelJob(null)
    try { await window.citadex.jobs.cancel(id) } catch { failure('cancel') }
  }

  const cancelDialog = <Dialog open={cancelJob !== null} alert size="sm" title={`Cancel this ${cancelTool?.label ?? 'Job'}?`} onClose={() => setCancelJob(null)} footer={<>
    <Button variant="danger" onClick={() => void confirmCancel()}>Cancel {cancelTool?.label ?? 'Job'}</Button>
    <Button variant="ghost" onClick={() => setCancelJob(null)}>Keep going</Button>
  </>}>
    <p className="m-0 text-body text-ink">Work done so far is discarded.</p>
  </Dialog>

  return { onAction, onMove, cancelDialog }
}
