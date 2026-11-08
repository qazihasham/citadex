import { useId, type ReactNode } from 'react'
import { IconButton } from './IconButton'
import type { IconName } from './Icon'

export type SheetProps = { title: ReactNode; icon?: IconName; color?: string; children?: ReactNode; footer?: ReactNode; onClose?: () => void; width?: number | string; modal?: boolean }

export function Sheet({ title, children, footer, onClose, width, modal = false }: SheetProps) {
  const headingId = useId()
  return <section className="cx-sheet" role={modal ? undefined : 'region'} aria-labelledby={headingId} style={width ? { maxWidth: width, marginInline: 'auto' } : undefined}>
    <header className="cx-sheet__head"><h2 className="cx-sheet__title" id={headingId}>{title}</h2>{onClose && <IconButton icon="close" label="Close" variant="round" onClick={onClose} />}</header>
    <div className="cx-sheet__body">{children}</div>
    {footer && <footer className="cx-sheet__foot">{footer}</footer>}
  </section>
}
