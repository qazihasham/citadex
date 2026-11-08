import type { ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from './Icon'

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName
  label: string
  variant?: 'plain' | 'round'
  pressed?: boolean
}

export function IconButton({ icon, label, variant, pressed, className, type = 'button', ...props }: IconButtonProps) {
  return <button {...props} type={type} className={['cx-iconbtn', variant === 'round' && 'cx-iconbtn--round', className].filter(Boolean).join(' ')} aria-label={label} title={label} aria-pressed={pressed == null ? undefined : pressed}><Icon name={icon} /></button>
}
