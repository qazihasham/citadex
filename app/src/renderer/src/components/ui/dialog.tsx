import * as React from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />
}

function DialogPortal(props: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal {...props} />
}

function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay className={cn('fixed inset-0 z-dialog bg-scrim backdrop-blur-sm dialog-overlay-motion', className)} {...props} />
}

function DialogContent({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content className={cn('fixed inset-x-4 top-1/2 z-dialog mx-auto flex dialog-height-limit w-auto -translate-y-1/2 flex-col overflow-hidden border border-line shadow-sheet outline-none dialog-surface dialog-content-motion max-compact:dialog-height-compact max-compact:inset-x-0 max-compact:bottom-0 max-compact:top-auto max-compact:max-w-none max-compact:translate-y-0 max-compact:rounded-b-none', className)} {...props} />
  </DialogPortal>
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('text-dialog-title', className)} {...props} />
}

function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-meta text-ink-muted', className)} {...props} />
}

function DialogClose(props: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close {...props} />
}

export { Dialog, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose }

