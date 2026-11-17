import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Button } from './Button'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import type { IconName } from './Icon'
import { useRef, useState, type ReactElement, type Ref } from 'react'

export type MenuItem =
  | { type: 'header'; label: string }
  | { type: 'separator' }
  | { type: 'submenu'; label: string; items: Exclude<MenuItem, { type: 'submenu' }>[] }
  | { label: string; icon?: IconName; onSelect?: () => void; checked?: boolean; shortcut?: string; danger?: boolean; disabled?: boolean }
type MenuProps = { label: string; items: MenuItem[]; trigger?: ReactElement; triggerIcon?: IconName; triggerLabel?: string; triggerContext?: string; triggerSize?: 'xs'; align?: 'start' | 'end'; selection?: 'single'; open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; triggerRef?: Ref<HTMLButtonElement>; onCloseAutoFocus?: (event: Event) => void }

export function Menu({ label, items, trigger: customTrigger, triggerIcon, triggerLabel, triggerContext, triggerSize, align = 'start', selection, open, defaultOpen = false, onOpenChange, triggerRef, onCloseAutoFocus }: MenuProps) {
  const openMethod = useRef<'pointer' | 'keyboard'>('pointer')
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const menuOpen = open ?? internalOpen
  const changeOpen = (nextOpen: boolean) => { setInternalOpen(nextOpen); onOpenChange?.(nextOpen) }
  const isMoreTrigger = triggerIcon === 'more'
  const menuLabel = isMoreTrigger && triggerContext ? `More options for ${triggerContext}` : label
  const trigger = customTrigger ?? (triggerIcon
    ? <IconButton icon={triggerIcon} label={isMoreTrigger ? 'More options' : triggerLabel || label} context={isMoreTrigger ? triggerContext : undefined} size={triggerSize} aria-haspopup="menu" onClick={() => changeOpen(true)} />
    : <Button variant="tonal" iconRight="chevron-down" aria-haspopup="menu" onClick={() => changeOpen(true)}>{triggerLabel || label}</Button>)

  const renderItem = (item: MenuItem, index: number, itemSelection = selection) => {
    if ('type' in item && item.type === 'header') return <DropdownMenuLabel key={`header-${index}`}>{item.label}</DropdownMenuLabel>
    if ('type' in item && item.type === 'submenu') return <DropdownMenuSub key={`submenu-${index}`}>
      <DropdownMenuSubTrigger><span className="min-w-0 flex-1 truncate">{item.label}</span><Icon name="chevron-right" size="menu" className="text-ink-muted" /></DropdownMenuSubTrigger>
      <DropdownMenuSubContent aria-label={item.label}><DropdownMenuRadioGroup value={item.items.find((child): child is Extract<MenuItem, { label: string }> => !('type' in child) && child.checked === true)?.label}>{item.items.map((child, childIndex) => renderItem(child, childIndex, 'single'))}</DropdownMenuRadioGroup></DropdownMenuSubContent>
    </DropdownMenuSub>
    if ('type' in item) return <DropdownMenuSeparator key={`separator-${index}`} />
    const content = <>
      {item.icon && <Icon name={item.icon} size="menu" className="text-ink-muted" />}
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.shortcut && <kbd className="menu-shortcut">{item.shortcut}</kbd>}
    </>
    const className = item.danger ? 'danger-row text-danger focus:text-danger' : undefined
    const key = `${item.label}-${index}`
    if (item.checked == null) return <DropdownMenuItem key={key} disabled={item.disabled} className={className} onSelect={item.onSelect}>{content}</DropdownMenuItem>
    const checkedContent = <>
      <span className="menu-icon-slot">{item.checked && <Icon name="check" size="menu" className="text-accent" />}</span>{content}
    </>
    return itemSelection === 'single'
      ? <DropdownMenuRadioItem key={key} value={item.label} disabled={item.disabled} className={className} onSelect={item.onSelect}>{checkedContent}</DropdownMenuRadioItem>
      : <DropdownMenuCheckboxItem key={key} checked={item.checked} disabled={item.disabled} className={className} onSelect={event => { item.onSelect?.(); event.preventDefault() }}>{checkedContent}</DropdownMenuCheckboxItem>
  }
  const rows = items.map((item, index) => renderItem(item, index))

  return <DropdownMenu open={menuOpen} onOpenChange={changeOpen}>
    <DropdownMenuTrigger asChild ref={triggerRef} onPointerDown={() => { openMethod.current = 'pointer' }} onKeyDown={event => {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) openMethod.current = 'keyboard'
    }}>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent align={align} aria-label={menuLabel} onCloseAutoFocus={onCloseAutoFocus} onOpenAutoFocus={(event) => {
      event.preventDefault()
      const content = event.currentTarget as HTMLDivElement | null
      if (openMethod.current === 'keyboard') content?.querySelector<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]')?.focus()
      else content?.focus()
    }}>
      {selection === 'single' ? <DropdownMenuRadioGroup value={items.find((item): item is Extract<MenuItem, { label: string }> => !('type' in item) && item.checked === true)?.label}>
        {rows}
      </DropdownMenuRadioGroup> : rows}
    </DropdownMenuContent>
  </DropdownMenu>
}
