import { useEffect, useRef } from 'react'
import { Dialog as DialogPrimitive, DialogContent } from './ui/dialog'
import { Sheet, type SheetProps } from './Sheet'

type DialogProps = SheetProps & { open: boolean; alert?: boolean; size?: 'sm' | 'md' | 'lg'; area?: string }

const sizeClasses = { sm: 'max-w-dialog-sm', md: 'max-w-dialog-md', lg: 'max-w-dialog-lg' }

export function Dialog({ open, onClose, alert = false, size = 'md', area = 'dialog', ...sheetProps }: DialogProps) {
  const openerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) openerRef.current = document.activeElement
  }, [open])

  return <DialogPrimitive open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.() }}>
    <DialogContent role={alert ? 'alertdialog' : 'dialog'} aria-label={typeof sheetProps.title === 'string' ? sheetProps.title : undefined} data-area={area} className={sizeClasses[size]} onOpenAutoFocus={(event) => {
      const dialog = event.currentTarget
      if (!(dialog instanceof HTMLElement)) return
      if (!alert) {
        const autoFocused = dialog.querySelector<HTMLElement>('[data-autofocus]')
        if (autoFocused) {
          event.preventDefault()
          autoFocused.focus()
        } else {
          event.preventDefault()
          dialog.focus()
        }
        return
      }
      const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button')]
      const leastDestructive = buttons.find((button) => ['Cancel', 'Keep going', 'Keep open'].includes(button.textContent?.trim() ?? ''))
      if (leastDestructive) {
        event.preventDefault()
        leastDestructive.focus()
      }
    }} onCloseAutoFocus={(event) => {
      event.preventDefault()
      openerRef.current?.focus()
    }}>
      <Sheet {...sheetProps} modal onClose={onClose} />
    </DialogContent>
  </DialogPrimitive>
}
