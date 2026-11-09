import { useId, type ReactNode } from 'react'
import { IconButton } from './IconButton'
import { DialogClose, DialogTitle } from './ui/dialog'
import type { IconName } from './Icon'
import { AppIcon, type AppIconColor } from './AppIcon'

export type SheetProps = { title: ReactNode; icon?: IconName; color?: AppIconColor; children?: ReactNode; footer?: ReactNode; onClose?: () => void; width?: number | string; modal?: boolean }

export function Sheet({ title, icon, color, children, footer, onClose, width }: SheetProps) {
  const headingId = useId()
  return <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-surface-sheet text-ink" aria-labelledby={headingId} style={width ? { maxWidth: width, marginInline: 'auto' } : undefined}>
    <header className="flex items-center gap-3 px-4 py-4 compact:px-6 compact:py-5">
      <DialogTitle className="flex min-w-0 flex-1 items-center gap-3" id={headingId}>{icon && <AppIcon icon={icon} color={color} size="sm" />}{title}</DialogTitle>
      {onClose && <DialogClose asChild><IconButton icon="close" label="Close" variant="round" onClick={onClose} /></DialogClose>}
    </header>
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto px-4 pt-1 pb-4 compact:px-6 compact:pb-6 max-compact:gap-5">{children}</div>
    {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-sheet-foot px-4 py-3 compact:px-6 compact:py-4">{footer}</footer>}
  </section>
}
