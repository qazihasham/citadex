import { AppIcon } from './AppIcon'
import { Badge } from './Badge'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { IconButton } from './IconButton'
import { Progress } from './Progress'
import { Spinner } from './Spinner'
import type { StudioToolHue } from './StudioTile'

export type OutputJob =
  | { state: 'queued' }
  | { state: 'running'; step: string; progress?: number }
  | { state: 'waiting'; step: string }
  | { state: 'failed' }
  | { state: 'done' }

type OutputRowProps = {
  title: string
  meta: string
  icon: IconName
  color: StudioToolHue
  playable?: boolean
  onPlay?: () => void
  onOpen?: () => void
  onMenu?: () => void
  pending?: boolean
  job?: OutputJob
  onCancel?: () => void
  onRetry?: () => void
}

export function OutputRow({ title, meta, icon, color, playable = false, onPlay, onOpen, onMenu, pending = false, job, onCancel, onRetry }: OutputRowProps) {
  const activeJob = job?.state === 'running' || job?.state === 'queued' || job?.state === 'waiting'
  const busy = activeJob || pending
  const displayMeta = pending ? 'Generating · usually a few minutes' : job?.state === 'queued' ? 'Queued' : job?.state === 'running' || job?.state === 'waiting' ? job.step : meta

  return <div role="group" aria-label={title} aria-busy={busy || undefined} className={`flex min-h-14 items-center gap-3 rounded-md px-2 py-2 ${busy ? 'output-row-pending' : ''} ${job ? 'min-h-16' : ''} hover:bg-hover`}>
    <AppIcon color={color} size="sm">{job?.state === 'queued' ? <Icon name="pending" size={16} /> : busy ? <Spinner size={16} label="Generating" /> : <Icon name={icon} size={16} />}</AppIcon>
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      {job?.state === 'done' && onOpen ? <button type="button" className="w-fit max-w-full truncate text-left text-label font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={`Open ${title}`} onClick={onOpen}>{title}</button> : <span className={`truncate text-label font-medium ${pending ? 'text-ink-muted' : 'text-ink'}`}>{title}</span>}
      {job?.state === 'failed' && <Badge tone="danger" className="self-start">Failed</Badge>}
      <span aria-live={job?.state === 'running' || job?.state === 'waiting' ? 'polite' : undefined} className={`truncate text-caption ${job && job.state !== 'queued' && job.state !== 'done' ? 'text-ink-muted' : 'text-ink-subtle'}`}>{displayMeta}</span>
      {job?.state === 'running' && job.progress != null && <Progress variant="job" value={Math.round(job.progress * 100)} max={100} label={`${title} progress`} showValue={false} className="gap-0" />}
    </div>
    <div className="flex items-center gap-1">
      {activeJob && <Button variant="ghost" size="sm" aria-label={`Cancel ${title}`} onClick={onCancel}>Cancel</Button>}
      {job?.state === 'failed' && <Button variant="tonal" size="sm" icon="retry" aria-label={`Retry ${title}`} onClick={onRetry}>Retry</Button>}
      {job?.state === 'done' && !onOpen && playable && <IconButton icon="play" label={`Play ${title}`} onClick={onPlay} />}
      {!job && !pending && playable && <IconButton icon="play" label={`Play ${title}`} onClick={onPlay} />}
      {onMenu && <IconButton icon="more" label={`More options for ${title}`} onClick={onMenu} />}
    </div>
  </div>
}
