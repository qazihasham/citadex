import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type Announcements, type DragEndEvent, type DragOverEvent, type DragStartEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { AppIcon } from './AppIcon'
import { Badge } from './Badge'
import { Button } from './Button'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { Progress } from './Progress'
import { TruncatedText } from './TruncatedText'
import type { IconName } from './Icon'
import type { StudioToolHue } from './StudioTile'

export type JobRowState = 'running' | 'waiting' | 'queued' | 'paused' | 'failed' | 'done'
export type QueueJob = { id: string; title: string; tool: string; notebook: string; state: JobRowState; step?: string; progress?: number | null; error?: string | null }
export type JobAction = 'pause' | 'resume' | 'move-up' | 'move-down' | 'run-next' | 'remove' | 'cancel' | 'retry' | 'open'
export type JobRowProps = {
  job: QueueJob
  color: StudioToolHue
  icon: IconName
  onAction: (action: JobAction) => void
  expanded?: boolean
  details?: ReactNode
  onToggleExpanded?: () => void
  moveUpDisabled?: boolean
  moveDownDisabled?: boolean
}

function menuItems(job: QueueJob, onAction: JobRowProps['onAction'], moveUpDisabled: boolean, moveDownDisabled: boolean) {
  const action = (label: string, name: JobAction, disabled?: boolean) => ({ label, disabled, onSelect: () => onAction(name) })
  if (job.state === 'running') return [action('Pause', 'pause'), { type: 'separator' as const }, action('Cancel', 'cancel')]
  if (job.state === 'queued') return [action('Pause', 'pause'), action('Move up', 'move-up', moveUpDisabled), action('Move down', 'move-down', moveDownDisabled), action('Run next', 'run-next'), { type: 'separator' as const }, action('Remove', 'remove')]
  if (job.state === 'paused') return [action('Resume', 'resume'), action('Move up', 'move-up', moveUpDisabled), action('Move down', 'move-down', moveDownDisabled), action('Run next', 'run-next'), { type: 'separator' as const }, action('Remove', 'remove')]
  if (job.state === 'failed') return [action('Retry', 'retry'), { type: 'separator' as const }, action('Remove', 'remove')]
  if (job.state === 'done') return [action('Open', 'open')]
  return [action('Cancel', 'cancel')]
}

function JobRowContent({ job, color, icon, onAction, expanded = false, details, onToggleExpanded, moveUpDisabled = false, moveDownDisabled = false, handle, rowRef, rowStyle, rowClassName = '', dragging = false, instant = false }: JobRowProps & { handle?: ReactNode; rowRef?: (node: HTMLLIElement | null) => void; rowStyle?: CSSProperties; rowClassName?: string; dragging?: boolean; instant?: boolean }) {
  const draggable = job.state === 'queued' || job.state === 'paused'
  const display = job.state === 'running' ? job.step ?? '' : job.state === 'waiting' ? 'Waiting for the chat to finish' : `${job.state === 'paused' ? 'Paused' : job.state === 'done' ? 'Done' : 'Queued'} · ${job.notebook}`
  return <li ref={rowRef} data-reorderable={draggable || undefined} data-dragging={dragging || undefined} data-instant={instant || undefined} className={`job-row group relative grid items-center gap-3 rounded-lg px-3 py-2 transition-colors duration-press ease-standard fine-hover:bg-hover motion-reduce:transition-none ${job.state === 'running' && job.progress != null ? 'min-h-space-10' : 'min-h-control-lg'} ${rowClassName}`} style={rowStyle}>
    {handle ?? (draggable && <IconButton icon="drag" label={`Reorder ${job.title}`} size="xs" className="job-drag-handle cursor-grab text-ink-subtle active:cursor-grabbing" />)}
    <AppIcon icon={icon} color={color} size="sm" />
    <div className="flex min-w-0 flex-1 flex-col">
      {job.state === 'done' ? <button type="button" aria-label={`Open ${job.title}`} className="output-row-open-target w-fit max-w-full bg-transparent p-0 text-left text-label font-medium text-ink focus-visible:focus-ring" onClick={() => onAction('open')}><TruncatedText className="block min-w-0" text={job.title} /></button> : <TruncatedText className="min-w-0 text-label font-medium text-ink" text={job.title} />}
      <div className="flex min-w-0 items-center gap-2">
        {job.state === 'paused' && <Icon name="pause" size={16} className="text-ink-subtle" />}
        {job.state === 'failed' ? <><Badge tone="danger">Failed</Badge><span className="truncate text-caption text-ink-muted">{job.error}</span></> : <span aria-live={job.state === 'running' || job.state === 'waiting' ? 'polite' : undefined} className={`truncate text-caption ${job.state === 'running' || job.state === 'waiting' ? 'text-ink-muted' : 'text-ink-subtle'}`}>{display}</span>}
      </div>
      {job.state === 'running' && job.progress != null && <Progress variant="job" value={Math.round(job.progress * 100)} max={100} label={`${job.title} progress`} showValue={false} className="gap-0" />}
      {expanded && details}
    </div>
    <div className="relative -mr-2 flex shrink-0 items-center gap-1">
      {onToggleExpanded && <IconButton icon={expanded ? 'chevron-up' : 'chevron-down'} label={`${expanded ? 'Hide' : 'Show'} details for ${job.title}`} size="xs" aria-expanded={expanded} onClick={onToggleExpanded} />}
      {job.state === 'running' && <IconButton icon="pause" label={`Pause ${job.title}`} size="xs" onClick={() => onAction('pause')} />}
      {job.state === 'paused' && <IconButton icon="play" label={`Resume ${job.title}`} size="xs" onClick={() => onAction('resume')} />}
      {job.state === 'failed' && <Button variant="tonal" size="sm" icon="retry" aria-label={`Retry ${job.title}`} onClick={() => onAction('retry')}>Retry</Button>}
      <Menu label={`More options for ${job.title}`} trigger={<IconButton icon="more" label="More options" context={job.title} size="xs" />} align="end" items={menuItems(job, onAction, moveUpDisabled, moveDownDisabled)} />
    </div>
  </li>
}

