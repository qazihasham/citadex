import { useState } from 'react'
import { Icon } from './Icon'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible'

export type VerificationCounts = { units: number; factual: number; connective: number; citations: number; passed: number; repaired: number; cut: number }
export type VerificationItem = { outcome: 'repaired' | 'cut'; text: string; finalText?: string; reason: string; check: 'deterministic' | 'semantic'; sourceTitle?: string; yourNote?: boolean }
type VerificationReportProps = { counts: VerificationCounts; items: VerificationItem[]; checked?: boolean }

export function VerificationReport({ counts, items, checked = true }: VerificationReportProps) {
  const [open, setOpen] = useState(false)
  const repaired = items.filter(item => item.outcome === 'repaired')
  const cut = items.filter(item => item.outcome === 'cut')
  const checkedCount = counts.passed + counts.repaired + counts.cut
  return <section aria-labelledby="verification-report-heading" className="rounded-2xl border border-line bg-surface-1 p-4 compact:p-5">
    <h2 id="verification-report-heading" className="m-0 text-panel-title font-semibold text-ink">Verification report</h2>
    {!checked ? <p className="m-0 mt-2 text-meta tabular-nums text-ink-muted">Not checked · claims were not compared with their Sources · {counts.units} {counts.units === 1 ? 'unit' : 'units'} · {counts.factual} factual · {counts.citations} citations</p> : <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button type="button" aria-expanded={open} className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-meta tabular-nums text-ink-muted fine-hover:bg-hover focus-visible:focus-ring">
          <span>{counts.units} {counts.units === 1 ? 'unit' : 'units'} · {counts.factual} factual, {checkedCount} checked · {counts.repaired} repaired · {counts.cut} cut</span>
          <Icon name="chevron-down" size={18} className={`shrink-0 transition-transform duration-press ease-citadex ${open ? 'rotate-180' : ''} motion-reduce:transition-none`} />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {repaired.length > 0 && <ReportGroup title="Repaired" items={repaired} />}
        {cut.length > 0 && <ReportGroup title="Cut" items={cut} />}
      </CollapsibleContent>
    </Collapsible>}
  </section>
}

function ReportGroup({ title, items }: { title: 'Repaired' | 'Cut'; items: VerificationItem[] }) {
  return <div className="mt-5">
    <h3 className="mb-2 mt-0 text-overline font-semibold text-ink-muted">{title}</h3>
    <ul className="m-0 list-none divide-y divide-line p-0">
      {items.map((item, index) => <li key={`${item.outcome}-${index}`} className="flex gap-3 py-3">
        <Icon name={item.outcome === 'repaired' ? 'edit' : 'scissors'} size={20} className="mt-0.5 text-ink-muted" />
        <div className="min-w-0 text-body text-ink">
          {item.outcome === 'repaired' ? <><span className="sr-only">Removed: </span><del className="text-ink-subtle no-underline">{item.text}</del>{' '}<span className="sr-only">Replaced with: </span><ins className="no-underline">{item.finalText}</ins></> : <><span className="sr-only">Removed: </span><del className="text-ink-subtle no-underline">{item.text}</del></>}
          <p className="mb-0 mt-1 text-caption text-ink-muted">{item.reason} · {item.check === 'deterministic' ? 'Number check' : 'Meaning check'}</p>
          {item.sourceTitle && <p className="mb-0 mt-1 text-caption text-ink-muted">{item.yourNote ? `Your note · ${item.sourceTitle}` : item.sourceTitle}</p>}
        </div>
      </li>)}
    </ul>
  </div>
}
