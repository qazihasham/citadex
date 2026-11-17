import { expect, test } from 'vitest'
import type { VerificationReport } from '../../../main/grounding'
import { verificationReportProps } from './verification-report-props'

const citation = { sourceId: 'source-1', passage: { page: 2, text: 'Passage.' }, quote: 'Passage.' }
const unit = (id: string, kind: 'factual' | 'connective', citations = kind === 'factual' ? [citation] : []) => ({ id, kind, text: `Text ${id}`, citations })
const failed = { check: 'deterministic' as const, passed: false, issues: ['Quote not found.', 'Wrong page.'] }
const semantic = { check: 'semantic' as const, passed: false, verdict: 'unsupported' as const, reason: 'Says more than the Source.' }

const report = { units: [
  { original: unit('a', 'factual'), attempts: [{ text: 'Text a', checks: [] }], repairs: [], outcome: 'shipped' },
  { original: unit('b', 'connective'), attempts: [{ text: 'Text b', checks: [] }], repairs: [], outcome: 'shipped' },
  { original: unit('c', 'factual'), attempts: [{ text: 'Text c', checks: [failed] }, { text: 'Fixed c', checks: [] }], repairs: ['x'], outcome: 'shipped' },
  { original: unit('d', 'factual'), attempts: [{ text: 'Text d', checks: [semantic] }], repairs: [], outcome: 'cut' },
  { original: unit('e', 'factual', []), attempts: [{ text: 'Text e', checks: [{ check: 'citations', passed: true, issues: [] }] }], repairs: [], outcome: 'cut' },
], cuts: [], passedAfterRepair: [] } as unknown as VerificationReport
const sources = [{ id: 'source-1', title: 'Methods', yourNote: true }]

test('counts the units, kinds, citations and outcomes', () => {
  expect(verificationReportProps(report, sources).counts).toEqual({ units: 5, factual: 4, connective: 1, citations: 3, passed: 2, repaired: 1, cut: 2 })
})

test('lists repaired and cut units with the failed check, its reason, the final text and the Source', () => {
  const { items } = verificationReportProps(report, sources)
  expect(items).toEqual([
    { outcome: 'repaired', text: 'Text c', finalText: 'Fixed c', reason: 'Quote not found. Wrong page.', check: 'deterministic', sourceTitle: 'Methods', yourNote: true },
    { outcome: 'cut', text: 'Text d', finalText: 'Text d', reason: 'Says more than the Source.', check: 'semantic', sourceTitle: 'Methods', yourNote: true },
    { outcome: 'cut', text: 'Text e', finalText: 'Text e', reason: 'No supporting passage was found.', check: 'deterministic', sourceTitle: undefined, yourNote: undefined },
  ])
})

test('an empty report is all zeros with no items, and checked defaults to true', () => {
  const empty = verificationReportProps({ units: [], cuts: [], passedAfterRepair: [] } as unknown as VerificationReport, [])
  expect(empty.counts).toEqual({ units: 0, factual: 0, connective: 0, citations: 0, passed: 0, repaired: 0, cut: 0 })
  expect(empty.items).toEqual([])
  expect(empty.checked).toBe(true)
  expect(verificationReportProps({ ...report, checked: false } as unknown as VerificationReport, sources).checked).toBe(false)
})
