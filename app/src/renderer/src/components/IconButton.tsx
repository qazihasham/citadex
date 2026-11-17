import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from './Icon'
import { Kbd } from './Kbd'
import { Tooltip } from './Tooltip'
import { Button as ShadcnButton } from './ui/button'
import { Spinner } from './Spinner'
import { useDisabledReason } from './disabled-reason'

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName
  label: string
  context?: string
  variant?: 'plain' | 'round'
  size?: 'xs' | 'md'
  pressed?: boolean
  loading?: boolean
  loadingLabel?: string
  shortcut?: string
  disabledReason?: string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(allProps, ref) {
  const { icon, label, context, variant, size = 'md', pressed, loading = false, loadingLabel = 'Loading audio', disabled, disabledReason, className, type = 'button', children, shortcut, onClick, 'aria-label': ariaLabel, ...props } = allProps
  const reason = useDisabledReason({ reason: disabledReason, disabled, enrolled: 'disabledReason' in allProps })
  const off = Boolean(disabled) || loading || reason.active
  const tooltipLabel = reason.active ? reason.text : shortcut ? <span className="inline-flex items-center gap-1">{label}<Kbd>{shortcut}</Kbd></span> : label
  const dimensions = size === 'xs' ? 'size-control-xs min-h-0 p-0' : variant === 'round' ? 'size-touch-target' : 'size-control-md'
  const look = off ? 'text-ink-subtle' : 'text-ink-muted fine-hover:bg-hover fine-hover:text-ink'
  const fill = pressed ? `bg-surface-3 ${off ? '' : 'text-ink'} fine-hover:bg-surface-3` : variant === 'round' ? 'bg-surface-2' : ''
  const round = variant === 'round' && !pressed && !off ? 'text-ink' : ''
  return <>
    <Tooltip label={tooltipLabel}><ShadcnButton {...props} ref={ref} type={type} variant="ghost" size="md" disabled={(disabled && !reason.active) || loading} onClick={reason.guard(onClick)} className={`rounded-pill ${look} transition-all duration-press ease-citadex active:press-scale motion-reduce:transform-none motion-reduce:transition-none focus-visible:focus-ring ${fill} ${round} ${dimensions} ${off ? 'aria-disabled:fine-hover:bg-transparent' : ''} ${className ?? ''}`} aria-label={ariaLabel ?? (context ? `${label} for ${context}` : label)} aria-pressed={pressed == null ? undefined : pressed} aria-disabled={reason.active ? true : props['aria-disabled']} aria-describedby={reason.describedBy(props['aria-describedby'])} aria-busy={loading || undefined}>
      {loading ? <Spinner size={16} label={loadingLabel} /> : <Icon name={icon} size={size === 'xs' ? 16 : 20} />}{children}
    </ShadcnButton></Tooltip>
    {reason.reasonNode}
  </>
})
