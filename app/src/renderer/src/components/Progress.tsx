import { ProgressPrimitiveRoot } from './ui/progress'

type ProgressProps = { value?: number; max?: number; label: string; showValue?: boolean; className?: string; variant?: 'default' | 'job' }

export function Progress({ value, max = 100, label, showValue = true, className, variant }: ProgressProps) {
  const safeMax = max > 0 ? max : 100
  const safeValue = value == null ? null : Math.min(safeMax, Math.max(0, value))
  return <div className={`flex w-full items-center gap-4 text-body text-ink-muted tabular-nums ${className ?? ''}`}>
    <ProgressPrimitiveRoot aria-label={label} value={safeValue} max={safeMax} variant={variant} aria-valuetext={safeValue == null ? 'Loading' : `${safeValue} / ${safeMax}`} />
    {showValue && safeValue != null && <span className="shrink-0">{safeValue} / {safeMax}</span>}
  </div>
}
