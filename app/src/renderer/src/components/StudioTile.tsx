import { useId, type ReactNode } from 'react'
import { AppIcon, type AppIconColor } from './AppIcon'
import { Badge } from './Badge'
import { type IconName } from './Icon'
import { Tooltip } from './Tooltip'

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
  const disabled = Boolean(disabledReason)
  const reasonId = useId()
  const tile = <button type="button" aria-label={label} className="flex min-h-16 w-full min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-2 text-left text-label font-medium text-ink transition duration-press ease-citadex active:press-scale motion-reduce:active:transform-none hover:bg-surface-3 focus-visible:focus-ring disabled:cursor-default disabled:bg-surface-3 disabled:text-ink-muted" onClick={onClick} disabled={disabled} aria-describedby={disabled ? reasonId : undefined}>
    <AppIcon icon={icon} color={color} size="sm" />
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="line-clamp-2 break-words">{label}</span>
      <span className="text-caption font-normal text-ink-muted">{description}</span>
    </span>
    {badge && <Badge tone="new">{badge}</Badge>}
    {disabled && <span id={reasonId} className="sr-only">{disabledReason}</span>}
  </button>

  return disabled ? <Tooltip label={disabledReason!}><span tabIndex={0} className="block rounded-lg focus-visible:focus-ring">{tile}</span></Tooltip> : tile
}
