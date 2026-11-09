import type { HTMLAttributes } from 'react'

type SkeletonProps = HTMLAttributes<HTMLDivElement> & { round?: boolean }

export function Skeleton({ round = false, className, ...props }: SkeletonProps) {
  return <div {...props} role={props['aria-label'] ? 'status' : 'presentation'} className={`skeleton-pulse bg-surface-2 motion-reduce:animate-none ${round ? 'rounded-pill' : 'rounded-sm'} ${className ?? ''}`} />
}
