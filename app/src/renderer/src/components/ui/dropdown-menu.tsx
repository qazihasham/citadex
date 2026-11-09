import * as React from 'react'
import { Dialog as DialogPrimitive, DropdownMenu as DropdownMenuPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

type DropdownMenuContentProps = React.ComponentProps<typeof DropdownMenuPrimitive.Content> & {
  onOpenAutoFocus?: React.ComponentProps<typeof DialogPrimitive.Content>['onOpenAutoFocus']
}

function DropdownMenu(props: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  return <DropdownMenuPrimitive.Root {...props} />
}

function DropdownMenuTrigger(props: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  return <DropdownMenuPrimitive.Trigger {...props} />
}

function DropdownMenuPortal(props: React.ComponentProps<typeof DropdownMenuPrimitive.Portal>) {
  return <DropdownMenuPrimitive.Portal {...props} />
}

function DropdownMenuContent({ className, sideOffset = 8, onOpenAutoFocus, ...props }: DropdownMenuContentProps) {
  return <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content {...({ ...props, onOpenAutoFocus }) as React.ComponentProps<typeof DropdownMenuPrimitive.Content>} sideOffset={sideOffset} className={cn('z-menu min-w-60 max-w-menu rounded-lg border border-line-strong bg-surface-3 p-2 text-ink shadow-pop menu-motion', className)} />
  </DropdownMenuPrimitive.Portal>
}

function DropdownMenuGroup(props: React.ComponentProps<typeof DropdownMenuPrimitive.Group>) {
  return <DropdownMenuPrimitive.Group {...props} />
}

function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn('px-3 pb-1 pt-2 text-overline font-semibold tracking-widest text-ink-muted uppercase', className)} {...props} />
}

function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Item>) {
  return <DropdownMenuPrimitive.Item className={cn('flex min-h-11 w-full cursor-default items-center gap-3 rounded-sm px-3 text-label outline-none focus:bg-hover focus:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-45', className)} {...props} />
}

function DropdownMenuCheckboxItem({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>) {
  return <DropdownMenuPrimitive.CheckboxItem className={cn('flex min-h-11 w-full cursor-default items-center gap-3 rounded-sm px-3 text-label outline-none focus:bg-hover focus:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-45', className)} {...props} />
}

function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return <DropdownMenuPrimitive.Separator className={cn('my-1 h-px bg-line', className)} {...props} />
}

export { DropdownMenu, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuSeparator }
