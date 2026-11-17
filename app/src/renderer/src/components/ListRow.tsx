import { useRef, type ReactNode } from 'react'
import { TruncatedText } from './TruncatedText'

export type ListRowProps = { title: string; meta?: string; metaLines?: 1 | 2; leading?: ReactNode; trailing?: ReactNode; href?: string; onOpen?: () => void; density?: 'default' | 'compact'; current?: boolean }

export function List({ role, 'aria-label': label, children, density = 'default' }: { role?: string; 'aria-label'?: string; children: ReactNode; density?: 'default' | 'compact' }) {
  if (density === 'compact') return <nav className="-mx-3 flex min-w-0 flex-col" aria-label={label}>{children}</nav>
  return <div className="flex w-full flex-col overflow-hidden rounded-xl border border-line bg-surface-1 @container/list *:border-t *:border-line *:first:border-t-0" role={role ?? 'list'} aria-label={label}>{children}</div>
}

export function ListRow({ title, meta, metaLines = 1, leading, trailing, href, onOpen, density = 'default', current = false }: ListRowProps) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  if (density === 'compact') return <div data-current={current || undefined} className={`compact-list-row flex min-h-9 items-center gap-2 rounded-md pl-3 pr-1 text-label transition-colors duration-press ease-standard motion-reduce:transition-none ${current ? 'bg-surface-2 font-medium text-ink' : 'font-normal text-ink-muted'}`}>
    {href ? <a href={href} aria-current={current ? 'page' : undefined} className="flex min-h-9 min-w-0 flex-1 items-center focus-visible:focus-ring" onClick={event => { if (onOpen) { event.preventDefault(); onOpen() } }}><TruncatedText className="min-w-0" text={title} /></a> : <button type="button" aria-current={current ? 'page' : undefined} className="min-h-9 min-w-0 flex-1 bg-transparent p-0 text-left focus-visible:focus-ring" onClick={onOpen}><TruncatedText className="block min-w-0" text={title} /></button>}
    {trailing && <div className="compact-row-actions flex shrink-0 items-center">{trailing}</div>}
  </div>
  return <div className="relative flex min-h-18 items-center gap-4 px-4 py-3 transition-colors duration-fade-slow ease-citadex fine-hover:bg-hover motion-reduce:transition-none" role="listitem">
    {href && <a ref={linkRef} className="absolute inset-0 z-0 focus-visible:focus-ring focus-visible:focus-inset" href={href} aria-label={`Open ${title}`} onClick={(event) => { if (onOpen) { event.preventDefault(); onOpen() } }} />}
    {leading}
    <div className="min-w-0 flex-1">{onOpen && !href ? <button type="button" className="block max-w-full bg-transparent p-0 text-left text-label font-medium text-ink focus-visible:focus-ring" onClick={onOpen}><TruncatedText className="block min-w-0" text={title} /></button> : <TruncatedText as="span" className="block min-w-0 text-label font-medium text-ink" text={title} onClick={() => linkRef.current?.click()} />}{meta && <p className={`m-0 mt-1 text-meta text-ink-subtle ${metaLines === 2 ? 'line-clamp-2' : 'overflow-hidden text-ellipsis whitespace-nowrap'}`}>{meta}</p>}</div>
    {trailing && <div className="relative z-10 flex shrink-0 items-center gap-1">{trailing}</div>}
  </div>
}
