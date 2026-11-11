import { CitationChip, type Citation } from './CitationChip'
import type { ChatUnit } from './ChatMessage'
import { formatDuration } from './PodcastPlayer'
import { Icon } from './Icon'

type TranscriptUnit = Pick<ChatUnit, 'text' | 'paragraphBreak'> & { citations?: Citation[] }
type TranscriptLineProps = { host: string; units: TranscriptUnit[]; start: number; active: boolean; onSeek: (time: number) => void; onOpenCitation?: (citation: Citation) => void }

export function TranscriptLine({ host, units, start, active, onSeek, onOpenCitation = () => {} }: TranscriptLineProps) {
  return <li aria-current={active ? 'true' : undefined} className={`flex flex-col gap-4 rounded-lg px-4 py-3 compact:flex-row ${active ? 'border-l-2 border-accent bg-passage' : 'border-l-2 border-transparent'}`}>
    <button type="button" aria-label={`Play from ${formatDuration(start)}, ${host}`} onClick={() => onSeek(start)} className="group flex w-24 shrink-0 flex-col items-start rounded-sm text-left focus-visible:focus-ring">
      <span className="text-label font-semibold text-ink">{host}</span>
      <span className="flex items-center gap-1 text-caption tabular-nums text-ink-subtle"><span>{formatDuration(start)}</span><Icon name="play" size={16} className="hidden text-ink-muted group-hover:block" /></span>
    </button>
    <p
      className="m-0 min-w-0 max-w-measure text-body text-ink"
      onClick={(event) => {
        const target = event.target
        if (target instanceof Element && target.closest('button, a, [role="button"]')) return

        const selection = window.getSelection()
        if (selection && !selection.isCollapsed) {
          for (let index = 0; index < selection.rangeCount; index += 1) {
            if (selection.getRangeAt(index).intersectsNode(event.currentTarget)) return
          }
        }

        onSeek(start)
      }}
    >{units.map((unit, unitIndex) => <span key={`${unitIndex}-${unit.text}`}>{unitIndex > 0 ? ' ' : null}{unit.text}{unit.citations?.map((citation, citationIndex) => <span key={citation.id ?? `${citationIndex}-${citation.n}`} className="ml-1 inline-flex"><CitationChip citation={citation} onOpen={onOpenCitation} /></span>)}</span>)}</p>
  </li>
}
