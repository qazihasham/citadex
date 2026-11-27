import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DeckSlide, ThemeValues } from '../../../shared/deck'
import { canvasSize, prepareScene, renderDeckPage } from '../scene'
import { Button } from './Button'
import { CitationChip, type Citation } from './CitationChip'
import { IconButton } from './IconButton'
import { Skeleton } from './Skeleton'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

export type SlideViewerProps = {
  title: string
  artifactId: string
  pages: DeckSlide[]
  theme: ThemeValues
  format: 'landscape' | 'portrait'
  page: number
  onPageChange: (page: number) => void
  onOpenCitation: (citation: Citation) => void
}
type SceneCitationMarker = { element: HTMLElement; marker: string }
type PositionedCitationMarker = SceneCitationMarker & { left: number; top: number }

const rememberedPages = new Map<string, number>()

export function SlideViewer({ title, artifactId, pages, theme, format, page, onPageChange, onOpenCitation }: SlideViewerProps) {
  const viewerRef = useRef<HTMLElement>(null)
  const sceneHostRef = useRef<HTMLDivElement>(null)
  const pageBoxRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [ready, setReady] = useState(false)
  const [drawFailed, setDrawFailed] = useState(false)
  const [sceneMarkers, setSceneMarkers] = useState<SceneCitationMarker[]>([])
  const [positionedMarkers, setPositionedMarkers] = useState<PositionedCitationMarker[]>([])
  const [keyboardScroll, setKeyboardScroll] = useState(false)
  const safePage = Math.max(0, Math.min(page, pages.length - 1))
  const dimensions = canvasSize(format)
  const slide = pages[safePage]
  const citationByMarker = useMemo(() => new Map(slide?.citations.map(citation => [citation.marker, citation]) ?? []), [slide])
  const remember = useCallback((nextPage: number) => {
    if (pages.length) onPageChange(Math.max(0, Math.min(nextPage, pages.length - 1)))
  }, [onPageChange, pages.length])

  useEffect(() => {
    if (!rememberedPages.has(artifactId)) rememberedPages.set(artifactId, safePage)
    else if (rememberedPages.get(artifactId) !== safePage) onPageChange(rememberedPages.get(artifactId) ?? safePage)
  // The initial page is restored only on first mount for this Artifact.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifactId])

  useEffect(() => { rememberedPages.set(artifactId, safePage) }, [artifactId, safePage])

  useEffect(() => {
    const box = pageBoxRef.current
    if (!box) return
    const measure = () => {
      const bounds = box.getBoundingClientRect()
      setScale(Math.min(bounds.width / dimensions.width, bounds.height / dimensions.height) || 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [dimensions.width, dimensions.height, format])

  useEffect(() => {
    const host = sceneHostRef.current
    if (!host || !pages.length) return
    setReady(false)
    setDrawFailed(false)
    setSceneMarkers([])
    setPositionedMarkers([])
    host.replaceChildren()
    try {
      const deck = { id: artifactId, title, theme, style: {}, slides: pages }
      const scene = renderDeckPage(deck, safePage, { aspect: format }, host.ownerDocument)
      host.append(scene)
      let cancelled = false
      void prepareScene(scene).then(() => {
        if (cancelled) return
        const foundMarkers = Array.from(host.querySelectorAll<HTMLElement>('.scene-citation')).map(element => {
          element.style.visibility = 'hidden'
          return { element, marker: element.textContent?.replaceAll('[', '').replaceAll(']', '') ?? '' }
        })
        setSceneMarkers(foundMarkers)
        setReady(true)
      }).catch(() => { if (!cancelled) setDrawFailed(true) })
      return () => { cancelled = true }
    } catch {
      queueMicrotask(() => setDrawFailed(true))
    }
  }, [artifactId, format, pages, safePage, theme, title])

  const measureMarkers = (host: HTMLDivElement, foundMarkers: SceneCitationMarker[], currentScale: number) => {
    if (!currentScale) { setPositionedMarkers([]); return }
    const hostRect = host.getBoundingClientRect()
    setPositionedMarkers(foundMarkers.map(entry => {
      const element = entry.element
      const rect = element.getBoundingClientRect()
      return { ...entry, left: (rect.left - hostRect.left) / currentScale, top: (rect.top - hostRect.top) / currentScale }
    }))
  }

  useEffect(() => {
    if (!ready || !sceneHostRef.current) return
    measureMarkers(sceneHostRef.current, sceneMarkers, scale)
  }, [ready, sceneMarkers, scale])

  useEffect(() => {
    const strip = stripRef.current
    const selected = strip?.querySelector<HTMLElement>('[aria-selected="true"]')
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: keyboardScroll ? 'instant' : 'smooth' })
  }, [safePage, keyboardScroll])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return
    const delta = event.key === 'ArrowRight' || event.key === 'PageDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'PageUp' ? -1 : 0
    if (delta) { event.preventDefault(); setKeyboardScroll(true); remember(safePage + delta) }
    else if (event.key === 'Home') { event.preventDefault(); setKeyboardScroll(true); remember(0) }
    else if (event.key === 'End') { event.preventDefault(); setKeyboardScroll(true); remember(pages.length - 1) }
  }

  const whyPicture = slide?.picture?.kind === 'source-figure' && slide.picture.reason ? slide.picture : undefined
  const isLandscapeSideStrip = format === 'landscape'
  const citationForMarker = (marker: string): Citation | undefined => {
    const item = citationByMarker.get(marker)
    if (!item) return undefined
    const citation = item.citation
    return { id: `${item.sourceId}-${marker}`, n: Number.parseInt(marker, 10) || 1, quote: citation?.quote ?? '', sourceTitle: item.label, page: citation ? `p. ${citation.passage.page}` : '', figureId: citation?.figureId, yourNote: citation?.yourNote }
  }

  return <section ref={viewerRef} data-area="slide-viewer" aria-label={`Slides: ${title}`} tabIndex={0} onKeyDown={handleKeyDown} className="flex h-full min-h-0 flex-col bg-bg outline-none focus-visible:focus-ring">
    <div className={`flex min-h-0 flex-1 gap-6 p-6 max-compact:p-4 ${isLandscapeSideStrip ? 'max-panel-stack:flex-col' : 'flex-col'}`}>
      {pages.length > 0 && <div ref={stripRef} role="listbox" aria-label="Pages" aria-orientation={isLandscapeSideStrip ? 'vertical' : 'horizontal'} className={`flex shrink-0 gap-2 p-1 ${isLandscapeSideStrip ? 'w-slide-strip flex-col items-start overflow-y-auto overflow-x-hidden max-panel-stack:order-2 max-panel-stack:w-full max-panel-stack:flex-row max-panel-stack:overflow-x-auto max-panel-stack:overflow-y-hidden' : 'order-2 w-full flex-row overflow-x-auto overflow-y-hidden'}`} onKeyDown={event => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault()
          const step = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1
          const next = Math.max(0, Math.min(pages.length - 1, safePage + step))
          setKeyboardScroll(true)
          remember(next)
          stripRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[next]?.focus()
        }
      }}>
        {pages.map((item, index) => <button key={`${index}-${item.title}`} type="button" role="option" aria-selected={index === safePage} aria-label={`Slide ${index + 1}: ${item.title}`} tabIndex={index === safePage ? 0 : -1} onClick={() => { setKeyboardScroll(false); remember(index) }} className={`relative w-slide-thumb shrink-0 overflow-hidden rounded-sm border border-line bg-surface-1 outline-none focus-visible:focus-ring ${index === safePage ? '' : 'fine-hover:border-line-strong'}`} style={{ aspectRatio: format === 'landscape' ? '16 / 9' : '9 / 16', ...(index === safePage ? { outline: 'var(--ring-width) solid var(--accent)', outlineOffset: 'var(--ring-offset)' } : {}) }}>
          <Thumbnail index={index} pages={pages} title={title} theme={theme} format={format} />
        </button>)}
      </div>}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3 max-panel-stack:order-1">
        <div ref={pageBoxRef} className="flex min-h-0 min-w-0 flex-1 items-center justify-center self-stretch overflow-hidden">
          {slide && <figure role="group" aria-roledescription="slide" aria-label={`Slide ${safePage + 1} of ${pages.length}: ${slide.title}`} className="relative m-0 overflow-hidden rounded-lg border border-line bg-surface-1" style={{ width: dimensions.width * scale, height: dimensions.height * scale, flex: 'none' }}>
            <div ref={sceneHostRef} className="absolute left-0 top-0 origin-top-left" style={{ width: dimensions.width, height: dimensions.height, transform: `scale(${scale})` }} />
            {ready && positionedMarkers.map((entry, index) => {
              const citation = citationForMarker(entry.marker)
              return citation ? <span key={`${entry.marker}-${index}`} className="absolute z-1" style={{ left: entry.left * scale, top: entry.top * scale }}><CitationChip citation={citation} onOpen={onOpenCitation} /></span> : null
            })}
            {!ready && !drawFailed && <Skeleton aria-label="Loading slide" className="absolute inset-0" />}
            {drawFailed && <div className="absolute inset-0 grid place-items-center text-caption text-ink-muted">This slide couldn't be shown.</div>}
          </figure>}
        </div>
        <div className="flex min-h-8 items-center justify-center gap-2">
          <div className="flex items-center justify-center gap-2">
            <IconButton icon="chevron-left" label="Previous slide" disabled={safePage <= 0} onClick={() => { setKeyboardScroll(false); remember(safePage - 1) }} />
            <span className="w-zoom-field text-center text-meta tabular-nums text-ink-muted">{pages.length ? `${safePage + 1} / ${pages.length}` : '0 / 0'}</span>
            <IconButton icon="chevron-right" label="Next slide" disabled={safePage >= pages.length - 1} onClick={() => { setKeyboardScroll(false); remember(safePage + 1) }} />
          </div>
        </div>
        <div className="flex min-h-control-sm items-center justify-center">
          {whyPicture && <Popover>
            <PopoverTrigger asChild><Button variant="ghost" size="sm" className="h-control-sm text-label">Why this figure?</Button></PopoverTrigger>
            <PopoverContent className="w-popover p-3" side="top" align="center">
              <p className="m-0 text-body text-ink">{whyPicture.reason}</p>
              <p className="mb-0 mt-2 text-caption text-ink-subtle">{whyPicture.credit}</p>
            </PopoverContent>
          </Popover>}
        </div>
      </div>
    </div>
    <span className="sr-only" aria-live="polite" aria-atomic="true">{slide ? `Slide ${safePage + 1} of ${pages.length}: ${slide.title}` : ''}</span>
  </section>
}

function Thumbnail({ index, pages, title, theme, format }: { index: number; pages: DeckSlide[]; title: string; theme: ThemeValues; format: 'landscape' | 'portrait' }) {
  const hostRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!hostRef.current) return
    try {
      const deck = { id: `thumbnail-${index}`, title, theme, style: {}, slides: pages }
      hostRef.current.replaceChildren(renderDeckPage(deck, index, { aspect: format }, hostRef.current.ownerDocument))
    } catch { /* The full page reports rendering failures. */ }
  }, [format, index, pages, theme, title])
  const size = canvasSize(format)
  const boxRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const measure = () => setScale(box.getBoundingClientRect().width / size.width || 0)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [size.width])
  return <div ref={boxRef} className="absolute inset-0 overflow-hidden" aria-hidden="true"><div ref={hostRef} className="absolute left-0 top-0 origin-top-left" style={{ width: size.width, height: size.height, transform: `scale(${scale})` }} /></div>
}
