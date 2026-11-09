import { findQuote, normalizeQuote } from '../shared/quote-matching'

export interface Citation {
  sourceId: string
  passage: { page: number; text: string }
  quote: string
}

/** Each Unit is a complete sentence, script line or other independently joinable text. */
export interface Unit {
  id: string
  kind: 'factual' | 'connective'
  text: string
  citations: readonly Citation[]
}

export interface SemanticResult {
  /** For connective Units, supported means that the text contains no factual content. */
  verdict: 'supported' | 'partly-supported' | 'unsupported'
  reason: string
}

export interface GroundingLlm {
  /** Use a fresh context on every call, with no conversation, other Units or general knowledge as evidence. */
  verify(unit: Readonly<Pick<Unit, 'kind' | 'text'>>, quotes: readonly string[]): Promise<SemanticResult>
  /** Rewrite using only these quotes; preserve the Unit kind. Returns text, never replacement Citations. */
  repair(unit: Readonly<Pick<Unit, 'kind' | 'text'>>, quotes: readonly string[]): Promise<string>
}

export type VerificationCheck =
  | { check: 'citations' | 'deterministic' | 'connective'; passed: boolean; issues: string[] }
  | { check: 'semantic'; passed: boolean; verdict: SemanticResult['verdict']; reason: string }

export interface UnitVerification {
  original: Unit
  attempts: { text: string; checks: VerificationCheck[] }[]
  repairs: { from: string; to: string }[]
  outcome: 'shipped' | 'cut'
}

export interface VerificationReport {
  units: UnitVerification[]
  cuts: string[]
  passedAfterRepair: string[]
}

export interface GroundingResult {
  units: Unit[]
  text: string
  report: VerificationReport
}

export interface GroundingOptions {
  /** Names allowed in connective Units; factual Units still require quoted evidence for them. */
  knownNames?: string[]
  /** When false, verify each Unit once and leave unsupported text unrepaired. */
  repair?: boolean
}

const unitSpellings: Record<string, string> = {
  percent: 'percent', percentage: 'percent',
  s: 'second', sec: 'second', secs: 'second', second: 'second', seconds: 'second',
  min: 'minute', mins: 'minute', minute: 'minute', minutes: 'minute',
  h: 'hour', hr: 'hour', hrs: 'hour', hour: 'hour', hours: 'hour',
  day: 'day', days: 'day', week: 'week', weeks: 'week', wk: 'week', wks: 'week',
  month: 'month', months: 'month', year: 'year', years: 'year', yr: 'year', yrs: 'year',
  ms: 'millisecond', millisecond: 'millisecond', milliseconds: 'millisecond',
  g: 'gram', gram: 'gram', grams: 'gram', kg: 'kilogram', kilogram: 'kilogram', kilograms: 'kilogram',
  mg: 'milligram', milligram: 'milligram', milligrams: 'milligram',
  m: 'metre', meter: 'metre', meters: 'metre', metre: 'metre', metres: 'metre',
  cm: 'centimetre', centimeter: 'centimetre', centimeters: 'centimetre', centimetre: 'centimetre', centimetres: 'centimetre',
  mm: 'millimetre', millimeter: 'millimetre', millimeters: 'millimetre', millimetre: 'millimetre', millimetres: 'millimetre',
  km: 'kilometre', kilometer: 'kilometre', kilometers: 'kilometre', kilometre: 'kilometre', kilometres: 'kilometre',
  hz: 'hertz', hertz: 'hertz', khz: 'kilohertz', kilohertz: 'kilohertz',
  celsius: 'celsius', fahrenheit: 'fahrenheit',
}
const numberWords: Record<string, string> = Object.fromEntries([
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
].map((word, index) => [word, String(index)]).concat([
  ['twenty', '20'], ['thirty', '30'], ['forty', '40'], ['fifty', '50'],
  ['sixty', '60'], ['seventy', '70'], ['eighty', '80'], ['ninety', '90'],
]))
const smallNumber = Object.keys(numberWords).slice(0, 20).join('|')
const tens = Object.keys(numberWords).slice(20).join('|')
const ones = Object.keys(numberWords).slice(1, 10).join('|')
const underHundred = `(?:(?:${tens})(?:[ -](?:${ones}))?|${smallNumber})`
const numberGroup = `(?:(?:${ones})\\s+hundred(?:\\s+(?:and\\s+)?${underHundred})?|${underHundred})`
const writtenNumber = new RegExp(`\\b${numberGroup}(?:\\s+(?:billion|million|thousand)(?:\\s+(?:and\\s+)?${numberGroup})?)*\\b`, 'gi')

function writtenNumbers(value: string): string {
  return value.replace(writtenNumber, (phrase) => {
    let total = 0
    let group = 0
    for (const word of phrase.toLowerCase().split(/[ -]+/)) {
      if (word === 'hundred') group *= 100
      else if (word === 'thousand' || word === 'million' || word === 'billion') {
        const scale = { thousand: 1000, million: 1000000, billion: 1000000000 }[word]
        total += group * scale
        group = 0
      } else if (numberWords[word]) group += Number(numberWords[word])
    }
    return String(total + group)
  })
}

