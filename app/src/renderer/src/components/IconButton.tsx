import type { ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from './Icon'
import { Tooltip } from './Tooltip'

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName
  label: string
  variant?: 'plain' | 'round'
  pressed?: boolean
}

export function IconButton({ icon, label, variant, pressed, className, type = 'button', ...props }: IconButtonProps) {
  return <Tooltip label={label}><button {...props} type={type} className={['cx-iconbtn', variant === 'round' && 'cx-iconbtn--round', className].filter(Boolean).join(' ')} aria-label={label} aria-pressed={pressed == null ? undefined : pressed}><Icon name={icon} /></button></Tooltip>
}
