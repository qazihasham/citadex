import * as React from 'react'
import { Command as CommandPrimitive } from 'cmdk'
import { cn } from '../../lib/utils'

function Command(props: React.ComponentProps<typeof CommandPrimitive>) {
  return <CommandPrimitive data-slot="command" className={cn('flex min-h-0 w-full flex-col overflow-hidden text-ink', props.className)} {...props} />
}

function CommandInput(props: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return <CommandPrimitive.Input {...props} />
}

function CommandList(props: React.ComponentProps<typeof CommandPrimitive.List>) {
  return <CommandPrimitive.List {...props} />
}

function CommandEmpty(props: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return <CommandPrimitive.Empty {...props} />
}

function CommandGroup(props: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return <CommandPrimitive.Group {...props} />
}

function CommandItem(props: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return <CommandPrimitive.Item {...props} />
}

export { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem }
