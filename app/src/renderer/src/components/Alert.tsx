import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

type AlertTone = 'info' | 'success' | 'warning' | 'danger'
type AlertProps = { tone: AlertTone; title: string; children: ReactNode; action?: ReactNode; onDismiss?: () => void }

const toneStyles: Record<AlertTone, string> = {
  info: 'border-line bg-info-soft text-accent',
  success: 'border-success bg-success-soft text-success',
  warning: 'border-warning bg-warning-soft text-warning',
  danger: 'border-danger bg-danger-soft text-danger',
}
const toneIcons: Record<AlertTone, IconName> = { info: 'book', success: 'check', warning: 'alert-triangle', danger: 'x-circle' }

export function Alert({ tone, title, children, action, onDismiss }: AlertProps) {
  const urgent = tone === 'warning' || tone === 'danger'
  return <section role={urgent ? 'alert' : 'status'} aria-live={urgent ? 'assertive' : 'polite'} className={`flex items-start gap-3 rounded-lg border p-4 ${toneStyles[tone]}`}>
    <Icon name={toneIcons[tone]} className="mt-0.5" />
    <div className="min-w-0 flex-1">
      <h2 className="m-0 text-label font-semibold">{title}</h2>
      <div className="mt-1 text-body text-ink">{children}</div>
      {action && <div className="mt-3">{action}</div>}
    </div>
    {onDismiss && <button type="button" aria-label="Dismiss alert" onClick={onDismiss} className="-mr-2 -mt-2 grid size-10 shrink-0 place-items-center rounded-pill text-ink-muted hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"><Icon name="close" /></button>}
  </section>
}
