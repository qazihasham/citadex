import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Button } from './Button'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import type { IconName } from './Icon'
import type { ReactElement, Ref } from 'react'

export type MenuItem =
  | { type: 'header'; label: string }
  | { type: 'separator' }
  | { label: string; icon?: IconName; onSelect?: () => void; checked?: boolean; shortcut?: string; danger?: boolean; disabled?: boolean }
type MenuProps = { label: string; items: MenuItem[]; trigger?: ReactElement; triggerIcon?: IconName; triggerLabel?: string; align?: 'start' | 'end'; open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; triggerRef?: Ref<HTMLButtonElement>; onCloseAutoFocus?: (event: Event) => void }

export function Menu({ label, items, trigger: customTrigger, triggerIcon, triggerLabel, align = 'start', open, defaultOpen = false, onOpenChange, triggerRef, onCloseAutoFocus }: MenuProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const menuOpen = open ?? internalOpen
  const changeOpen = (nextOpen: boolean) => { setInternalOpen(nextOpen); onOpenChange?.(nextOpen) }
  const trigger = customTrigger ?? (triggerIcon
    ? <IconButton icon={triggerIcon} label={triggerLabel || label} aria-haspopup="menu" onClick={() => changeOpen(true)} />
    : <Button variant="tonal" iconRight="chevron-down" aria-haspopup="menu" onClick={() => changeOpen(true)}>{triggerLabel || label}</Button>)

  return <DropdownMenu open={menuOpen} onOpenChange={changeOpen}>
    <DropdownMenuTrigger asChild ref={triggerRef}>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent align={align} aria-label={label} onCloseAutoFocus={onCloseAutoFocus} onOpenAutoFocus={(event) => {
      event.preventDefault()
      const content = event.currentTarget as HTMLDivElement | null
      content?.querySelector<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')?.focus()
    }}>
      {items.map((item, index) => {
        if ('type' in item && item.type === 'header') return <DropdownMenuLabel key={`header-${index}`}>{item.label}</DropdownMenuLabel>
        if ('type' in item) return <DropdownMenuSeparator key={`separator-${index}`} />
        const content = <>
          {item.icon && <Icon name={item.icon} size={18} className="text-ink-muted" />}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.shortcut && <kbd className="ml-auto text-caption text-ink-subtle">{item.shortcut}</kbd>}
        </>
        const className = item.danger ? 'text-danger focus:text-danger' : undefined
        return item.checked == null
          ? <DropdownMenuItem key={`${item.label}-${index}`} disabled={item.disabled} className={className} onSelect={item.onSelect}>{content}</DropdownMenuItem>
          : <DropdownMenuCheckboxItem key={`${item.label}-${index}`} checked={item.checked} disabled={item.disabled} className={className} onSelect={item.onSelect}>
            <span className="flex size-4 items-center justify-center">{item.checked && <Icon name="check" size={16} className="text-accent" />}</span>{content}
          </DropdownMenuCheckboxItem>
      })}
    </DropdownMenuContent>
  </DropdownMenu>
}
import { useState } from 'react'
