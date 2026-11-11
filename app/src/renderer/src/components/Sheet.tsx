import { useId, type ReactNode } from 'react'
import { IconButton } from './IconButton'
import { DialogClose, DialogTitle } from './ui/dialog'
import type { IconName } from './Icon'
import { AppIcon, type AppIconColor } from './AppIcon'
import { TruncatedText } from './TruncatedText'

export type SheetProps = { title: ReactNode; icon?: IconName; color?: AppIconColor; children?: ReactNode; footer?: ReactNode; onClose?: () => void; modal?: boolean }

export function Sheet({ title, icon, color, children, footer, onClose, modal }: SheetProps) {
  const headingId = useId()
  return <section className={`flex min-h-0 flex-col overflow-hidden dialog-surface ${modal ? 'max-compact:rounded-b-none' : ''}`} aria-labelledby={headingId}>
    <header className="flex items-center gap-3 px-4 py-4 compact:dialog-inset">
      <DialogTitle className="flex min-w-0 flex-1 items-center gap-3" id={headingId}>{icon && <AppIcon icon={icon} color={color} size="sm" />}{typeof title === 'string' ? <TruncatedText text={title} className="min-w-0 flex-1" /> : title}</DialogTitle>
      {onClose && <DialogClose asChild><IconButton icon="close" label="Close" className="-mr-2 size-control-sm min-h-0 p-0" onClick={onClose} /></DialogClose>}
    </header>
    <div className="flex min-h-0 flex-1 flex-col gap-dialog-gap overflow-auto px-4 pt-1 pb-4 compact:dialog-inset compact:pb-dialog-inset">{children}</div>
    {footer && <footer className="flex items-center justify-end gap-2 border-t border-line bg-sheet-foot px-4 py-3 compact:dialog-inset max-compact:flex-col max-compact:items-stretch">{footer}</footer>}
  </section>
}
