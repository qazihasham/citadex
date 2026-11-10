import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { CheckboxPrimitiveRoot } from './ui/checkbox'

type CheckboxProps = {
  children?: ReactNode
  checked?: boolean | 'indeterminate'
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  icon?: IconName
  className?: string
  'aria-label'?: string
}

export function Checkbox({ children, checked, defaultChecked, onChange, disabled, icon, className, 'aria-label': ariaLabel, ...ariaProps }: CheckboxProps) {
  return <CheckboxPrimitiveRoot aria-label={ariaLabel} checked={checked} defaultChecked={defaultChecked} disabled={disabled} onCheckedChange={value => onChange?.(value === true)} className={`flex min-h-11 min-w-0 items-center gap-3 rounded-md px-3 text-left text-body text-ink transition-colors duration-press ease-citadex hover:bg-hover active:press-scale motion-reduce:transform-none motion-reduce:transition-none disabled:hover:bg-transparent disabled:active:transform-none ${className ?? ''}`} {...ariaProps}>
    {icon && <Icon name={icon} className="text-accent" />}
    {children && <span className="min-w-0 flex-1 truncate">{children}</span>}
  </CheckboxPrimitiveRoot>
}
