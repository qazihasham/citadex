import { useState } from 'react'
import type { SlidesArtifact } from '../../shared/slides'
import type { Source } from '../../shared/citadex'
import { Alert, IconButton, Menu, PanelHeader, SlideViewer, TruncatedText, VerificationReport, verificationReportProps } from './components'

type SlidesViewProps = { artifact: SlidesArtifact; sources: Source[]; onBack: () => void; onMakeVideo?: () => void; onOpenSource: (id: string, page: number, quote: string) => void }

export function SlidesView({ artifact, sources, onBack, onMakeVideo, onOpenSource }: SlidesViewProps) {
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const exportDeck = async (format: 'pptx' | 'pdf') => {
    if (exporting) return
    setExporting(true)
    setExportError(null)
    try { await window.citadex.artifacts.exportSlides(artifact.id, format) }
    catch (cause) { setExportError(cause instanceof Error ? cause.message : 'Try exporting again and choose another save location.') }
    finally { setExporting(false) }
  }
  const reportProps = verificationReportProps(artifact.report, sources)
  return <>
    <PanelHeader headingId="slides-title" dataArea="slides-header" title={<TruncatedText text={artifact.title} />} actions={<>
      <Menu label="More options" triggerIcon="more" triggerContext={artifact.title} align="end" items={[
        { label: 'Export as PPTX', disabled: exporting, onSelect: () => { void exportDeck('pptx') } },
        { label: 'Export as PDF', disabled: exporting, onSelect: () => { void exportDeck('pdf') } },
        ...(onMakeVideo ? [{ type: 'separator' } as const, { label: 'Make video', onSelect: onMakeVideo }] : []),
      ]} />
      <IconButton icon="arrow-left" label="Back to the Chat" onClick={onBack} />
    </>} />
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {exportError && <div className="p-4"><Alert tone="danger" title="Export failed" onDismiss={() => setExportError(null)}>{exportError}</Alert></div>}
      <div className="min-h-0 flex-1"><SlideViewer title={artifact.title} artifactId={artifact.id} pages={artifact.deck.slides} theme={artifact.deck.theme} format="landscape" page={page} onPageChange={setPage} onOpenCitation={citation => {
        const deckCitation = artifact.deck.slides.flatMap(slide => slide.citations).find(item => citation.id === `${item.sourceId}-${item.marker}`)
        const evidence = deckCitation?.citation
        if (deckCitation && evidence) onOpenSource(deckCitation.sourceId, evidence.passage.page, evidence.quote)
      }} /></div>
      <div className="mx-auto flex w-full max-w-measure flex-col gap-4 p-4"><VerificationReport {...reportProps} /></div>
    </div>
  </>
}
