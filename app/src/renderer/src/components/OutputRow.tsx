import type { ReactNode } from 'react'
import { AppIcon } from './AppIcon'
import { Badge } from './Badge'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { IconButton } from './IconButton'
import { Menu, type MenuItem } from './Menu'
import { Progress } from './Progress'
import { Spinner } from './Spinner'
import { TruncatedText } from './TruncatedText'
import type { StudioToolHue } from './StudioTile'

export type OutputJobAction = 'pause' | 'resume' | 'cancel' | 'remove' | 'retry'

export type OutputJob =
  | { state: 'queued' }
  | { state: 'paused' }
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
  actions?: ReactNode
  pending?: boolean
  job?: OutputJob
  onJobAction?: (action: OutputJobAction) => void
}

export function OutputRow({ title, meta, icon, color, playable = false, onPlay, onOpen, onMenu, actions, pending = false, job, onJobAction }: OutputRowProps) {
  const activeJob = job?.state === 'running' || job?.state === 'queued' || job?.state === 'waiting'
  const busy = activeJob || pending
  const displayMeta = pending ? 'Generating · usually a few minutes' : job?.state === 'queued' ? 'Queued' : job?.state === 'running' || job?.state === 'waiting' ? job.step : meta

  const act = (label: string, action: OutputJobAction) => ({ label, onSelect: () => onJobAction?.(action) })
  const separator: MenuItem = { type: 'separator' }
  const jobMenu: MenuItem[] | undefined = job?.state === 'queued' ? [act('Pause', 'pause'), separator, act('Remove', 'remove')]
    : job?.state === 'running' || job?.state === 'waiting' ? [act('Pause', 'pause'), separator, act('Cancel', 'cancel')]
    : job?.state === 'paused' ? [act('Resume', 'resume'), separator, act('Remove', 'remove')]
    : job?.state === 'failed' ? [act('Retry', 'retry'), separator, act('Remove', 'remove')]
    : undefined

  return <div role="group" aria-label={title} aria-busy={busy || undefined} className={`output-row-grid relative grid min-h-12 items-center gap-3 rounded-md px-3 py-1 ${busy ? 'output-row-pending' : ''} ${busy || job?.state === 'failed' ? 'min-h-16' : ''} fine-hover:bg-hover`}>
    <AppIcon color={color} size="sm">{busy && job?.state !== 'queued' ? <Spinner size={16} label="Generating" /> : <Icon name={icon} size={16} />}</AppIcon>
    <div className="flex min-w-0 flex-col">
      {job?.state === 'done' && onOpen ? <button type="button" className="output-row-open-target w-fit max-w-full text-left text-label font-medium text-ink focus-visible:focus-ring" aria-label={`Open ${title}`} onClick={onOpen}><TruncatedText className="block min-w-0" text={title} /></button> : <TruncatedText className={`min-w-0 text-label font-medium ${pending ? 'text-ink-muted' : 'text-ink'}`} text={title} />}
      {job?.state === 'failed' && <Badge tone="danger" className="self-start">Failed</Badge>}
      {job?.state === 'paused' ? <div className="flex min-w-0 items-center gap-2"><Icon name="pause" size={16} className="text-ink-subtle" /><span className="truncate text-caption text-ink-subtle">Paused</span></div>
        : <span aria-live={job?.state === 'running' || job?.state === 'waiting' ? 'polite' : undefined} className={`truncate text-caption ${job && job.state !== 'queued' && job.state !== 'done' ? 'text-ink-muted' : 'text-ink-subtle'}`}>{displayMeta}</span>}
      {job?.state === 'running' && job.progress != null && <Progress variant="job" value={Math.round(job.progress * 100)} max={100} label={`${title} progress`} showValue={false} className="gap-0" />}
    </div>
    <div className="relative flex items-center gap-1">
      {(job?.state === 'running' || job?.state === 'waiting') && <IconButton icon="pause" label="Pause" aria-label={`Pause ${title}`} size="xs" onClick={() => onJobAction?.('pause')} />}
      {job?.state === 'paused' && <IconButton icon="play" label="Resume" aria-label={`Resume ${title}`} size="xs" onClick={() => onJobAction?.('resume')} />}
      {job?.state === 'failed' && <Button variant="tonal" size="sm" icon="retry" aria-label={`Retry ${title}`} onClick={() => onJobAction?.('retry')}>Retry</Button>}
      {job?.state === 'done' && !onOpen && playable && <IconButton icon="play" label={`Play ${title}`} onClick={onPlay} />}
      {!job && !pending && playable && <IconButton icon="play" label={`Play ${title}`} onClick={onPlay} />}
      {actions}
      {jobMenu && <Menu label={`More options for ${title}`} trigger={<IconButton icon="more" label="More options" context={title} size="xs" />} align="end" items={jobMenu} />}
      {onMenu && <IconButton icon="more" label="More options" context={title} size="xs" onClick={onMenu} />}
    </div>
  </div>
}
