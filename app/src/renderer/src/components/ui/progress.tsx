import * as React from 'react'
import { Progress as ProgressPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function ProgressPrimitiveRoot({ className, value, max = 100, ...props }: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  const percentage = value == null ? null : value / max * 100
  return <ProgressPrimitive.Root data-slot="progress" value={value} max={max} className={cn('relative h-2 w-full overflow-hidden rounded-pill bg-surface-3', className)} {...props}>
    <ProgressPrimitive.Indicator className={cn('h-full bg-ink transition-transform duration-500 ease-citadex motion-reduce:transition-none', value == null ? 'w-2/5 progress-indeterminate' : 'w-full')} style={percentage == null ? undefined : { transform: `translateX(-${100 - percentage}%)` }} />
  </ProgressPrimitive.Root>
}

export { ProgressPrimitiveRoot }
