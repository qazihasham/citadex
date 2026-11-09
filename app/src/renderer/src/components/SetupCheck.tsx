import { Badge } from './Badge'
import { Button } from './Button'
import { Icon } from './Icon'
import { Spinner } from './Spinner'

export type SetupCheckStatus = 'waiting' | 'running' | 'passed' | 'failed'
export type SetupCheckProps = {
  title: string
  status: SetupCheckStatus
  detail: string
  fix?: string
  action?: { label: string; onClick: () => void }
}

export function SetupCheck({ title, status, detail, fix, action }: SetupCheckProps) {
  const statusIcon = status === 'waiting'
    ? <Icon name="pending" size={20} className="text-ink-subtle" />
    : status === 'running'
      ? <Spinner size={16} label="Checking" />
      : status === 'passed'
        ? <Icon name="check-circle" size={20} className="text-ink-muted" />
        : <Icon name="x-circle" size={20} className="text-ink-muted" />
  const statusLabel = status === 'waiting'
    ? <span className="text-caption text-ink-subtle">Waiting</span>
    : status === 'running'
      ? <span className="text-caption text-ink-muted">Checking</span>
      : status === 'passed'
        ? <span className="text-caption text-ink-muted">Passed</span>
        : <Badge tone="danger">Failed</Badge>

  return <li role="listitem" aria-busy={status === 'running' ? 'true' : undefined} className="source-row-grid grid min-h-16 items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
    <span className="grid size-5 place-items-center" aria-hidden="true">{statusIcon}</span>
    <div className="min-w-0">
      <p className="m-0 text-label font-medium text-ink">{title}</p>
      <p className="m-0 truncate text-caption text-ink-subtle" title={detail}>{detail}</p>
    </div>
    <span className="flex items-center gap-2">{statusLabel}</span>
    {status === 'failed' && (fix || action) && <div className="col-start-2 col-span-2 pt-2">
      {fix && <p className="m-0 whitespace-pre-line text-body text-ink">{fix}</p>}
      {action && <div className="mt-3"><Button variant="tonal" size="md" onClick={action.onClick}>{action.label}</Button></div>}
    </div>}
  </li>
}
