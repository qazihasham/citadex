import { Skeleton } from './Skeleton'

export type Figure = { id: string; src: string; caption: string; page: number }
type FigureGridProps = { figures?: Figure[]; onOpen?: (page: number) => void; state?: 'ready' | 'finding' | 'empty' }

export function FigureGrid({ figures = [], onOpen = () => {}, state = 'ready' }: FigureGridProps) {
  if (state === 'finding') return <section aria-label="Finding figures" className="flex flex-col gap-3">
    <p className="m-0 text-meta text-ink-muted">Finding figures…</p>
    <div className="figure-grid" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index} className="flex flex-col gap-2 p-2"><Skeleton className="figure-grid-image w-full" /><Skeleton className="h-4 w-full" /><Skeleton className="h-3 w-2/3" /></div>)}</div>
  </section>
  if (state === 'empty' || figures.length === 0) return <p className="m-0 text-meta text-ink-muted">No figures found in this Source.</p>
  return <div className="figure-grid">
    {figures.map(figure => <button key={figure.id} type="button" aria-label={`Figure on page ${figure.page}: ${figure.caption}`} onClick={() => onOpen(figure.page)} className="figure-grid-button flex min-w-0 flex-col gap-2 rounded-lg p-2 text-left focus-visible:focus-ring">
      <img src={figure.src} alt="" loading="lazy" decoding="async" className="figure-grid-image w-full rounded-md border border-line bg-surface-2" />
      <span className="line-clamp-2 text-meta text-ink">{figure.caption}</span>
      <span className="text-caption text-ink-muted">Page {figure.page}</span>
    </button>)}
  </div>
}