export function JobRow(props: JobRowProps) { return <JobRowContent {...props} /> }

type JobListProps = {
  jobs: Array<QueueJob & { color: StudioToolHue; icon: IconName }>
  label: string
  onAction: (id: string, action: JobAction) => void
  /** Zero-based position among queued and paused Jobs. */
  onMove: (id: string, toIndex: number) => void
  expandedId?: string
  details?: (job: QueueJob) => ReactNode
  onToggleExpanded?: (job: QueueJob) => void
}

function isDraggable(job: QueueJob) { return job.state === 'queued' || job.state === 'paused' }

function SortableJobRow({ job, keyboardActive, keyboardSorting, instant, dropPosition, onHandleKeyDown, ...rowProps }: JobRowProps & { keyboardActive: boolean; keyboardSorting: boolean; instant: boolean; dropPosition?: 'before' | 'after'; onHandleKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void }) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } = useSortable({ id: job.id, disabled: keyboardSorting, transition: null, animateLayoutChanges: () => !instant })
  const style: CSSProperties = { transform: instant ? undefined : CSS.Translate.toString(transform), transition: transition ? 'none' : undefined }
  const handle = <IconButton ref={setActivatorNodeRef} {...attributes} {...listeners} aria-disabled={false} pressed={keyboardActive} onKeyDown={event => {
    onHandleKeyDown(event)
    if (!event.defaultPrevented) listeners?.onKeyDown?.(event)
  }} icon="drag" label={`Reorder ${job.title}`} size="xs" className={`job-drag-handle cursor-grab text-ink-subtle active:cursor-grabbing ${isDragging ? 'cursor-grabbing' : ''}`} />
  return <JobRowContent {...rowProps} job={job} handle={handle} rowRef={setNodeRef} rowStyle={style} dragging={isDragging} instant={instant} rowClassName={`job-sortable ${isDragging ? 'bg-surface-2 shadow-pop' : ''} ${dropPosition === 'before' ? 'job-drop-before' : dropPosition === 'after' ? 'job-drop-after' : ''}`} />
}

// dnd-kit's live region is assertive; both input methods use the polite region below.
const silentAnnouncements: Announcements = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
}

