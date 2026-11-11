import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type MouseEventHandler, type ReactNode } from 'react'
import { Button as ShadcnButton, buttonVariants } from './ui/button'
import { Icon, type IconName } from './Icon'
import { Spinner } from './Spinner'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'tonal' | 'ghost' | 'danger' | 'warning'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconName
  iconRight?: IconName
  loading?: boolean
  href?: string
  children?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'tonal', size = 'md', icon, iconRight, loading = false, href, className, children, disabled, onClick, ...props }, ref) {
  const classes = buttonVariants({ variant, size, className: `${className ?? ''} ${disabled && !loading ? 'disabled:bg-surface-3 disabled:text-ink-muted' : ''}` })
  const content = <>
    {loading ? <Spinner size={16} label="Working" /> : icon && <Icon name={icon} size={18} />}
    <span className="inline-flex min-w-0 items-center">{children}</span>
    {iconRight && <Icon name={iconRight} size={18} />}
  </>

  if (href) {
    const anchorProps = props as unknown as AnchorHTMLAttributes<HTMLAnchorElement>
    return <ShadcnButton asChild variant={variant} size={size} className={className} aria-busy={loading || undefined}>
      <a {...anchorProps} href={href} className={classes} onClick={onClick as unknown as MouseEventHandler<HTMLAnchorElement>}>{content}</a>
    </ShadcnButton>
  }

  return <ShadcnButton {...props} ref={ref} variant={variant} size={size} className={`${className ?? ''} ${disabled && !loading ? 'disabled:bg-surface-3 disabled:text-ink-muted' : ''}`} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick}>{content}</ShadcnButton>
})
