import type { ReactNode } from 'react'

export type ListRowProps = { title: string; meta?: string; leading?: ReactNode; trailing?: ReactNode; href?: string }

export function List({ role, children }: { role?: string; children: ReactNode }) {
  return <div className="cx-list" role={role ?? 'list'}>{children}</div>
}

export function ListRow({ title, meta, leading, trailing, href }: ListRowProps) {
  return <div className="cx-row" role="listitem">
    {href && <a className="cx-cover-link" href={href} aria-label={`Open ${title}`} />}
    {leading}
    <div className="cx-row__body"><p className="cx-row__t">{title}</p>{meta && <p className="cx-row__m">{meta}</p>}</div>
    {trailing && <div className="cx-row__trail">{trailing}</div>}
  </div>
}
