import type { ReactNode } from 'react'
import { Badge } from './Badge'
import { Checkbox } from './Checkbox'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { IconButton } from './IconButton'
import { Spinner } from './Spinner'
import { Tooltip } from './Tooltip'
import { TruncatedText } from './TruncatedText'

type SourceStatus = 'queued' | 'reading' | 'indexing' | 'ready' | 'failed'
type SourceRowProps = {
  name: string
  icon: 'doc' | 'slides' | 'spreadsheet'
  checked?: boolean
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
  status?: SourceStatus
  progress?: { current: number; total: number }
  enriching?: { step: string | null; done: number | null; total: number | null }
  enrichmentQueued?: boolean
  error?: string
  onRetry?: () => void
  disabledReason?: string
  notebookOnly?: boolean
  yourNote?: boolean
  path?: string
  changedOnDisk?: boolean
  possibleDuplicate?: boolean
  onCompareDuplicate?: () => void
  missingOnDisk?: boolean
  onOpen?: () => void
  actions?: ReactNode
}

export function SourceRow({ name, icon, checked, defaultChecked = true, onChange, status = 'ready', progress, enriching, enrichmentQueued = false, error, onRetry, disabledReason, notebookOnly = false, yourNote = false, path, changedOnDisk = false, possibleDuplicate = false, onCompareDuplicate, missingOnDisk = false, onOpen, actions }: SourceRowProps) {
  const busy = status === 'queued' || status === 'reading' || status === 'indexing'
  const failed = status === 'failed'
  const isDisabled = status !== 'ready' || Boolean(disabledReason)
  const reason = failed ? 'Import failed' : disabledReason ?? (status === 'queued' ? 'Queued' : status === 'reading' ? 'Reading in progress' : status === 'indexing' ? 'Indexing in progress' : undefined)
  const pages = icon === 'slides' ? 'slides' : icon === 'spreadsheet' ? 'sheets' : 'pages'
  const missing = notebookOnly && missingOnDisk
  const enrichmentProgress = enriching
    ? enriching.step
      ? enriching.done != null && enriching.total != null ? `Enriching · ${enriching.step} ${enriching.done} of ${enriching.total}` : `Enriching · ${enriching.step}`
      : 'Enriching'
    : undefined
  const meta = missing ? 'File not found' : status === 'failed' ? error ?? 'The Source could not be read.' : status === 'queued' ? 'Queued' : status === 'reading' ? (progress ? `Reading · ${progress.current} of ${progress.total} ${pages}` : 'Reading') : status === 'indexing' ? 'Indexing' : disabledReason ?? (status === 'ready' && enriching ? enrichmentProgress : status === 'ready' && enrichmentQueued ? 'Waiting to enrich' : undefined)
  const isEnriching = status === 'ready' && Boolean(enriching) && !missing
  const badge = missing ? null : failed ? <Badge tone="danger">Failed</Badge> : notebookOnly && changedOnDisk ? <Badge tone="warning">Changed on disk</Badge> : !notebookOnly && possibleDuplicate
    ? onCompareDuplicate
      ? <button type="button" aria-label="Compare possible duplicate" className="rounded-pill focus-visible:focus-ring" onClick={onCompareDuplicate}><Badge tone="warning">Possible duplicate</Badge></button>
      : <Badge tone="warning">Possible duplicate</Badge>
    : null
  const notebookOnlyLabel = `Notebook-only · read from ${path ?? ''}, not in your Library`
  const fileIcon: IconName = status === 'reading' || status === 'indexing' ? 'loader' : icon
  const isPickList = Boolean(onChange) && !onOpen
  const selected = checked ?? defaultChecked
  return <div role="group" aria-label={name} aria-busy={busy ? 'true' : undefined} onClick={event => { if (isPickList && !isDisabled && !(event.target as HTMLElement).closest('button')) onChange?.(!selected) }} className={`source-row-grid grid min-h-11 items-center gap-3 rounded-md px-3 py-2 ${meta || badge ? 'min-h-14' : ''} fine-hover:bg-hover ${isPickList && !isDisabled ? 'cursor-pointer' : ''}`}>
    {status === 'reading' || status === 'indexing' ? <span className="grid size-5 place-items-center"><Spinner size={16} label={status === 'reading' ? 'Reading source' : 'Indexing source'} /></span> : <Icon name={fileIcon} size={20} className={failed || status === 'queued' ? 'text-ink-subtle' : 'text-ink-muted'} />}
    <div className="flex min-w-0 flex-col justify-center">
      <div className="flex min-w-0 items-center gap-1">
        {onOpen ? <button type="button" onClick={onOpen} className="block min-w-0 rounded-sm text-left text-label font-medium text-ink fine-hover:underline focus-visible:focus-ring"><TruncatedText className="block min-w-0" text={name} /></button> : <TruncatedText className="min-w-0 text-label font-medium text-ink" text={name} />}
        {yourNote && <Tooltip label="Your note"><span className="shrink-0"><Icon name="note" size={16} label="Your note" className="text-ink-muted" /></span></Tooltip>}
        {notebookOnly && <Tooltip label={notebookOnlyLabel}><span role="img" aria-label={notebookOnlyLabel} className="shrink-0"><Icon name="notebook-only" size={16} className="text-ink-muted" /></span></Tooltip>}
      </div>
      {(meta || badge) && <p className={`m-0 flex min-w-0 items-center gap-2 text-caption text-ink-subtle ${failed ? 'text-ink-muted' : ''}`}>{badge}{meta && (isEnriching ? <Tooltip label="You can use this Source now. Adding equations, tables and figure descriptions."><span tabIndex={0} className="min-w-0 truncate rounded-sm focus-visible:focus-ring">{meta}</span></Tooltip> : <span className="min-w-0 truncate">{meta}</span>)}</p>}
    </div>
    <div className="source-row-controls flex items-center gap-2">
      {actions}
      {failed && <IconButton icon="retry" label={`Retry ${name}`} onClick={onRetry} />}
      {isEnriching && <Spinner size={16} label="Enriching" />}
      {reason ? <Tooltip label={reason}><span tabIndex={0} className="inline-flex rounded-md focus-visible:focus-ring"><Checkbox className="w-11 justify-center px-0" aria-label={`Include ${name}`} checked={checked} defaultChecked={defaultChecked} onChange={onChange} disabled={isDisabled} /></span></Tooltip> : <Checkbox className="w-11 justify-center px-0" aria-label={`Include ${name}`} checked={checked} defaultChecked={defaultChecked} onChange={onChange} disabled={isDisabled} />}
    </div>
  </div>
}
