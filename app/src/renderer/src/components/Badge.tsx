import type { HTMLAttributes } from 'react'

export type BadgeTone = 'neutral' | 'new' | 'beta' | 'plus' | 'success' | 'warning' | 'danger' | 'info'
type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-3 text-ink-muted',
  new: 'bg-ink text-bg',
  beta: 'border border-line-focus text-ink-muted text-caption tracking-wider',
  plus: 'rounded-sm bg-surface-3 px-2 py-1.5 font-bold tracking-widest text-ink-muted',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-accent',
}

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return <span {...props} className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-pill px-2 py-1 text-badge font-semibold leading-none tracking-wide ${tones[tone]} ${className ?? ''}`} />
}
