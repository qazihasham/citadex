import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Source } from '../../shared/citadex'
import type { VideoArtifact } from '../../shared/video'
import { videoRenderPlan } from '../../shared/video-render-plan'
import { Alert, IconButton, Menu, PanelHeader, TranscriptChapter, TranscriptLine, TruncatedText, VerificationReport, verificationReportProps, VideoPlayer, type Citation } from './components'

type VideoViewProps = { video: VideoArtifact; sources: Source[]; onBack: () => void; onOpenSource: (id: string, page: number, quote: string) => void }
type Format = 'landscape' | 'portrait'

const formatLabels: Record<Format, string> = { landscape: '16:9', portrait: '9:16' }

export function VideoView({ video, sources, onBack, onOpenSource }: VideoViewProps) {
  const [time, setTime] = useState(0)
  const [transcriptShown, setTranscriptShown] = useState(true)
  const [seekTo, setSeekTo] = useState<{ time: number; play?: boolean }>()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const onTime = useCallback((value: number) => { setTime(value); setSeekTo(undefined) }, [])
  const saved = (['landscape', 'portrait'] as const).filter(format => video.formats[format])
  // The landscape video is shown when both were saved (the 9:16 switch comes later).
  const shown: Format = saved.includes('landscape') ? 'landscape' : saved[0] ?? 'landscape'

  // The saved narration timings run back to back; the video clock adds the lead-in and slide pauses, so ask the render plan.
  const plan = useMemo(() => videoRenderPlan(video.script, video.timings, shown), [video.script, video.timings, shown])
  const chapters = useMemo(() => video.script.chapters.map(chapter => ({ slideIndex: chapter.slideIndex, title: chapter.title,
    time: plan.slides.find(slide => slide.slideIndex === chapter.slideIndex)?.enterSeconds ?? 0 })), [video.script, plan])
  const citations = new Map<string, Citation & { sourceId: string; pageNumber: number }>()
  const lines = useMemo(() => plan.sentences.map(timed => ({ timed, sentence: video.script.narration.flatMap(slide => slide.sentences).find(item => item.id === timed.sentenceId)! })), [plan, video.script])
  const rows = lines.map(({ timed, sentence }) => ({ start: timed.startSeconds, end: timed.endSeconds, slideIndex: timed.slideIndex,
    units: [{ text: sentence.text, citations: sentence.citations.map(citation => {
      const id = JSON.stringify([citation.sourceId, citation.passage.page, citation.passage.text])
      if (!citations.has(id)) {
        const source = sources.find(item => item.id === citation.sourceId)
        citations.set(id, { id, n: citations.size + 1, sourceTitle: source?.title ?? 'Source unavailable', page: `p. ${citation.passage.page}`, quote: citation.quote,
          sourceId: citation.sourceId, pageNumber: citation.passage.page, yourNote: citation.yourNote ?? source?.yourNote, figureId: citation.figureId, stale: !source })
      }
      return citations.get(id)!
    }) }] }))
  const activeLine = rows.findIndex(row => row.start <= time && time < row.end)

  const transcript = useRef<HTMLOListElement>(null)
  const manualScrollAt = useRef(-Infinity)
  const markManualScroll = () => { manualScrollAt.current = Date.now() }
  useEffect(() => {
    if (activeLine < 0 || Date.now() - manualScrollAt.current < 4000) return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    transcript.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' })
  }, [activeLine])

  const exportVideo = async (format: Format) => {
    if (exporting) return
    setExporting(true)
    setExportError(null)
    try { await window.citadex.artifacts.exportVideo(video.id, format) }
    catch (cause) { setExportError(cause instanceof Error ? cause.message : 'Try exporting again and choose another save location.') }
    finally { setExporting(false) }
  }

  const reportProps = verificationReportProps(video.report, sources)

  const menuItems = saved.length > 1
    ? saved.map(format => ({ label: `Export MP4 (${formatLabels[format]})`, disabled: exporting, onSelect: () => { void exportVideo(format) } }))
    : [{ label: 'Export MP4', disabled: exporting, onSelect: () => { void exportVideo(shown) } }]

  return <div data-player-shortcut-scope className="contents">
    <PanelHeader headingId="video-title" dataArea="video-header" title={<TruncatedText text={video.title} />} actions={<>
      <Menu label="Export" triggerIcon="download" align="end" items={menuItems} />
      <IconButton icon="arrow-left" label="Back to the Chat" onClick={onBack} />
    </>} />
    {exportError && <div className="shrink-0 p-4"><Alert tone="danger" title="Export failed" onDismiss={() => setExportError(null)}>{exportError}</Alert></div>}
    <div className="shrink-0 px-4 pt-4">
      <div className="mx-auto w-full min-w-0 max-w-measure">
        <VideoPlayer src={`citadex-media://artifacts/${video.id}/video-${shown}.mp4`} title={video.title} format={shown} chapters={chapters.map(({ time: start, title }) => ({ time: start, title }))}
          onTime={onTime} seekTo={seekTo} transcriptShown={transcriptShown} onTranscriptToggle={setTranscriptShown} />
      </div>
    </div>
    {transcriptShown && <div className="min-h-0 flex-1 overflow-y-auto p-4" onWheel={markManualScroll} onTouchMove={markManualScroll} onPointerDown={event => { if (event.target === event.currentTarget) markManualScroll() }} onKeyDown={event => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) markManualScroll() }}>
      <div className="mx-auto flex w-full min-w-0 max-w-measure flex-col gap-4">
        <ol ref={transcript} aria-label="Transcript" className="m-0 list-none p-0">
          {rows.map((row, index) => {
            const chapter = chapters.find(item => item.slideIndex === row.slideIndex)
            const firstOfSlide = index === 0 || rows[index - 1].slideIndex !== row.slideIndex
            return [
              chapter && firstOfSlide && <TranscriptChapter key={`chapter-${row.slideIndex}`} title={chapter.title} />,
              <TranscriptLine key={index} host="Presenter" start={row.start} active={index === activeLine} units={row.units} onSeek={start => setSeekTo({ time: start, play: true })} onOpenCitation={citation => {
                const target = citations.get(citation.id ?? '')
                if (target) onOpenSource(target.sourceId, target.pageNumber, target.quote)
              }} />,
            ]
          })}
        </ol>
        <VerificationReport {...reportProps} />
      </div>
    </div>}
  </div>
}
