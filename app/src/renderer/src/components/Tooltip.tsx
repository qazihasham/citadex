import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

type TooltipProps = { label: string; delay?: number; defaultOpen?: boolean; children: ReactNode }
let tooltipWasJustOpen = false
let handoffTimer: ReturnType<typeof setTimeout> | undefined

function markTooltipClosed() {
  tooltipWasJustOpen = true
  if (handoffTimer !== undefined) clearTimeout(handoffTimer)
  handoffTimer = setTimeout(() => { tooltipWasJustOpen = false }, 150)
}

export function Tooltip({ label, delay = 400, defaultOpen = false, children }: TooltipProps) {
  const id = useId()
  const [open, setOpen] = useState(defaultOpen)
  const [instant, setInstant] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const clearTimer = () => {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = undefined
  }
  const hide = (handoff = true) => {
    if (open && handoff) markTooltipClosed()
    clearTimer()
    setOpen(false)
  }

  useEffect(() => () => clearTimer(), [])

  return <span className="cx-tip-anchor" aria-describedby={open ? id : undefined}
    onMouseEnter={() => {
      clearTimer()
      if (tooltipWasJustOpen) {
        setInstant(true)
        setOpen(true)
      } else {
        setInstant(false)
        timer.current = setTimeout(() => setOpen(true), delay)
      }
    }}
    onMouseLeave={() => {
      hide()
    }}
    onFocus={() => {
      clearTimer()
      setInstant(tooltipWasJustOpen)
      setOpen(true)
    }}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide()
    }}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        hide(false)
      }
    }}>
    {children}
    {open && <span role="tooltip" id={id} className={['cx-tip', instant && 'cx-tip--instant'].filter(Boolean).join(' ')}>{label}</span>}
  </span>
}
