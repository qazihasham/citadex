import * as React from 'react'
import { HoverCard as HoverCardPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'
import { getFloatEdgeCollisionPadding } from '../../lib/floating'

function HoverCard(props: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  return <HoverCardPrimitive.Root data-slot="hover-card" {...props} />
}

function HoverCardTrigger(props: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  return <HoverCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />
}

function HoverCardContent({ className, align = 'center', sideOffset = 8, collisionPadding = getFloatEdgeCollisionPadding(), ...props }: React.ComponentProps<typeof HoverCardPrimitive.Content>) {
  return <HoverCardPrimitive.Portal>
    <HoverCardPrimitive.Content data-slot="hover-card-content" align={align} sideOffset={sideOffset} collisionPadding={collisionPadding} className={cn('z-menu w-80 rounded-lg border border-line-strong bg-surface-3 p-4 text-ink shadow-pop outline-none popover-motion', className)} {...props} />
  </HoverCardPrimitive.Portal>
}

export { HoverCard, HoverCardTrigger, HoverCardContent }
