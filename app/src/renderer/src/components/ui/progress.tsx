import * as React from 'react'
import { Progress as ProgressPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function ProgressPrimitiveRoot({ className, value, max = 100, variant = 'default', ...props }: React.ComponentProps<typeof ProgressPrimitive.Root> & { variant?: 'default' | 'job' }) {
  const percentage = value == null ? null : value / max * 100
  const job = variant === 'job'
  return <ProgressPrimitive.Root data-slot="progress" value={value} max={max} className={cn('relative w-full overflow-hidden rounded-pill', job ? 'h-1 bg-surface-4' : 'h-2 bg-surface-3', className)} {...props}>
    <ProgressPrimitive.Indicator className={cn('h-full transition-transform ease-citadex motion-reduce:transition-none', job ? 'origin-left bg-accent duration-progress' : 'bg-ink duration-progress', value == null ? 'w-2/5 progress-indeterminate' : 'w-full')} style={percentage == null ? undefined : { transform: job ? `scaleX(${percentage / 100})` : `translateX(-${100 - percentage}%)` }} />
  </ProgressPrimitive.Root>
}

export { ProgressPrimitiveRoot }
