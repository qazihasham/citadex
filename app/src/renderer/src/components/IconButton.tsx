import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from './Icon'
import { Tooltip } from './Tooltip'
import { Button as ShadcnButton } from './ui/button'
import { Spinner } from './Spinner'

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName
  label: string
  variant?: 'plain' | 'round'
  pressed?: boolean
  loading?: boolean
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ icon, label, variant, pressed, loading = false, disabled, className, type = 'button', ...props }, ref) {
  return <Tooltip label={label}><ShadcnButton {...props} ref={ref} type={type} variant="ghost" size="md" disabled={disabled || loading} className={`h-10 w-10 rounded-pill text-ink-muted transition-all duration-press ease-citadex hover:bg-hover hover:text-ink active:press-scale motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45 ${variant === 'round' ? 'h-11 w-11 bg-surface-2 text-ink' : ''} ${pressed ? 'text-accent' : ''} ${className ?? ''}`} aria-label={label} aria-pressed={pressed == null ? undefined : pressed} aria-busy={loading || undefined}>
    {loading ? <Spinner size={16} label="Loading audio" /> : <Icon name={icon} />}
  </ShadcnButton></Tooltip>
})
