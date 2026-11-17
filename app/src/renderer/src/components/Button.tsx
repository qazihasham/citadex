import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type MouseEventHandler, type ReactNode } from 'react'
import { Button as ShadcnButton, buttonVariants } from './ui/button'
import { Icon, type IconName } from './Icon'
import { Spinner } from './Spinner'
import { useDisabledReason } from './disabled-reason'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'tonal' | 'ghost' | 'danger' | 'warning'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconName
  iconRight?: IconName
  loading?: boolean
  href?: string
  disabledReason?: string
  children?: ReactNode
}

const disabledFill = 'disabled:bg-surface-3 disabled:text-ink-muted aria-disabled:bg-surface-3 aria-disabled:text-ink-muted aria-disabled:fine-hover:bg-surface-3'

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(allProps, ref) {
  const { variant = 'tonal', size = 'md', icon, iconRight, loading = false, href, className, children, disabled, disabledReason, onClick, ...props } = allProps
  const reason = useDisabledReason({ reason: disabledReason, disabled, enrolled: 'disabledReason' in allProps })
  const fill = (disabled || reason.active) && !loading ? disabledFill : ''
  const content = <>
    {loading ? <Spinner size={16} label="Working" /> : icon && <Icon name={icon} size={18} />}
    <span className="inline-flex min-w-0 items-center">{children}</span>
    {iconRight && <Icon name={iconRight} size={18} />}
  </>

  if (href) {
    const anchorProps = props as unknown as AnchorHTMLAttributes<HTMLAnchorElement>
    const classes = buttonVariants({ variant, size, className: `${className ?? ''} ${fill}` })
    return <ShadcnButton asChild variant={variant} size={size} className={className} aria-busy={loading || undefined}>
      <a {...anchorProps} href={href} className={classes} onClick={onClick as unknown as MouseEventHandler<HTMLAnchorElement>}>{content}</a>
    </ShadcnButton>
  }

  return reason.wrap(<ShadcnButton {...props} ref={ref} variant={variant} size={size} className={`${className ?? ''} ${fill}`} disabled={(disabled && !reason.active) || loading} aria-disabled={reason.active ? true : props['aria-disabled']} aria-describedby={reason.describedBy(props['aria-describedby'])} aria-busy={loading || undefined} onClick={reason.guard(onClick)}>{content}</ShadcnButton>)
})