export function JobList({ jobs, label, onAction, onMove, expandedId, details, onToggleExpanded }: JobListProps) {
  const sensors = useSensors(useSensor(PointerSensor))
  const draggableIds = useMemo(() => jobs.filter(isDraggable).map(job => job.id), [jobs])
  const [keyboardLift, setKeyboardLift] = useState<{ id: string; originalOrder: string[]; previewOrder: string[] } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [instant, setInstant] = useState(false)
  const [pointerDrag, setPointerDrag] = useState<{ id: string; overId: string | null } | null>(null)
  const pointerPosition = useRef<number | null>(null)
  const previewIds = keyboardLift?.previewOrder ?? draggableIds
  const jobsById = new Map(jobs.map(job => [job.id, job]))
  let previewIndex = 0
  const previewJobs = jobs.map(job => isDraggable(job) ? jobsById.get(previewIds[previewIndex++]) ?? job : job)

  const handleKeyboardKey = (id: string, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ' || event.code === 'Space' || event.key === 'Enter') {
      event.preventDefault()
      if (keyboardLift?.id === id) {
        const index = keyboardLift.previewOrder.indexOf(id)
        if (index !== keyboardLift.originalOrder.indexOf(id)) onMove(id, index)
        setAnnouncement(`Dropped ${jobsById.get(id)?.title ?? ''} at position ${index + 1} of ${draggableIds.length}`)
        setKeyboardLift(null)
      } else if (!keyboardLift) {
        const index = draggableIds.indexOf(id)
        if (index >= 0) {
          setInstant(true)
          setKeyboardLift({ id, originalOrder: draggableIds, previewOrder: draggableIds })
          setAnnouncement(`Lifted ${jobsById.get(id)?.title ?? ''}, position ${index + 1} of ${draggableIds.length}`)
        }
      }
      return
    }
    if (!keyboardLift || keyboardLift.id !== id) return
    if (event.key === 'Escape') {
      event.preventDefault()
      setAnnouncement(`Cancelled; ${jobsById.get(id)?.title ?? ''} is back at position ${keyboardLift.originalOrder.indexOf(id) + 1}`)
      setKeyboardLift(null)
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const delta = event.key === 'ArrowUp' ? -1 : 1
      const fromIndex = keyboardLift.previewOrder.indexOf(id)
      const toIndex = Math.min(draggableIds.length - 1, Math.max(0, fromIndex + delta))
      if (toIndex !== fromIndex) {
        setKeyboardLift({ ...keyboardLift, previewOrder: arrayMove(keyboardLift.previewOrder, fromIndex, toIndex) })
        setAnnouncement(`Moved to position ${toIndex + 1} of ${draggableIds.length}`)
      }
    }
  }
  const handleAction = (job: QueueJob, action: JobAction) => {
    const index = draggableIds.indexOf(job.id)
    if (action === 'move-up' || action === 'move-down' || action === 'run-next') setInstant(false)
    if (action === 'move-up') { if (index > 0) onMove(job.id, index - 1); return }
    if (action === 'move-down') { if (index >= 0 && index < draggableIds.length - 1) onMove(job.id, index + 1); return }
    if (action === 'run-next') { if (index >= 0) onMove(job.id, 0); return }
    onAction(job.id, action)
  }
  const handleDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id)
    const index = draggableIds.indexOf(id)
    setInstant(false)
    pointerPosition.current = index
    setPointerDrag({ id, overId: id })
    setAnnouncement(`Lifted ${jobsById.get(id)?.title ?? ''}, position ${index + 1} of ${draggableIds.length}`)
  }
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    const index = over ? draggableIds.indexOf(String(over.id)) : -1
    setPointerDrag({ id: String(active.id), overId: index >= 0 && over ? String(over.id) : null })
    if (index >= 0 && index !== pointerPosition.current) {
      pointerPosition.current = index
      setAnnouncement(`Moved to position ${index + 1} of ${draggableIds.length}`)
    }
  }
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setPointerDrag(null)
    pointerPosition.current = null
    const from = draggableIds.indexOf(String(active.id))
    const target = over ? draggableIds.indexOf(String(over.id)) : -1
    if (from >= 0 && target >= 0 && from !== target) onMove(String(active.id), target)
    setAnnouncement(target >= 0 ? `Dropped ${jobsById.get(String(active.id))?.title ?? ''} at position ${target + 1} of ${draggableIds.length}` : `Cancelled; ${jobsById.get(String(active.id))?.title ?? ''} is back at position ${from + 1}`)
  }
  return <>
    <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
    <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ announcements: silentAnnouncements, screenReaderInstructions: { draggable: 'To pick up a sortable Job, press Space or Enter. While dragging, use the up and down arrow keys to move the Job. Press Space or Enter again to drop, or Escape to cancel.' } }} onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd} onDragCancel={({ active }) => {
      setPointerDrag(null)
      pointerPosition.current = null
      setAnnouncement(`Cancelled; ${jobsById.get(String(active.id))?.title ?? ''} is back at position ${draggableIds.indexOf(String(active.id)) + 1}`)
    }}>
      <SortableContext items={previewIds} strategy={verticalListSortingStrategy}>
        <ul aria-label={label} className="m-0 flex list-none flex-col p-0">
          {previewJobs.map(job => {
            const rowProps: JobRowProps = { job, color: job.color, icon: job.icon, onAction: action => handleAction(job, action), expanded: job.id === expandedId, details: details?.(job), onToggleExpanded: onToggleExpanded ? () => onToggleExpanded(job) : undefined, moveUpDisabled: previewIds.indexOf(job.id) === 0, moveDownDisabled: previewIds.indexOf(job.id) === previewIds.length - 1 }
            const dropPosition = pointerDrag?.overId === job.id && pointerDrag.id !== job.id ? draggableIds.indexOf(job.id) > draggableIds.indexOf(pointerDrag.id) ? 'after' : 'before' : undefined
            return isDraggable(job) ? <SortableJobRow key={job.id} {...rowProps} keyboardActive={keyboardLift?.id === job.id} keyboardSorting={keyboardLift != null} instant={instant} dropPosition={dropPosition} onHandleKeyDown={event => handleKeyboardKey(job.id, event)} /> : <JobRow key={job.id} {...rowProps} />
          })}
        </ul>
      </SortableContext>
    </DndContext>
  </>
}
