import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { Logo } from './Logo'
import { IconButton } from './IconButton'
import { Badge } from './Badge'

export const QUEUE_SHEET_ID = 'queue-sheet'

type QueueControl = { count: number; open: boolean; onToggle: () => void }
const QueueControlContext = createContext<QueueControl | undefined>(undefined)
export const QueueControlProvider = QueueControlContext.Provider

type QueueButtonProps = { count?: number; open?: boolean; onToggle?: () => void }

/** The Queue button, built once. It toggles the Queue Sheet, so pressing it while the Sheet is open closes it. Props override the shared Queue control. */
export function QueueButton({ count, open, onToggle }: QueueButtonProps) {
  const shared = useContext(QueueControlContext)
  const toggle = onToggle ?? shared?.onToggle
  if (!toggle) return null
  const jobs = count ?? shared?.count ?? 0
  const expanded = open ?? shared?.open ?? false
  return <IconButton icon="queue" label="Queue" aria-label={jobs === 0 ? 'Queue' : `Queue, ${jobs} ${jobs === 1 ? 'Job' : 'Jobs'}`} aria-expanded={expanded} aria-controls={QUEUE_SHEET_ID} onClick={toggle} className={`relative ${expanded ? 'bg-surface-3 text-ink fine-hover:bg-surface-3' : ''}`}>
    {jobs > 0 && <Badge tone="count" aria-hidden="true" className="absolute right-0 top-0">{jobs > 99 ? '99+' : jobs}</Badge>}
  </IconButton>
}

type AppBarProps = { title?: string; href?: string; tabs?: ReactNode; search?: ReactNode; end?: ReactNode; queueCount?: number; onToggleQueue?: () => void; queueOpen?: boolean }

export function AppBar({ title = 'Citadex Notebook', href = '/', tabs, search, end, queueCount, onToggleQueue, queueOpen }: AppBarProps) {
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
    <div className="app-bar-end">
      <QueueButton count={queueCount} open={queueOpen} onToggle={onToggleQueue} />
      {end}
    </div>
  </header>
}
