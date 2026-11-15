import { useState } from 'react'
import type { SlidesArtifact } from '../../shared/slides'
import type { Source } from '../../shared/citadex'
import { Alert, IconButton, Menu, PanelHeader, SlideViewer, TruncatedText, VerificationReport, type VerificationItem } from './components'

type SlidesViewProps = { artifact: SlidesArtifact; sources: Source[]; onBack: () => void; onOpenSource: (id: string, page: number, quote: string) => void }

export function SlidesView({ artifact, sources, onBack, onOpenSource }: SlidesViewProps) {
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
  const report = artifact.report.units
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
  return <>
    <PanelHeader headingId="slides-title" dataArea="slides-header" title={<TruncatedText text={artifact.title} />} actions={<>
      <Menu label="Export" triggerIcon="download" align="end" items={[
        { label: 'Export as PPTX', disabled: exporting, onSelect: () => { void exportDeck('pptx') } },
        { label: 'Export as PDF', disabled: exporting, onSelect: () => { void exportDeck('pdf') } },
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
      <div className="mx-auto flex w-full max-w-measure flex-col gap-4 p-4"><VerificationReport counts={counts} items={items} checked={artifact.report.checked ?? true} /></div>
    </div>
  </>
}
