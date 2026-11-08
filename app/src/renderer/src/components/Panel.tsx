import { useId, type ReactNode } from 'react'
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
}

export function Panel({ title, side = 'left', width, actions, footer, onCollapse, collapsed, onExpand, rail = [], children }: PanelProps) {
  const headingId = useId()
  const toggleIcon: IconName = side === 'right' ? 'panel-right' : 'panel-left'
  if (collapsed) return <nav className={['cx-panel', 'cx-panel--rail', side === 'right' && 'cx-panel--right'].filter(Boolean).join(' ')} aria-label={title}>
    <IconButton icon={toggleIcon} label={`Expand ${title}`} onClick={onExpand} />
    {rail.length > 0 && <span className="cx-panel__sep" aria-hidden="true" />}
    {rail.map((item) => <IconButton key={item.label} icon={item.icon} label={item.label} onClick={item.onClick} />)}
  </nav>

  return <section className={['cx-panel', side === 'right' && 'cx-panel--right'].filter(Boolean).join(' ')} aria-labelledby={headingId} style={{ width: width ?? 'var(--panel-w)', minWidth: 'min(var(--panel-min), 100%)', maxWidth: 'min(var(--panel-max), 100%)' }}>
    <div className="cx-panel__h">
      <h2 className="cx-panel__t" id={headingId}>{title}</h2>
      {(actions || onCollapse) && <div className="cx-panel__acts">{actions}{onCollapse && <IconButton icon={toggleIcon} label={`Collapse ${title}`} onClick={onCollapse} />}</div>}
    </div>
    <div className="cx-panel__body">{children}</div>
    {footer && <div className="cx-panel__foot">{footer}</div>}
  </section>
}

type PanelSectionProps = { action?: ReactNode; children?: ReactNode } & ({ title: string; label?: never } | { title?: never; label: string })

export function PanelSection({ title, label, action, children }: PanelSectionProps) {
  const headingId = useId()
  return <section className="cx-psec" aria-labelledby={title ? headingId : undefined} aria-label={title ? undefined : label}>
    {(title || action) && <div className="cx-psec__h">{title && <h3 className="cx-psec__t" id={headingId}>{title}</h3>}{action}</div>}
    {children}
  </section>
}
