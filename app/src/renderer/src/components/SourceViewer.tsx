import { useEffect, useMemo, useRef, useState } from 'react'
import { GlobalWorkerOptions, getDocument, TextLayer, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Alert } from './Alert'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { ZoomField, type ZoomValue } from './ZoomField'
import { Skeleton } from './Skeleton'
import { findQuote } from '../../../shared/quote-matching'
import { Tabs } from './Tabs'
import { FigureGrid, type Figure } from './FigureGrid'
import { MathText } from './Equation'
import { TruncatedText } from './TruncatedText'
import type { SourceEnrichment } from '../../../shared/citadex'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type SourceTextBlock = { location: string; text: string }
type SourceViewerProps = {
  title: string
  kind: 'pdf' | 'text' | 'missing'
  onBack: () => void
  backLabel?: string
  page?: number
  quote?: string
  file?: string
  blocks?: SourceTextBlock[]
  missingMessage?: string
  onLocate?: () => void
  onRemove?: () => void
  sourceId?: string
  enrichment?: SourceEnrichment | null
}

export function SourceViewer(props: SourceViewerProps) {
  const [page, setPage] = useState(props.page ?? 1)
  const [zoom, setZoom] = useState<ZoomValue>('fit')
  const [fitPercent, setFitPercent] = useState(100)
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState(false)
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [quoteFound, setQuoteFound] = useState<boolean | null>(null)
  const [tabSelection, setTabSelection] = useState({ sourceId: props.sourceId, value: 'pages' })
  const activeTab = tabSelection.sourceId === props.sourceId ? tabSelection.value : 'pages'
  const setActiveTab = (value: string) => setTabSelection({ sourceId: props.sourceId, value })
  const [loadedFigures, setLoadedFigures] = useState<{ sourceId: string; items: Figure[] } | null>(null)
  const figuresLoaded = loadedFigures?.sourceId === props.sourceId
  const figures = loadedFigures && loadedFigures.sourceId === props.sourceId ? loadedFigures.items : []
  const scroller = useRef<HTMLDivElement>(null)
  const pageRefs = useRef(new Map<number, HTMLElement>())
  const textMatch = useMemo(() => {
    if (props.kind !== 'text' || !props.quote) return null
    const block = (props.blocks ?? []).find(item => findQuote(item.text, props.quote!) !== null)
    return block ? { block, match: findQuote(block.text, props.quote) } : null
  }, [props.blocks, props.kind, props.quote])

  useEffect(() => {
    if (props.kind !== 'pdf' || !props.file) return
    let active = true
    const timer = window.setTimeout(() => { if (active) setShowSkeleton(true) }, 300)
    const loading = getDocument({ url: props.file, useSystemFonts: true })
    loading.promise.then(pdf => { clearTimeout(timer); if (active) { setShowSkeleton(false); setDocument(pdf) } }).catch(() => { clearTimeout(timer); if (active) setError(true) })
    return () => { active = false; clearTimeout(timer); void loading.destroy() }
  }, [props.file, props.kind])

  useEffect(() => {
    if (props.kind !== 'pdf' || !document) return
    pageRefs.current.get(page)?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [document, page, props.kind, zoom])

  const maxPage = document?.numPages ?? 1
  useEffect(() => {
    if (activeTab !== 'figures' || figuresLoaded || !props.sourceId) return
    let active = true
    void window.citadex.library.figures(props.sourceId).then(items => {
      if (active) setLoadedFigures({ sourceId: props.sourceId!, items })
    }).catch(() => { if (active) setLoadedFigures({ sourceId: props.sourceId!, items: [] }) })
    return () => { active = false }
  }, [activeTab, figuresLoaded, props.sourceId])
  const changeZoom = (direction: -1 | 1) => {
    setZoom(current => {
      const percentage = current === 'fit' ? fitPercent : current
      const steps = [25, 50, 75, 100, 125, 150, 200, 300, 400]
      return direction < 0 ? [...steps].reverse().find(step => step < percentage) ?? 25 : steps.find(step => step > percentage) ?? 400
    })
  }

  return <section aria-label={props.title} data-area="source-viewer" className="@container/source-viewer flex h-full min-h-0 min-w-0 flex-col bg-bg text-ink" onKeyDown={event => {
    if (props.kind !== 'pdf' || !event.ctrlKey) return
    if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(1) }
    if (event.key === '-') { event.preventDefault(); changeZoom(-1) }
  }}>
    <header className="sticky top-0 z-sticky flex shrink-0 flex-col border-b border-line bg-surface-1 px-4">
      <div className="source-viewer-wide:flex source-viewer-wide:items-center source-viewer-wide:gap-3">
      <div className="flex min-h-14 min-w-0 items-center gap-3 source-viewer-wide:flex-1">
        <IconButton icon="arrow-left" label={props.backLabel ?? 'Back to chat'} onClick={props.onBack} />
        <h1 className="m-0 min-w-0 flex-1 text-panel-title"><TruncatedText className="block min-w-0" text={props.title} /></h1>
      </div>
      {props.kind === 'pdf' && <div role="toolbar" aria-label="Source viewer" aria-hidden={activeTab !== 'pages'} inert={activeTab !== 'pages'} className={`flex min-h-14 flex-wrap items-center justify-between gap-2 pb-2 source-viewer-wide:shrink-0 source-viewer-wide:gap-1 source-viewer-wide:pb-0 ${activeTab !== 'pages' ? 'invisible' : ''}`}>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton icon="chevron-up" label="Previous page" disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} />
          <span aria-live="polite" aria-atomic="true" className="whitespace-nowrap text-meta text-ink-muted">Page {page} of {document?.numPages ?? '…'}</span>
          <IconButton icon="chevron-down" label="Next page" disabled={page >= maxPage} onClick={() => setPage(value => Math.min(maxPage, value + 1))} />
        </div>
        <ZoomField value={zoom} fitPercent={fitPercent} onChange={setZoom} />
      </div>}
      </div>
      {props.kind === 'pdf' && <Tabs label="Source viewer pages and figures" items={[{ value: 'pages', label: 'Pages' }, { value: 'figures', label: 'Figures' }]} value={activeTab} onChange={setActiveTab} />}
    </header>
    {props.kind === 'missing' ? <div className="flex flex-col gap-3 p-6"><Alert tone="danger" title={props.missingMessage ?? `Can't find ${props.title}`}>{props.onLocate ? 'Locate the file to continue reading this Notebook-only Source.' : 'Check that the Source is still in your Library.'}</Alert><div className="flex flex-wrap gap-2">{props.onLocate && <Button variant="tonal" onClick={props.onLocate}>Locate file…</Button>}{props.onRemove && <Button variant="ghost" onClick={props.onRemove}>Remove from Notebook</Button>}</div></div> : props.kind === 'pdf' ? activeTab === 'figures' ? <div className="min-h-0 flex-1 overflow-auto px-4 py-6"><FigureGrid figures={figures} state={figures.length ? 'ready' : props.enrichment?.state === 'queued' || props.enrichment?.state === 'running' ? 'finding' : 'empty'} onOpen={targetPage => { setActiveTab('pages'); setPage(targetPage) }} /></div> : <div ref={scroller} tabIndex={0} aria-label="PDF pages" className="min-h-0 flex-1 overflow-auto px-6 py-4 focus-visible:focus-ring" onKeyDown={event => {
      if (event.key === 'PageDown') { event.preventDefault(); setPage(value => Math.min(maxPage, value + 1)) }
      if (event.key === 'PageUp') { event.preventDefault(); setPage(value => Math.max(1, value - 1)) }
      if (event.key === 'Home') { event.preventDefault(); setPage(1) }
      if (event.key === 'End') { event.preventDefault(); setPage(maxPage) }
      if (event.key === 'Escape') props.onBack()
    }}>
      {error ? <Alert tone="danger" title="This PDF couldn't be read.">Choose another Source to continue.</Alert>
        : showSkeleton && <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4"><Skeleton aria-label="Loading PDF page" className="pdf-page-placeholder w-full" /><Skeleton className="pdf-page-placeholder w-full" /></div>}
      {document && props.quote && quoteFound === false && <div className="mx-auto mb-4 max-w-measure"><Alert tone="warning" title="Couldn't mark the passage on this page. The citation's quote is shown below."><blockquote className="m-0">{props.quote}</blockquote></Alert></div>}
      {document && <div className="mx-auto flex max-w-full flex-col items-center gap-4">{Array.from({ length: document.numPages }, (_, index) => <PdfPage key={`${index + 1}-${zoom}`} document={document} number={index + 1} activePage={page} zoom={zoom} quote={index + 1 === (props.page ?? 1) ? props.quote : undefined} onQuoteMatch={setQuoteFound} onFitPercent={setFitPercent} pageRef={element => { if (element) pageRefs.current.set(index + 1, element) }} />)}</div>}
    </div> : <div className="min-h-0 flex-1 overflow-auto px-4 py-6">
      {props.quote && !textMatch && <div className="mx-auto mb-4 max-w-measure"><Alert tone="warning" title="Couldn't mark the passage on this page. The citation's quote is shown below."><blockquote className="m-0">{props.quote}</blockquote></Alert></div>}
      <div className="mx-auto max-w-measure">
        {groupBlocks(props.blocks ?? []).map(([location, blocks]) => <section key={location || 'unlocated'} aria-label={location || undefined} className={location ? 'mb-8' : ''}>
          {location && <h2 className="mb-3 mt-8 text-panel-title text-ink">{location}</h2>}
          <div className="flex flex-col gap-4">{blocks.map((block, index) => {
            const match = textMatch?.block === block ? textMatch.match : null
            return <p key={`${location}-${index}`} className="m-0 whitespace-pre-wrap text-body-lg text-ink"><MathText text={block.text} highlight={match ?? undefined} /></p>
          })}</div>
        </section>)}
      </div>
    </div>}
  </section>
}