function numbers(text: string): string[] {
  return [...text.matchAll(/(?<![\p{L}\p{N}])[+-]?\d+(?:\.\d+)?/gu)].map((match) => {
    const [integer, decimal = ''] = match[0].replace(/^\+/, '').split('.')
    const fraction = decimal.replace(/0+$/, '')
    return integer + (fraction ? `.${fraction}` : '')
  })
}

function canonical(value: string): string {
  return normalizeQuote(writtenNumbers(value))
    .replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, (number) => number.replaceAll(',', ''))
    .replace(/(?:°\s*C|degrees?\s+Celsius)\b/gi, 'celsius')
    .replace(/(?:°\s*F|degrees?\s+Fahrenheit)\b/gi, 'fahrenheit')
    .replace(/\bper cent\b/gi, 'percent')
}

function facts(value: string, knownNames?: ReadonlySet<string>): string[] {
  const text = canonical(value)
  const signals = numbers(text)
  for (const match of text.matchAll(/[\p{L}][\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu)) {
    const word = match[0]
    const lower = word.toLowerCase()
    for (const part of lower.split('-')) {
      if (unitSpellings[part]) signals.push(unitSpellings[part])
      if (numberWords[part]) signals.push(numberWords[part])
    }
    const sentenceStart = /(?:^|[.!?:("'\u201c\u2018[{])\s*$/u.test(text.slice(0, match.index))
    const pronoun = /^i(?:['\u2019](?:m|ve|d|ll))?$/i.test(word)
    const name = lower.replaceAll('-', '').replace(/[’']s$/, '')
    if (/\p{Lu}/u.test(word) && !unitSpellings[lower] && !numberWords[lower] && !sentenceStart && !pronoun && !knownNames?.has(name)) {
      signals.push(name)
    }
  }
  if (text.includes('%')) signals.push('percent')
  return [...new Set(signals)]
}

function deterministicIssues(text: string, quotes: readonly string[]): string[] {
  const evidence = new Set(quotes.flatMap((quote) => {
    const value = canonical(quote).toLowerCase()
    return [...value.matchAll(/[\p{L}][\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu)].flatMap((match) => {
      const word = match[0]
      return [word.replaceAll('-', '').replace(/[’']s$/, ''), ...word.split('-').map((part) => unitSpellings[part] ?? numberWords[part] ?? part)]
    }).concat(numbers(value), value.includes('%') ? ['percent'] : [])
  }))
  return facts(text).filter((signal) => !evidence.has(signal)).map((signal) => `Not in quoted evidence: ${signal}`)
}

function citationIssues(unit: Unit): string[] {
  if (unit.kind === 'connective') return unit.citations.length ? ['Connective Units must carry no Citations.'] : []
  if (!unit.citations.length) return ['Factual Units must cite at least one Source and Passage.']
  return unit.citations.flatMap((citation, index) => {
    if (!citation.sourceId.trim() || !Number.isInteger(citation.passage.page) || citation.passage.page < 1) {
      return [`Citation ${index + 1} needs a Source and a valid Passage page.`]
    }
    return findQuote(citation.passage.text, citation.quote) ? [] : [`Citation ${index + 1} quote does not match its Passage.`]
  })
}

/** Preserves input order. LLM errors reject the operation; no unchecked result is returned. */
export async function groundUnits(draft: readonly Unit[], llm: GroundingLlm, options: GroundingOptions = {}): Promise<GroundingResult> {
  const units: Unit[] = []
  const knownNames = new Set((options.knownNames ?? []).map((name) => canonical(name).toLowerCase().replaceAll('-', '').replace(/[’']s$/, '')))
  const report: VerificationReport = { units: [], cuts: [], passedAfterRepair: [] }
  for (const unit of draft) {
    const entry: UnitVerification = { original: unit, attempts: [], repairs: [], outcome: 'cut' }
    report.units.push(entry)
    let text = unit.text
    const maxAttempts = options.repair === false ? 1 : 3
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const semantic = await llm.verify({ kind: unit.kind, text }, unit.citations.map((citation) => citation.quote))
      const issues = unit.kind === 'connective'
        ? facts(text, knownNames).map((signal) => `Factual content in connective Unit: ${signal}`)
        : deterministicIssues(text, unit.citations.map((citation) => citation.quote))
      if (!normalizeQuote(text)) issues.push('A Unit must contain text.')
      const citations = citationIssues(unit)
      const checks: VerificationCheck[] = [
        { check: 'citations', passed: citations.length === 0, issues: citations },
        { check: unit.kind === 'connective' ? 'connective' : 'deterministic', passed: issues.length === 0, issues },
        { check: 'semantic', passed: semantic.verdict === 'supported', ...semantic },
      ]
      entry.attempts.push({ text, checks })
      if (checks.every((check) => check.passed)) {
        units.push({ ...unit, text })
        entry.outcome = 'shipped'
        if (attempt > 0) report.passedAfterRepair.push(unit.id)
        break
      }
      if (attempt + 1 < maxAttempts) {
        const repaired = await llm.repair({ kind: unit.kind, text }, unit.citations.map((citation) => citation.quote))
        entry.repairs.push({ from: text, to: repaired })
        text = repaired
      }
    }
    if (entry.outcome === 'cut') report.cuts.push(unit.id)
  }
  return { units, text: units.map((unit) => unit.text.trim()).join(' '), report }
}
