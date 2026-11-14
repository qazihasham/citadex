import * as React from 'react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function Sheet(props: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root {...props} />
}

function SheetPortal(props: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal {...props} />
}

function SheetContent({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Content>) {
  return <SheetPortal><SheetPrimitive.Content className={cn('drawer-position drawer-surface drawer-motion fixed right-0 z-dialog flex w-full max-w-drawer flex-col overflow-hidden outline-none max-compact:max-w-none', className)} {...props} /></SheetPortal>
}

export { Sheet, SheetContent }
