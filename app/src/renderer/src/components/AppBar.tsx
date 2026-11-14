import { useEffect, useRef, type ReactNode } from 'react'
import { Logo } from './Logo'

type AppBarProps = { title?: string; href?: string; tabs?: ReactNode; search?: ReactNode; end?: ReactNode }

export function AppBar({ title = 'Citadex Notebook', href = '/', tabs, search, end }: AppBarProps) {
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
    {end && <div className="app-bar-end">{end}</div>}
  </header>
}
