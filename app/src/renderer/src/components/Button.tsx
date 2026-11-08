import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type MouseEventHandler, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { Spinner } from './Spinner'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'tonal' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconName
  iconRight?: IconName
  loading?: boolean
  href?: string
  children?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'tonal', size = 'md', icon, iconRight, loading = false, href, className, children, disabled, onClick, ...props }, ref) {
  const classes = ['cx-btn', `cx-btn--${variant}`, `cx-btn--${size}`, loading && 'is-loading', className].filter(Boolean).join(' ')
  const content = <>
    {loading ? <Spinner size={16} label="Working" /> : icon && <Icon name={icon} size={18} />}
    <span className="cx-btn__label">{children}</span>
    {iconRight && <Icon name={iconRight} size={18} />}
  </>

  if (href) return <a {...(props as unknown as AnchorHTMLAttributes<HTMLAnchorElement>)} href={href} className={classes} aria-busy={loading || undefined} onClick={onClick as unknown as MouseEventHandler<HTMLAnchorElement>}>{content}</a>
  return <button {...props} ref={ref} type={props.type ?? 'button'} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick}>{content}</button>
})
