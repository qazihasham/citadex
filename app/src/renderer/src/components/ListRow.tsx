import type { ReactNode } from 'react'

export type ListRowProps = { title: string; meta?: string; metaLines?: 1 | 2; leading?: ReactNode; trailing?: ReactNode; href?: string; onOpen?: () => void }

export function List({ role, 'aria-label': label, children }: { role?: string; 'aria-label'?: string; children: ReactNode }) {
  return <div className="flex w-full flex-col overflow-hidden rounded-xl border border-line bg-surface-1 @container/list *:border-t *:border-line *:first:border-t-0" role={role ?? 'list'} aria-label={label}>{children}</div>
}

export function ListRow({ title, meta, metaLines = 1, leading, trailing, href, onOpen }: ListRowProps) {
  return <div className="relative flex min-h-18 items-center gap-4 px-4 py-3 transition-colors duration-200 ease-citadex hover:bg-hover motion-reduce:transition-none" role="listitem">
    {href && <a className="absolute inset-0 z-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent" href={href} aria-label={`Open ${title}`} onClick={(event) => { if (onOpen) { event.preventDefault(); onOpen() } }} />}
    {leading}
    <div className="min-w-0 flex-1">{onOpen && !href ? <button type="button" className="block max-w-full truncate bg-transparent p-0 text-left text-label font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={onOpen}>{title}</button> : <p className="m-0 overflow-hidden text-ellipsis whitespace-nowrap text-label font-medium text-ink">{title}</p>}{meta && <p className={`m-0 text-meta text-ink-subtle ${metaLines === 2 ? 'line-clamp-2' : 'overflow-hidden text-ellipsis whitespace-nowrap'}`}>{meta}</p>}</div>
    {trailing && <div className="relative z-10 flex shrink-0 items-center gap-1">{trailing}</div>}
  </div>
}