function groupBlocks(blocks: SourceTextBlock[]) {
  const groups = new Map<string, SourceTextBlock[]>()
  for (const block of blocks) groups.set(block.location, [...(groups.get(block.location) ?? []), block])
  return [...groups]
}

function PdfPage({ document, number, activePage, zoom, quote, onQuoteMatch, onFitPercent, pageRef }: { document: PDFDocumentProxy; number: number; activePage: number; zoom: ZoomValue; quote?: string; onQuoteMatch: (found: boolean) => void; onFitPercent: (percent: number) => void; pageRef: (element: HTMLElement | null) => void }) {
  const container = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })

  useEffect(() => {
    let active = true
    let pdfPage: PDFPageProxy | undefined
    let textLayer: TextLayer | undefined
    let renderTask: ReturnType<PDFPageProxy['render']> | undefined
    void document.getPage(number).then(async page => {
      pdfPage = page
      if (!active || !container.current || !canvas.current || !layer.current) return
      const availableWidth = (container.current.closest('[aria-label="PDF pages"]')?.clientWidth ?? 848) - 48
      const fitScale = Math.max(0.1, availableWidth / page.getViewport({ scale: 1 }).width)
      onFitPercent(Math.round(fitScale * 72 / 96 * 100))
      const viewport = page.getViewport({ scale: zoom === 'fit' ? fitScale : 96 / 72 * zoom / 100 })
      setDimensions({ width: viewport.width, height: viewport.height })
      const pixelRatio = window.devicePixelRatio || 1
      canvas.current.width = Math.ceil(viewport.width * pixelRatio)
      canvas.current.height = Math.ceil(viewport.height * pixelRatio)
      canvas.current.style.width = `${viewport.width}px`
      canvas.current.style.height = `${viewport.height}px`
      const context = canvas.current.getContext('2d')
      if (!context) return
      renderTask = page.render({
        canvas: canvas.current,
        canvasContext: context,
        viewport,
        transform: [pixelRatio, 0, 0, pixelRatio, 0, 0],
        background: 'white',
      })
      await renderTask.promise
      if (!active || !layer.current) return
      const textContent = await page.getTextContent()
      if (!active || !layer.current) return
      layer.current.replaceChildren()
      layer.current.style.setProperty('--total-scale-factor', String(viewport.scale * viewport.userUnit))
      textLayer = new TextLayer({ textContentSource: textContent, container: layer.current, viewport })
      layer.current.style.width = `${viewport.width}px`
      layer.current.style.height = `${viewport.height}px`
      await textLayer.render()
      if (quote) onQuoteMatch(findQuote(textLayer.textContentItemsStr.join(' '), quote) !== null)
      markPdfQuote(layer.current, textLayer.textDivs, textLayer.textContentItemsStr, quote)
      const marker = layer.current.querySelector('mark')
      const scroller = container.current.closest('[aria-label="PDF pages"]')
      if (marker && scroller) {
        const markerTop = marker.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
        scroller.scrollTop = markerTop - scroller.clientHeight / 3
      }
    }).catch(() => undefined)
    return () => { active = false; renderTask?.cancel(); textLayer?.cancel(); pdfPage?.cleanup() }
  }, [document, number, onFitPercent, onQuoteMatch, quote, zoom])

  return <article ref={element => { pageRef(element) }} aria-label={`Page ${number}`} aria-current={activePage === number ? 'page' : undefined} className="pdf-page-placeholder relative shrink-0 overflow-hidden rounded-sm border border-line bg-on-saturated" style={{ width: dimensions.width || '100%', ...(dimensions.height ? { height: dimensions.height } : {}) }}>
    <div ref={container} className="relative size-full">
      <canvas ref={canvas} className="block" />
      <div ref={layer} className="pdf-text-layer absolute inset-0 select-text text-transparent" />
    </div>
  </article>
}

