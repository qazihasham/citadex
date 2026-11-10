import { useId, type CSSProperties, type ReactNode } from 'react'
import { IconButton } from './IconButton'
import type { IconName } from './Icon'

type PanelProps = {
  title: string
  side?: 'left' | 'right'
  width?: number | string
  actions?: ReactNode
  footer?: ReactNode
  onCollapse?: () => void
  collapsed?: boolean
  onExpand?: () => void
  rail?: Array<{ icon: IconName; label: string; onClick?: () => void }>
  children?: ReactNode
  scrollable?: boolean
  area?: string
}

type PanelHeaderProps = { title: ReactNode; headingId: string; actions?: ReactNode; dataArea?: string }

export function PanelHeader({ title, headingId, actions, dataArea }: PanelHeaderProps) {
  return <div className="panel-header box-border flex h-(--panel-header) shrink-0 items-center justify-between gap-2 border-b border-line" data-area={dataArea}>
    <h2 className="panel-title m-0 min-w-0" id={headingId}>{title}</h2>
    {actions && <div className="flex flex-none items-center">{actions}</div>}
  </div>
}

export function Panel({ title, side = 'left', width, actions, footer, onCollapse, collapsed, onExpand, rail = [], children, scrollable = true, area }: PanelProps) {
  const headingId = useId()
  const requestedWidth = width ?? 'var(--panel-w)'
  const panelStyle = { '--panel-width': `min(var(--panel-max), max(min(var(--panel-min), 100%), ${typeof requestedWidth === 'number' ? `${requestedWidth}px` : requestedWidth}))` } as CSSProperties
  const toggleIcon: IconName = side === 'right' ? 'panel-right' : 'panel-left'
  if (collapsed) return <nav className={`flex w-14 flex-none flex-col items-center gap-1 py-2 ${side === 'right' ? 'ml-auto' : ''}`} aria-label={title} data-area="rail">
    <IconButton icon={toggleIcon} label={`Expand ${title}`} onClick={onExpand} />
    {rail.length > 0 && <span className="my-1 h-px w-6 bg-line" aria-hidden="true" />}
    {rail.map((item) => <IconButton key={item.label} icon={item.icon} label={item.label} onClick={item.onClick} />)}
  </nav>

  return <section className={`flex h-full min-h-0 w-(--panel-width) min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface-1 max-panel-stack:h-auto max-panel-stack:w-full max-panel-stack:max-w-full ${side === 'right' ? 'ml-auto' : ''}`} aria-labelledby={headingId} style={panelStyle} data-area={area}>
    <PanelHeader title={title} headingId={headingId} actions={(actions || onCollapse) && <>{actions}{onCollapse && <IconButton icon={toggleIcon} label={`Collapse ${title}`} onClick={onCollapse} />}</>} />
    <div className={`flex min-h-0 flex-1 flex-col gap-4 p-4 ${scrollable ? 'panel-scroll overflow-auto' : 'overflow-hidden'}`}>{children}</div>
    {footer && <div className="flex items-center gap-2 border-t border-line px-4 py-3 *:flex-1">{footer}</div>}
  </section>
}

type PanelSectionProps = { action?: ReactNode; children?: ReactNode; scrollable?: boolean; area?: string } & ({ title: string; label?: never } | { title?: never; label: string })

export function PanelSection({ title, label, action, children, scrollable = false, area }: PanelSectionProps) {
  const headingId = useId()
  return <section className={`flex min-w-0 flex-col gap-3 not-first:border-t not-first:border-line not-first:pt-4 ${scrollable ? 'h-full min-h-0' : ''}`} aria-labelledby={title ? headingId : undefined} aria-label={title ? undefined : label} data-area={area}>
    {(title || action) && <div className="flex min-h-6 shrink-0 items-center justify-between gap-2">{title && <h3 className="m-0 min-w-0 truncate text-meta font-semibold text-ink-muted" id={headingId}>{title}</h3>}{action}</div>}
    {scrollable ? <div className="panel-section-scroll min-h-0 flex-1 overflow-y-auto">{children}</div> : children}
  </section>
}
