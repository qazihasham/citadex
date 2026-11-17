import { type ReactNode } from 'react'
import { AppIcon, type AppIconColor } from './AppIcon'
import { Badge } from './Badge'
import { type IconName } from './Icon'
import { useDisabledReason } from './disabled-reason'

export type StudioToolHue = Extract<AppIconColor, 'cobalt' | 'indigo' | 'berry' | 'teal' | 'brick' | 'forest' | 'amber' | 'gold' | 'slate'>

type StudioTileProps = {
  label: string
  description: string
  icon: IconName
  color: StudioToolHue
  onClick: () => void
  badge?: string
  disabledReason?: string
}

export function StudioGrid({ children }: { children: ReactNode }) {
  return <div className="studio-grid grid gap-2">{children}</div>
}

export function StudioTile({ label, description, icon, color, onClick, badge, disabledReason }: StudioTileProps) {
  const reason = useDisabledReason({ reason: disabledReason, enrolled: true, fallback: description })
  return reason.wrap(<button type="button" aria-label={label} aria-disabled={reason.active || undefined} aria-describedby={reason.describedBy()} className="flex min-h-control-lg w-full min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-2 text-left text-label font-medium text-ink transition duration-press ease-citadex active:press-scale motion-reduce:active:transform-none fine-hover:bg-surface-3 focus-visible:focus-ring aria-disabled:cursor-default aria-disabled:bg-surface-3 aria-disabled:text-ink-muted aria-disabled:fine-hover:bg-surface-3 aria-disabled:active:transform-none" onClick={reason.guard(onClick)}>
    <AppIcon icon={icon} color={color} size="sm" />
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {badge && <Badge tone="new">{badge}</Badge>}
  </button>)
}
