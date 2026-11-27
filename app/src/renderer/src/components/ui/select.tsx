import * as React from 'react'
import { Select as SelectPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'
import { Icon } from '../Icon'
import { getFloatEdgeCollisionPadding } from '../../lib/floating'

function Select(props: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />
}

function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return <SelectPrimitive.Trigger data-slot="select-trigger" className={cn('field-control flex w-full min-w-0 items-center justify-between gap-2 border bg-transparent text-left outline-none transition-colors disabled:cursor-not-allowed disabled:opacity-50', className)} {...props}>
    {children}
    <SelectPrimitive.Icon asChild><Icon name="chevron-down" size={16} className="shrink-0 text-ink-muted" /></SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
}

function SelectValue({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" className={cn('min-w-0 flex-1 truncate text-left', className)} {...props} />
}

function SelectContent({ className, children, collisionPadding = getFloatEdgeCollisionPadding(), ...props }: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return <SelectPrimitive.Portal><SelectPrimitive.Content data-slot="select-content" collisionPadding={collisionPadding} className={cn('z-menu max-h-(--radix-select-content-available-height) overflow-hidden outline-none', className)} {...props}>
    <SelectPrimitive.Viewport className="min-w-(--radix-select-trigger-width)">{children}</SelectPrimitive.Viewport>
  </SelectPrimitive.Content></SelectPrimitive.Portal>
}

function SelectItem({ className, children, ...props }: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return <SelectPrimitive.Item data-slot="select-item" className={cn('relative flex w-full cursor-default items-center outline-none select-none aria-disabled:cursor-not-allowed', className)} {...props}>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    <span className="absolute right-menu-row-x flex items-center justify-center"><SelectPrimitive.ItemIndicator><Icon name="check" size="menu" className="text-accent" /></SelectPrimitive.ItemIndicator></span>
  </SelectPrimitive.Item>
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue }
