import type { ReactNode } from 'react'
import { Logo } from './Logo'

type AppBarProps = { title?: string; href?: string; tabs?: ReactNode; search?: ReactNode; end?: ReactNode }

export function AppBar({ title = 'Citadex Notebook', href = '/', tabs, search, end }: AppBarProps) {
  return <header className="app-bar" data-area="app-bar">
    <div className="app-bar-brand"><a href={href} aria-label={`${title} home`} className="inline-flex min-h-11 items-center gap-3 rounded-md text-sheet-title font-semibold text-ink no-underline max-compact:text-body-lg"><Logo /><span>{title}</span></a></div>
    {tabs && <nav className="app-bar-tabs" aria-label="Main navigation">{tabs}</nav>}
    {search && <div className="app-bar-search">{search}</div>}
    {end && <div className="app-bar-end">{end}</div>}
  </header>
}
