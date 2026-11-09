import * as React from 'react'
import { Progress as ProgressPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function ProgressPrimitiveRoot({ className, value, ...props }: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  return <ProgressPrimitive.Root data-slot="progress" value={value} className={cn('relative h-2 w-full overflow-hidden rounded-pill bg-surface-3', className)} {...props}>
    <ProgressPrimitive.Indicator className={cn('h-full bg-ink transition-transform duration-500 ease-citadex motion-reduce:transition-none', value == null ? 'w-2/5 progress-indeterminate' : 'w-full')} style={value == null ? undefined : { transform: `translateX(-${100 - value}%)` }} />
  </ProgressPrimitive.Root>
}

export { ProgressPrimitiveRoot }