function markPdfQuote(container: HTMLDivElement, textDivs: HTMLElement[], strings: string[], quote?: string) {
  if (!quote) return
  const text = strings.map(value => `${value} `).join('')
  const match = findQuote(text, quote)
  if (!match) return
  let cursor = 0
  textDivs.forEach((div, index) => {
    const value = strings[index] ?? ''
    const start = cursor
    const end = start + value.length
    cursor = end + 1
    if (match.start >= end || match.end <= start || !value) return
    const rangeStart = findTextPoint(div, Math.max(0, match.start - start))
    const rangeEnd = findTextPoint(div, Math.min(value.length, match.end - start))
    if (!rangeStart || !rangeEnd) return
    const range = document.createRange()
    range.setStart(rangeStart.node, rangeStart.offset)
    range.setEnd(rangeEnd.node, rangeEnd.offset)
    const mark = document.createElement('mark')
    mark.setAttribute('aria-label', 'Cited passage')
    mark.className = 'bg-passage text-inherit'
    mark.append(range.extractContents())
    range.insertNode(mark)
  })
  container.dataset.passageMarked = 'true'
}

function findTextPoint(element: HTMLElement, offset: number) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let remaining = offset
  let last: Text | null = null
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    last = node
    if (remaining <= node.length) return { node, offset: remaining }
    remaining -= node.length
  }
  return last ? { node: last, offset: last.length } : null
}
