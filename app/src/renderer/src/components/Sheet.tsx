import { useEffect, useId, useRef, type ReactNode } from 'react'
import { IconButton } from './IconButton'
import { DialogClose, DialogTitle } from './ui/dialog'
import { Sheet as SheetRoot, SheetContent } from './ui/sheet'
import type { IconName } from './Icon'
import { AppIcon, type AppIconColor } from './AppIcon'
import { TruncatedText } from './TruncatedText'

export type SheetProps = { title: ReactNode; icon?: IconName; color?: AppIconColor; children?: ReactNode; footer?: ReactNode; onClose?: () => void; modal?: boolean; side?: 'end'; open?: boolean; headerActions?: ReactNode; id?: string }

export function Sheet({ title, icon, color, children, footer, onClose, modal, side, open = false, headerActions, id }: SheetProps) {
  const headingId = useId()
  const openerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (side === 'end' && open && document.activeElement instanceof HTMLElement) openerRef.current = document.activeElement
  }, [open, side])

  if (side === 'end') return <SheetRoot open={open} modal={false} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.() }}>
    <SheetContent id={id} aria-labelledby={headingId} aria-modal={false} onInteractOutside={(event) => event.preventDefault()} onOpenAutoFocus={(event) => {
      event.preventDefault()
      if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
    }} onCloseAutoFocus={(event) => {
      event.preventDefault()
      openerRef.current?.focus()
    }}>
      <header className="flex items-center gap-3 border-b border-line px-4 py-4 compact:dialog-inset">
        <DialogTitle className="min-w-0 flex-1" id={headingId}>{typeof title === 'string' ? <TruncatedText text={title} className="min-w-0" /> : title}</DialogTitle>
        {headerActions && <div className="flex shrink-0 items-center gap-2">{headerActions}</div>}
        <DialogClose asChild><IconButton icon="close" label="Close" className="-mr-2 size-control-sm min-h-0 p-0" /></DialogClose>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-dialog-gap overflow-auto px-4 py-4 compact:dialog-inset">{children}</div>
      {footer && <footer className="flex items-center justify-end gap-2 border-t border-line px-4 py-3 compact:dialog-inset">{footer}</footer>}
    </SheetContent>
  </SheetRoot>

  return <section className={`flex min-h-0 flex-col overflow-hidden dialog-surface ${modal ? 'max-compact:rounded-b-none' : ''}`} aria-labelledby={headingId}>
    <header className="flex items-center gap-3 px-4 py-4 compact:dialog-inset">
      <DialogTitle className="flex min-w-0 flex-1 items-center gap-3" id={headingId}>{icon && <AppIcon icon={icon} color={color} size="sm" />}{typeof title === 'string' ? <TruncatedText text={title} className="min-w-0 flex-1" /> : title}</DialogTitle>
      {onClose && <DialogClose asChild><IconButton icon="close" label="Close" className="-mr-2 size-control-sm min-h-0 p-0" onClick={onClose} /></DialogClose>}
    </header>
    <div className="flex min-h-0 flex-1 flex-col gap-dialog-gap overflow-auto px-4 pt-1 pb-4 compact:dialog-inset compact:pb-dialog-inset">{children}</div>
    {footer && <footer className="flex items-center justify-end gap-2 border-t border-line bg-sheet-foot px-4 py-3 compact:dialog-inset max-compact:flex-col max-compact:items-stretch">{footer}</footer>}
  </section>
}
