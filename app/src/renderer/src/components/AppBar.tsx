import { useEffect, useRef, type ReactNode } from 'react'
import { Logo } from './Logo'
import { IconButton } from './IconButton'
import { Badge } from './Badge'

type AppBarProps = { title?: string; href?: string; tabs?: ReactNode; search?: ReactNode; end?: ReactNode; queueCount?: number; onOpenQueue?: () => void; queueOpen?: boolean }

export function AppBar({ title = 'Citadex Notebook', href = '/', tabs, search, end, queueCount = 0, onOpenQueue, queueOpen }: AppBarProps) {
  const appBarRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const appBar = appBarRef.current
    if (!appBar) return
    const root = document.documentElement
    const measure = () => root.style.setProperty('--appbar-bottom', `${appBar.getBoundingClientRect().bottom}px`)
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(appBar)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      root.style.removeProperty('--appbar-bottom')
    }
  }, [])

  return <header ref={appBarRef} className="app-bar" data-area="app-bar">
    <div className="app-bar-brand"><a href={href} aria-label={`${title} home`} className="inline-flex min-h-11 items-center gap-3 rounded-md text-sheet-title font-semibold text-ink no-underline max-compact:text-body-lg"><Logo /><span>{title}</span></a></div>
    {tabs && <nav className="app-bar-tabs" aria-label="Main navigation">{tabs}</nav>}
    {search && <div className="app-bar-search">{search}</div>}
    {(onOpenQueue || end) && <div className="app-bar-end">
      {onOpenQueue && <IconButton icon="queue" label="Queue" aria-label={queueCount === 0 ? 'Queue' : `Queue, ${queueCount} ${queueCount === 1 ? 'Job' : 'Jobs'}`} aria-expanded={queueOpen} onClick={onOpenQueue} className="relative">
        {queueCount > 0 && <Badge tone="count" aria-hidden="true" className="absolute right-0 top-0">{queueCount > 99 ? '99+' : queueCount}</Badge>}
      </IconButton>}
      {end}
    </div>}
  </header>
}
