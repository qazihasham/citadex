import type { VerificationReport as Report } from '../../../main/grounding'
import type { VerificationCounts, VerificationItem } from './VerificationReport'

/** What VerificationReport shows for a saved report: the counts, the repaired and cut items, and whether claims were checked. */
export function verificationReportProps(report: Report, sources: readonly { id: string; title: string; yourNote?: boolean }[]): { counts: VerificationCounts; items: VerificationItem[]; checked: boolean } {
  const units = report.units
  const repaired = units.filter(unit => unit.outcome === 'shipped' && unit.repairs.length > 0)
  const cut = units.filter(unit => unit.outcome === 'cut')
  const counts = { units: units.length, factual: units.filter(unit => unit.original.kind === 'factual').length,
    connective: units.filter(unit => unit.original.kind === 'connective').length,
    citations: units.reduce((total, unit) => total + unit.original.citations.length, 0),
    passed: units.length - repaired.length - cut.length, repaired: repaired.length, cut: cut.length }
  const items: VerificationItem[] = units.filter(unit => unit.outcome === 'cut' || unit.repairs.length > 0).map(unit => {
    const checks = unit.outcome === 'cut' ? unit.attempts.at(-1)?.checks : unit.attempts.flatMap(attempt => attempt.checks)
    const check = checks?.find(item => !item.passed)
    const evidence = unit.original.citations[0]
    const source = sources.find(item => item.id === evidence?.sourceId)
    return { outcome: unit.outcome === 'cut' ? 'cut' : 'repaired', text: unit.original.text, finalText: unit.attempts.at(-1)?.text,
      reason: check?.check === 'semantic' ? check.reason : check?.issues.join(' ') || 'No supporting passage was found.',
      check: check?.check === 'semantic' ? 'semantic' : 'deterministic', sourceTitle: source?.title, yourNote: evidence?.yourNote ?? source?.yourNote }
  })
  return { counts, items, checked: report.checked ?? true }
}
