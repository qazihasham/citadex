import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Podcast, Source } from '../../shared/citadex'
import { IconButton, PanelHeader, PodcastPlayer, TranscriptLine, TruncatedText, VerificationReport, type Citation, type VerificationItem } from './components'

type PodcastViewProps = { podcast: Podcast; sources: Source[]; actions: ReactNode; onBack: () => void; onOpenSource: (id: string, page: number, quote: string) => void }

export function PodcastView({ podcast, sources, actions, onBack, onOpenSource }: PodcastViewProps) {
  const [time, setTime] = useState(0)
  const [transcriptShown, setTranscriptShown] = useState(true)
  const [seekTo, setSeekTo] = useState<{ time: number; play?: boolean }>()
  const onTime = useCallback((value: number) => { setTime(value); setSeekTo(undefined) }, [])
  const activeLine = podcast.lines.findIndex(line => line.start <= time && time < line.end)
  const transcript = useRef<HTMLOListElement>(null)
  const manualScrollAt = useRef(-Infinity)
  const markManualScroll = () => { manualScrollAt.current = Date.now() }
  useEffect(() => {
    if (activeLine < 0 || Date.now() - manualScrollAt.current < 4000) return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    transcript.current?.children[activeLine]?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' })
  }, [activeLine])
  const citations = new Map<string, Citation & { sourceId: string; pageNumber: number }>()
  const lines = podcast.lines.map(line => ({ ...line, units: line.units.map(unit => ({ text: unit.text, citations: unit.citations.map(citation => {
    const id = JSON.stringify([citation.sourceId, citation.passage.page, citation.passage.text])
    if (!citations.has(id)) {
      const source = sources.find(item => item.id === citation.sourceId)
      citations.set(id, { id, n: citations.size + 1, sourceTitle: source?.title ?? 'Source unavailable', page: `p. ${citation.passage.page}`, quote: citation.quote,
        sourceId: citation.sourceId, pageNumber: citation.passage.page, yourNote: citation.yourNote ?? source?.yourNote, figureId: citation.figureId, stale: !source })
    }
    return citations.get(id)!
  }) })) }))
  const report = podcast.report.units
  const repaired = report.filter(unit => unit.outcome === 'shipped' && unit.repairs.length > 0)
  const cut = report.filter(unit => unit.outcome === 'cut')
  const counts = { units: report.length, factual: report.filter(unit => unit.original.kind === 'factual').length,
    connective: report.filter(unit => unit.original.kind === 'connective').length,
    citations: report.reduce((total, unit) => total + unit.original.citations.length, 0),
    passed: report.length - repaired.length - cut.length, repaired: repaired.length, cut: cut.length }
  const items: VerificationItem[] = report.filter(unit => unit.outcome === 'cut' || unit.repairs.length > 0).map(unit => {
    const checks = unit.outcome === 'cut' ? unit.attempts.at(-1)?.checks : unit.attempts.flatMap(attempt => attempt.checks)
    const check = checks?.find(item => !item.passed)
    const evidence = unit.original.citations[0]
    const source = sources.find(item => item.id === evidence?.sourceId)
    return { outcome: unit.outcome === 'cut' ? 'cut' : 'repaired', text: unit.original.text, finalText: unit.attempts.at(-1)?.text,
      reason: check?.check === 'semantic' ? check.reason : check?.issues.join(' ') || 'No supporting passage was found.',
      check: check?.check === 'semantic' ? 'semantic' : 'deterministic', sourceTitle: source?.title, yourNote: evidence?.yourNote ?? source?.yourNote }
  })

  return <div data-player-shortcut-scope className="contents">
    <PanelHeader headingId="podcast-title" title={<TruncatedText text={podcast.title} />} actions={<><IconButton icon="arrow-left" label="Back to the Chat" onClick={onBack} />{actions}</>} />
    <div className="shrink-0 px-4 pt-4">
      <div className="mx-auto w-full min-w-0 max-w-measure">
        <PodcastPlayer src={podcast.audioUrl} title={podcast.title} onTime={onTime} seekTo={seekTo} transcriptShown={transcriptShown} onTranscriptToggle={setTranscriptShown} />
      </div>
    </div>
    {transcriptShown && <div className="min-h-0 flex-1 overflow-y-auto p-4" onWheel={markManualScroll} onTouchMove={markManualScroll} onPointerDown={event => { if (event.target === event.currentTarget) markManualScroll() }} onKeyDown={event => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) markManualScroll() }}>
      <div className="mx-auto flex w-full min-w-0 max-w-measure flex-col gap-4">
        <ol ref={transcript} aria-label="Transcript" className="m-0 list-none p-0">
          {lines.map((line, index) => <TranscriptLine key={index} host={line.voiceName} start={line.start} active={index === activeLine} units={line.units} onSeek={time => setSeekTo({ time, play: true })} onOpenCitation={citation => {
            const target = citations.get(citation.id ?? '')
            if (target) onOpenSource(target.sourceId, target.pageNumber, target.quote)
          }} />)}
        </ol>
        <VerificationReport counts={counts} items={items} checked={podcast.report.checked ?? true} />
      </div>
    </div>}
  </div>
}
