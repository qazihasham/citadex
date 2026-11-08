import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Sheet, type SheetProps } from './Sheet'

type DialogProps = SheetProps & { open: boolean; alert?: boolean }

export function Dialog({ open, onClose, alert = false, width, ...sheetProps }: DialogProps) {
  const slotRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (!open) return
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const first = slotRef.current?.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')
    first?.focus()
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
      openerRef.current?.focus()
      openerRef.current = null
    }
  }, [open])

  if (!open) return null

  const close = () => {
    if (closing) return
    setClosing(true)
    closeTimerRef.current = setTimeout(() => { setClosing(false); onClose?.() }, 170)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    if (event.key !== 'Tab') return
    const focusable = Array.from(slotRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])') ?? [])
    if (!focusable.length) { event.preventDefault(); slotRef.current?.focus(); return }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return <div className={['cx-scrim', closing && 'is-closing'].filter(Boolean).join(' ')} onKeyDown={onKeyDown}>
    <button className="cx-scrim__hit" aria-label="Close dialog" tabIndex={-1} onClick={close} />
    <div ref={slotRef} className="cx-scrim__slot" role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-label={typeof sheetProps.title === 'string' ? sheetProps.title : undefined} tabIndex={-1} style={width ? { '--cx-sheet-w': typeof width === 'number' ? `${width}px` : width } as CSSProperties : undefined}>
      <Sheet {...sheetProps} modal onClose={close} />
    </div>
  </div>
}
