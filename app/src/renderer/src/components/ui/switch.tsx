import * as React from 'react'
import { Switch as SwitchPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function SwitchPrimitiveRoot({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return <SwitchPrimitive.Root data-slot="switch" className={cn('switch-root group inline-flex w-control-xl shrink-0 items-center rounded-pill border border-line-strong bg-surface-4 p-1 outline-none transition-colors duration-hover-slow ease-out focus-visible:focus-ring disabled:cursor-not-allowed disabled:bg-surface-3', className)} {...props}>
    <SwitchPrimitive.Thumb data-slot="switch-thumb" className="switch-thumb pointer-events-none block size-6 shrink-0 rounded-pill bg-switch-knob transition-transform duration-hover-slow ease-out motion-reduce:transition-none" />
  </SwitchPrimitive.Root>
}

export { SwitchPrimitiveRoot }
