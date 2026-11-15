import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from './Icon'
import { Kbd } from './Kbd'
import { Tooltip } from './Tooltip'
import { Button as ShadcnButton } from './ui/button'
import { Spinner } from './Spinner'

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
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ icon, label, context, variant, size = 'md', pressed, loading = false, loadingLabel = 'Loading audio', disabled, className, type = 'button', children, shortcut, 'aria-label': ariaLabel, ...props }, ref) {
  const tooltipLabel = shortcut ? <span className="inline-flex items-center gap-1">{label}<Kbd>{shortcut}</Kbd></span> : label
  return <Tooltip label={tooltipLabel}><ShadcnButton {...props} ref={ref} type={type} variant="ghost" size="md" disabled={disabled || loading} className={`rounded-pill text-ink-muted transition-all duration-press ease-citadex hover:bg-hover hover:text-ink active:press-scale motion-reduce:transform-none motion-reduce:transition-none focus-visible:focus-ring disabled:opacity-45 ${variant === 'round' ? 'bg-surface-2 text-ink' : ''} ${size === 'xs' ? 'size-control-xs min-h-0 p-0' : variant === 'round' ? 'h-11 w-11' : 'h-10 w-10'} ${pressed ? 'text-accent' : ''} ${className ?? ''}`} aria-label={ariaLabel ?? (context ? `${label} for ${context}` : label)} aria-pressed={pressed == null ? undefined : pressed} aria-busy={loading || undefined}>
    {loading ? <Spinner size={16} label={loadingLabel} /> : <Icon name={icon} size={size === 'xs' ? 16 : 20} />}{children}
  </ShadcnButton></Tooltip>
})
