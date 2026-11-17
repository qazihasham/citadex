import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { CheckboxPrimitiveRoot } from './ui/checkbox'
import { useDisabledReason } from './disabled-reason'

type CheckboxProps = {
  children?: ReactNode
  checked?: boolean | 'indeterminate'
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  disabledReason?: string
  /** Id of visible text that already states the reason, so it is not repeated for screen readers. */
  reasonVisibleId?: string
  icon?: IconName
  className?: string
  'aria-label'?: string
}

export function Checkbox(allProps: CheckboxProps) {
  const { children, checked, defaultChecked, onChange, disabled, disabledReason, reasonVisibleId, icon, className, 'aria-label': ariaLabel, ...ariaProps } = allProps
  const reason = useDisabledReason({ reason: disabledReason, disabled, enrolled: 'disabledReason' in allProps, visibleId: reasonVisibleId })
  return reason.wrap(<CheckboxPrimitiveRoot aria-label={ariaLabel} checked={checked} defaultChecked={defaultChecked} disabled={disabled && !reason.active} aria-disabled={reason.active || undefined} aria-describedby={reason.describedBy()} onClick={reason.guard()} onCheckedChange={value => { if (!reason.active) onChange?.(value === true) }} className={`flex min-h-11 min-w-0 items-center gap-3 rounded-md px-3 text-left text-body text-ink transition-colors duration-press ease-citadex fine-hover:bg-hover active:press-scale motion-reduce:transform-none motion-reduce:transition-none disabled:fine-hover:bg-transparent disabled:active:transform-none aria-disabled:cursor-not-allowed aria-disabled:fine-hover:bg-transparent aria-disabled:active:transform-none ${className ?? ''}`} {...ariaProps}>
    {icon && <Icon name={icon} className="text-accent" />}
    {children && <span className="min-w-0 flex-1 truncate">{children}</span>}
  </CheckboxPrimitiveRoot>)
}
