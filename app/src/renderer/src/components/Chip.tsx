import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../lib/utils'
import { Icon, type IconName } from './Icon'
import { Button as ShadcnButton } from './ui/button'

export type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; selected?: boolean; count?: number; shape?: 'pill' | 'outline' | 'add' }

export function Chip({ children, icon, selected, count, shape, className, ...props }: ChipProps) {
  return <ShadcnButton {...props} variant="tonal" aria-pressed={selected} className={cn('chip-control min-w-0 max-w-full gap-2 rounded-md border border-line px-3 text-label text-ink-muted fine-hover:border-line-focus fine-hover:text-ink disabled:active:transform-none', shape === 'pill' && 'rounded-pill', shape === 'outline' && 'min-h-11 rounded-pill border-line-strong bg-transparent px-4 text-body text-ink', shape === 'add' && 'rounded-pill border-dashed border-line-focus bg-transparent', selected && 'border-line-focus bg-surface-3 text-ink', className)}>
    {icon && <Icon name={selected && icon === 'plus' ? 'check' : icon} size={16} />}
    <span className="min-w-0 truncate">{children}</span>
    {count != null && <>{' '}<span className="shrink-0 text-caption font-semibold text-ink-subtle tabular-nums">{count}</span></>}
  </ShadcnButton>
}
