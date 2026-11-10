import { Icon } from './Icon'
import { Button as ShadcnButton } from './ui/button'

export type TagProps = { children: string; onRemove?: () => void }

export function Tag({ children, onRemove }: TagProps) {
  return <span className={`inline-flex h-6 min-w-0 max-w-full items-center gap-1 rounded-pill bg-surface-3 px-3 text-caption text-ink-muted ${onRemove ? 'pr-1' : ''}`}>
    <span className="min-w-0 truncate" title={children}>{children}</span>
    {onRemove && <ShadcnButton variant="ghost" size="sm" className="size-5 min-h-5 shrink-0 p-0 text-ink-muted fine-hover:bg-hover fine-hover:text-ink" aria-label={`Remove tag ${children}`} onClick={onRemove}><Icon name="close" size={16} /></ShadcnButton>}
  </span>
}
