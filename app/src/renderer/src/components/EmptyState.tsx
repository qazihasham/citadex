import type { ReactNode } from 'react'
import type { IconName } from './Icon'
import { Icon } from './Icon'

export function EmptyState({ icon = 'search', title, children, action }: { icon?: IconName; title: string; children: ReactNode; action: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface-1 px-6 py-8 text-center">
    <Icon name={icon} size={24} className="text-ink-muted" />
    <h3 className="m-0 text-card-title font-semibold text-ink">{title}</h3>
    <p className="m-0 max-w-measure text-meta text-ink-muted">{children}</p>
    {action}
  </div>
}
