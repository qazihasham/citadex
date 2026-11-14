import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Job, QueueState } from '../../shared/jobs'

export function useQueue() {
  const [jobsById, setJobsById] = useState(() => new Map<string, Job>())
  const [paused, setPaused] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let active = true
    const changedIds = new Set<string>()
    let queueChanged = false
    const unsubscribeQueue = window.citadex.jobs.onQueueChange((state: QueueState) => {
      queueChanged = true
      setPaused(state.paused)
    })
    const unsubscribeJob = window.citadex.jobs.onStateChange(job => {
      changedIds.add(job.id)
      setJobsById(current => {
        const next = new Map(current)
        if (job.removed || job.state === 'cancelled') next.delete(job.id)
        else next.set(job.id, job)
        return next
      })
    })
    void Promise.all([window.citadex.jobs.listAll(), window.citadex.jobs.queueState()]).then(([all, state]) => {
      if (!active) return
      setJobsById(current => {
        const next = new Map(current)
        for (const job of all) {
          if (!changedIds.has(job.id) && !job.removed && job.state !== 'cancelled' && job.state !== 'done') next.set(job.id, job)
        }
        return next
      })
      if (!queueChanged) setPaused(state.paused)
    })
    return () => { active = false; unsubscribeQueue(); unsubscribeJob() }
  }, [])

  const jobs = useMemo(() => [...jobsById.values()].sort((a, b) => a.queueOrder - b.queueOrder), [jobsById])
  const count = useMemo(() => jobs.filter(job => ['running', 'waiting', 'queued', 'paused'].includes(job.state)).length, [jobs])
  const dismissJob = useCallback((id: string) => {
    setJobsById(current => {
      const next = new Map(current)
      next.delete(id)
      return next
    })
  }, [])
  return { jobs, dismissJob, paused, open, setOpen, count }
}
