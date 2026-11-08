import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './Button'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import type { IconName } from './Icon'

export type MenuItem =
  | { type: 'header'; label: string }
  | { type: 'separator' }
  | { label: string; icon?: IconName; onSelect?: () => void; checked?: boolean; shortcut?: string; danger?: boolean; disabled?: boolean }
type MenuProps = { label: string; items: MenuItem[]; triggerIcon?: IconName; triggerLabel?: string; align?: 'start' | 'end'; open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void }

export function Menu({ label, items, triggerIcon, triggerLabel, align = 'start', open, defaultOpen = false, onOpenChange }: MenuProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const isOpen = open ?? internalOpen
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const wasOpen = useRef(false)
  const setOpen = useCallback((next: boolean) => { if (open == null) setInternalOpen(next); onOpenChange?.(next) }, [open, onOpenChange])
  const close = useCallback(() => { setOpen(false); triggerRef.current?.focus({ preventScroll: true }) }, [setOpen])
  const actionable = useMemo(() => items.flatMap((item, index) => 'type' in item ? [] : [{ item, index }]).filter(({ item }) => !item.disabled), [items])

  useLayoutEffect(() => {
    if (!isOpen) return
    const reposition = () => {
      const trigger = triggerRef.current
      const menu = menuRef.current
      if (!trigger || !menu) return
      const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-2')) || 8
      const bounds = trigger.getBoundingClientRect()
      const menuBounds = menu.getBoundingClientRect()
      const width = menu.offsetWidth || menuBounds.width
      const height = menu.offsetHeight || menuBounds.height
      const below = window.innerHeight - bounds.bottom - margin
      const above = bounds.top - margin
      const upwards = height > below - margin && above > below
      const left = align === 'end' ? bounds.right - width : bounds.left
      const top = upwards ? bounds.top - margin - height : bounds.bottom + margin
      menu.style.left = `${Math.max(margin, Math.min(left, window.innerWidth - margin - width))}px`
      menu.style.top = `${Math.max(margin, Math.min(top, window.innerHeight - margin - height))}px`
      menu.dataset.side = upwards ? 'top' : 'bottom'
    }
    reposition()
    window.addEventListener('resize', reposition)
    return () => window.removeEventListener('resize', reposition)
  }, [isOpen, align])

  useEffect(() => {
    if (!isOpen) return
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return
      close()
    }
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [isOpen, close])

  useEffect(() => {
    if (isOpen && !wasOpen.current) {
      const first = actionable[0]?.index
      if (first != null) itemRefs.current[first]?.focus()
    }
    wasOpen.current = isOpen
  }, [isOpen, actionable])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    const current = actionable.findIndex(({ index }) => itemRefs.current[index] === document.activeElement)
    let target = -1
    if (event.key === 'ArrowDown') target = (current + 1) % actionable.length
    else if (event.key === 'ArrowUp') target = (current - 1 + actionable.length) % actionable.length
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = actionable.length - 1
    if (target >= 0 && actionable.length) { event.preventDefault(); itemRefs.current[actionable[target].index]?.focus() }
  }

  const trigger = triggerIcon
    ? <IconButton ref={triggerRef} icon={triggerIcon} label={triggerLabel || label} aria-haspopup="menu" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} />
    : <Button ref={triggerRef} variant="tonal" iconRight="chevron-down" aria-haspopup="menu" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>{triggerLabel || label}</Button>

  return <div className="cx-menu-anchor">
    {trigger}
    {isOpen && createPortal(<>
      <button className="cx-menu-scrim" aria-label="Close menu" tabIndex={-1} onClick={close} />
      <div ref={menuRef} className={`cx-menu cx-menu--${align}`} role="menu" aria-label={label} onKeyDown={handleKeyDown}>
        {items.map((item, index) => {
          if ('type' in item && item.type === 'header') return <div key={`header-${index}`} className="cx-menu__h" role="presentation">{item.label}</div>
          if ('type' in item) return <div key={`separator-${index}`} className="cx-menu__sep" role="separator" />
          const checkable = item.checked != null
          return <button key={`${item.label}-${index}`} ref={(element) => { itemRefs.current[index] = element }} type="button" role={checkable ? 'menuitemcheckbox' : 'menuitem'} aria-checked={checkable ? item.checked : undefined} disabled={item.disabled} className={['cx-menu__item', item.danger && 'is-danger'].filter(Boolean).join(' ')} onClick={() => { item.onSelect?.(); if (!checkable) { setOpen(false); triggerRef.current?.focus() } }}>
            {checkable && <span className="cx-check__box">{item.checked && <Icon name="check" size={16} />}</span>}
            {item.icon && <Icon name={item.icon} size={18} />}
            <span className="cx-menu__label">{item.label}</span>
            {item.shortcut && <kbd className="cx-menu__kbd">{item.shortcut}</kbd>}
          </button>
        })}
      </div>
    </>, document.body)}
  </div>
}
