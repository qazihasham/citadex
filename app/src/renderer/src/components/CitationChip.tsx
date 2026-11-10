import { useId, useState } from 'react'
import { Icon } from './Icon'
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card'
import { MathText } from './Equation'

export type Citation = {
  id?: string
  n: number
  quote: string
  sourceTitle: string
  page: string
  stale?: boolean
  yourNote?: boolean
}

type CitationChipProps = {
  citation: Citation
  onOpen: (citation: Citation) => void
}

export function CitationChip({ citation, onOpen }: CitationChipProps) {
  const [open, setOpen] = useState(false)
  const descriptionId = useId()
  return <HoverCard open={open} onOpenChange={setOpen} openDelay={300} closeDelay={0}>
    <HoverCardTrigger asChild>
      <button
        type="button"
        aria-label={`Citation ${citation.n}: ${citation.sourceTitle}, ${citation.page}${citation.yourNote ? ', your note' : ''}`}
        aria-describedby={open ? descriptionId : undefined}
        onClick={() => onOpen(citation)}
        className="citation-chip-state inline-grid min-h-6 min-w-5 translate-y-0.5 place-items-center rounded-sm border border-transparent bg-surface-3 px-1 align-baseline text-badge tabular-nums text-ink-muted transition-colors duration-fade-slow hover:bg-surface-4 hover:text-ink focus-visible:focus-ring motion-reduce:transition-none"
      >{citation.n}</button>
    </HoverCardTrigger>
    <HoverCardContent id={descriptionId} className="citation-preview-width flex flex-col gap-3">
      <div className="flex min-w-0 items-baseline gap-2">
        {citation.yourNote && <Icon name="note" size={16} label="Your note" className="shrink-0 text-ink-muted" />}
        <span className="truncate text-label font-medium text-ink">{citation.yourNote ? `Your note · ${citation.sourceTitle}` : citation.sourceTitle}</span>
        <span className="shrink-0 text-meta text-ink-subtle">{citation.page}</span>
      </div>
      {citation.stale && <p className="m-0 flex items-center gap-2 text-meta text-ink-muted"><Icon name="alert-triangle" size={16} />This Source has changed since. Showing the saved quote.</p>}
      <blockquote className="m-0 line-clamp-8 border-l-2 border-accent pl-3 text-body text-ink"><MathText text={citation.quote} /></blockquote>
      <span className="text-caption text-ink-muted">Click to open the Source</span>
    </HoverCardContent>
  </HoverCard>
}
