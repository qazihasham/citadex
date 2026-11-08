import type { ReactNode } from 'react'

export function CardGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card-grid ${className}`}>{children}</div>
}
