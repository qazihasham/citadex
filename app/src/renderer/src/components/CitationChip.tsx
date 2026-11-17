import { useId, useState } from 'react'
import { Icon } from './Icon'
import { Skeleton } from './Skeleton'
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card'
import { MathText } from './Equation'
import { TruncatedText } from './TruncatedText'

export type Citation = {
  id?: string
  n: number
  quote: string
  sourceTitle: string
  page: string
  stale?: boolean
  yourNote?: boolean
  figureId?: string
}

type CitationChipProps = {
  citation: Citation
  onOpen: (citation: Citation) => void
}

export function CitationChip({ citation, onOpen }: CitationChipProps) {
  const [open, setOpen] = useState(false)
  const [imageState, setImageState] = useState<{ src?: string; loaded: boolean; failed: boolean }>({ loaded: false, failed: false })
  const descriptionId = useId()
  const figureSrc = citation.figureId ? `citadex-media://figures/${citation.figureId}` : undefined
  const imageLoaded = imageState.src === figureSrc && imageState.loaded
  const imageFailed = imageState.src === figureSrc && imageState.failed
  return <HoverCard open={open} onOpenChange={setOpen} openDelay={300} closeDelay={0}>
    <HoverCardTrigger asChild>
      <button
        type="button"
        aria-label={`Citation ${citation.n}: ${citation.sourceTitle}, ${citation.page}${citation.yourNote ? ', your note' : ''}`}
        aria-describedby={open ? descriptionId : undefined}
        onClick={() => onOpen(citation)}
        className="citation-chip-state inline-grid min-h-6 min-w-5 translate-y-0.5 place-items-center rounded-sm border border-transparent bg-surface-3 px-1 align-baseline text-badge tabular-nums text-ink-muted transition-colors duration-fade-slow fine-hover:bg-surface-4 fine-hover:text-ink focus-visible:focus-ring motion-reduce:transition-none"
      >{citation.n}</button>
    </HoverCardTrigger>
    <HoverCardContent id={descriptionId} className="citation-preview-width flex flex-col gap-3">
      {figureSrc && !imageFailed && <div className={`figure-preview-frame ${!imageLoaded ? 'figure-preview-loading' : ''} relative w-full overflow-hidden rounded-md bg-surface-2`}>
        {!imageLoaded && <Skeleton aria-hidden="true" className="absolute inset-0 h-full w-full rounded-md" />}
        <img
          src={figureSrc}
          alt=""
          className={`figure-preview-image w-full rounded-md object-contain ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setImageState({ src: figureSrc, loaded: true, failed: false })}
          onError={() => setImageState({ src: figureSrc, loaded: false, failed: true })}
        />
        <span className="sr-only">Figure on page {citation.page.replace(/^p\.\s*/, '')}</span>
      </div>}
      <div className="flex min-w-0 items-baseline gap-2">
        {citation.yourNote && <Icon name="note" size={16} label="Your note" className="shrink-0 text-ink-muted" />}
        <TruncatedText className="min-w-0 text-label font-medium text-ink" text={citation.yourNote ? `Your note · ${citation.sourceTitle}` : citation.sourceTitle} />
        <span className="shrink-0 text-meta text-ink-subtle">{citation.page}</span>
      </div>
      {citation.stale && <p className="m-0 flex items-center gap-2 text-meta text-ink-muted"><Icon name="alert-triangle" size={16} />This Source has changed since. Showing the saved quote.</p>}
      <blockquote className="m-0 line-clamp-8 border-l-2 border-accent pl-3 text-body text-ink"><MathText text={citation.quote} /></blockquote>
      <span className="text-caption text-ink-muted">Click to open the Source</span>
    </HoverCardContent>
  </HoverCard>
}
