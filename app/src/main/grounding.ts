import { displayQuote, findQuote, normalizeQuote } from '../shared/quote-matching'

export interface Citation {
  figureId?: string
  yourNote?: boolean
  sourceId: string
  passage: { page: number; text: string; kind?: 'text' | 'equation' | 'table-row' | 'figure-caption' | 'figure-description' }
  quote: string
}

/** Each Unit is a complete sentence, script line or other independently joinable text. */
export interface Unit {
  id: string
  kind: 'factual' | 'connective' | 'heading'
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
  repair(unit: Readonly<Pick<Unit, 'kind' | 'text'>>, quotes: readonly string[], issues: readonly string[]): Promise<string>
}

export type VerificationCheck =
  | { check: 'citations' | 'deterministic' | 'connective'; passed: boolean; issues: string[] }
  | { check: 'semantic'; passed: boolean; verdict: SemanticResult['verdict']; reason: string }

export interface DeterministicIssue {
  rule: 'number' | 'unit' | 'proper-name' | 'rate' | 'quantifier' | 'text'
  detail: string
}

const MAX_HEADING_WORDS = 10
export const HEADING_TEXT_PATTERN = `^\\s*\\S+(?:\\s+\\S+){0,${MAX_HEADING_WORDS - 1}}\\s*$`

export function headingIssues(text: string): DeterministicIssue[] {
  const issues: DeterministicIssue[] = []
  if ((text.match(/\S+/g)?.length ?? 0) > MAX_HEADING_WORDS) issues.push({ rule: 'text', detail: `A heading must contain at most ${MAX_HEADING_WORDS} words.` })
  if (/\b(?:welcome|hello|hi|greetings|good\s+(?:morning|afternoon|evening))\b/i.test(text)) issues.push({ rule: 'text', detail: 'A heading must not contain a greeting.' })
  return issues
}

export interface UnitVerification {
  original: Unit
  attempts: { text: string; checks: VerificationCheck[]; deterministicIssues?: DeterministicIssue[] }[]
  repairs: { from: string; to: string }[]
  outcome: 'shipped' | 'cut'
}

export interface VerificationReport {
  /** Missing in reports saved before grounding became a Setting; treat those as checked. */
  checked?: boolean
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
  /** Skip every check and ship each Unit unchanged. Defaults to true for existing callers. */
  enabled?: boolean
  /** Names allowed in connective Units; factual Units still require quoted evidence for them. */
  knownNames?: string[]
  /** When false, verify each Unit once and leave unsupported text unrepaired. */
  repair?: boolean
  /** Called after each Unit is checked, including Units cut as repetitions. */
  onProgress?(fraction: number): void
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

function rateUnits(text: string): string[] {
  // A measured rate needs a quantity before "per"; "evaluated per dimension" is distributive wording.
  const rates = /(?<![\p{L}\p{N}])\d+(?:\.\d+)?\s*(?:[\p{L}%]+\s+)?per\s+(?:(\d+(?:\.\d+)?)\s+)?([\p{L}][\p{L}\p{N}-]*)/giu
  return [...text.matchAll(rates)].map((match) => {
    const word = match[2].toLowerCase()
    const noun = unitSpellings[word] ?? word.replace(/ies$/, 'y').replace(/(?<!s)s$/, '')
    return `per:${match[1] ?? '1'}:${noun}`
  })
}

function scopeSignals(text: string): string[] {
  const equivalents: Record<string, string> = { all: 'all', every: 'all', each: 'all' }
  const quantifiers = /\b(every|all|each|always|never|any|inevitably|consistently|invariably)\b/giu
  return [...text.matchAll(quantifiers)].map((match) => `scope:${equivalents[match[0].toLowerCase()] ?? match[0].toLowerCase()}`)
}

function canonical(value: string): string {
  return normalizeQuote(writtenNumbers(value))
    .replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, (number) => number.replaceAll(',', ''))
    .replace(/(?:°\s*C|degrees?\s+Celsius)\b/gi, 'celsius')
    .replace(/(?:°\s*F|degrees?\s+Fahrenheit)\b/gi, 'fahrenheit')
    .replace(/\bper cent\b/gi, 'percent')
}

interface FactSignal { rule: DeterministicIssue['rule']; value: string }

function facts(value: string, knownNames?: ReadonlySet<string>): FactSignal[] {
  const text = canonical(value)
  const signals: FactSignal[] = [
    ...numbers(text).map((value): FactSignal => ({ rule: 'number', value })),
    ...rateUnits(text).map((value): FactSignal => ({ rule: 'rate', value })),
    ...scopeSignals(text).map((value): FactSignal => ({ rule: 'quantifier', value })),
  ]
  for (const match of text.matchAll(/[\p{L}][\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu)) {
    const word = match[0]
    const lower = word.toLowerCase()
    for (const part of lower.split('-')) {
      if (unitSpellings[part]) signals.push({ rule: 'unit', value: unitSpellings[part] })
      if (numberWords[part]) signals.push({ rule: 'number', value: numberWords[part] })
    }
    const sentenceStart = /(?:^|[.!?:("'\u201c\u2018[{])\s*$/u.test(text.slice(0, match.index))
    const attribution = /^\s*(?:et\s+al\b|\(\d{4}\b)/iu.test(text.slice(match.index + word.length))
    const pronoun = /^i(?:['\u2019](?:m|ve|d|ll))?$/i.test(word)
    const name = lower.replaceAll('-', '').replace(/[’']s$/, '')
    const internalCapital = /[\p{Ll}][\p{Lu}]/u.test(word)
    if (/\p{Lu}/u.test(word) && !unitSpellings[lower] && !numberWords[lower] && (!sentenceStart || attribution || internalCapital) && !pronoun && !knownNames?.has(name)) {
      signals.push({ rule: 'proper-name', value: name })
    }
  }
  if (text.includes('%')) signals.push({ rule: 'unit', value: 'percent' })
  return [...new Map(signals.map((signal) => [`${signal.rule}:${signal.value}`, signal])).values()]
}

/** Repetition may change wording, but must preserve every quantity, unit, date and name. */
export function sameFactSignals(left: string, right: string): boolean {
  // Sentence-case activity words are content, rather than proper-name signals.
  const nameText = [left, right].map(text => text.replace(/(^|[.!?]\s+)(Training|Testing|Validation|Evaluation)\b/g, (_match, start: string, word: string) => start + word.toLowerCase())).join(' ')
  const names = new Set((nameText.match(/[\p{L}][\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu) ?? [])
    .filter(word => /\p{Lu}/u.test(word) && !/^(?:a|an|the|this|that|these|those|it|its|we|our|i)$/i.test(word))
    .map(word => word.toLocaleLowerCase()))
  const signature = (text: string) => {
    const words = new Set(text.toLocaleLowerCase().match(/[\p{L}][\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu) ?? [])
    const dates = text.match(/\b\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b/g) ?? []
    return [...new Set([
      ...facts(text).filter(signal => signal.rule !== 'proper-name' && signal.rule !== 'quantifier').map(signal => `${signal.rule}:${signal.value}`),
      ...[...names].filter(name => words.has(name)).map(name => `name:${name}`),
      ...dates.map(date => `date:${date.replaceAll('/', '-')}`),
    ])].sort().join('\n')
  }
  return signature(left) === signature(right)
}

function deterministicIssues(text: string, quotes: readonly string[]): DeterministicIssue[] {
  const evidence = new Set(quotes.flatMap((quote) => {
    const value = canonical(quote).toLowerCase()
    const hyphenatedParts = [...quote.matchAll(/[\p{L}\p{N}]+(?:[-‐‑][\p{L}\p{N}]+)+/gu)]
      .flatMap((match) => match[0].split(/[-‐‑]/).map((part) => canonical(part).toLowerCase().replace(/[’']s$/, '')))
    return [...value.matchAll(/[\p{L}][\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu)].flatMap((match) => {
      const word = match[0]
      return [word.replaceAll('-', '').replace(/[’']s$/, ''), ...word.split('-').flatMap((part) => [
        unitSpellings[part] ?? numberWords[part] ?? part,
        part.replace(/[’']s$/, ''),
      ])]
    }).concat(hyphenatedParts, numbers(value), rateUnits(value), scopeSignals(value), value.includes('%') ? ['percent'] : [])
  }))
  return facts(text).filter((signal) => !evidence.has(signal.value)).map((signal) => ({
    rule: signal.rule, detail: `Not in quoted evidence: ${signal.value}`,
  }))
}

function comparableUnitText(text: string): string {
  return normalizeQuote(text).toLocaleLowerCase()
}

function wordCount(text: string): number {
  return text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0
}

function containsWholeText(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(haystack)
}

function repeatsShippedUnit(unit: Unit, earlierUnits: { kind: Unit['kind']; text: string }[]): boolean {
  const text = comparableUnitText(unit.text)
  return earlierUnits.some((earlier) => {
    if (earlier.kind !== unit.kind) return false
    const [shorter, longer] = text.length <= earlier.text.length ? [text, earlier.text] : [earlier.text, text]
    return wordCount(shorter) >= 4 && containsWholeText(longer, shorter)
  })
}

function citationIssues(unit: Unit): string[] {
  if (unit.kind === 'connective') return unit.citations.length ? ['Connective Units must carry no Citations.'] : []
  if (!unit.citations.length) return unit.kind === 'heading' ? [] : ['Factual Units must cite at least one Source and Passage.']
  return unit.citations.flatMap((citation, index) => {
    if (citation.passage.kind === 'figure-description') return ["Figure descriptions can't be cited; cite the caption or the text"]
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
  const report: VerificationReport = { checked: options.enabled !== false, units: [], cuts: [], passedAfterRepair: [] }
  if (options.enabled === false) {
    report.units = draft.map(original => ({ original, attempts: [], repairs: [], outcome: 'shipped' }))
    units.push(...draft)
    options.onProgress?.(1)
    return { units, text: units.map(unit => unit.text.trim()).join(' '), report }
  }
  const earlierUnits: { kind: Unit['kind']; text: string }[] = []
  for (const [index, unit] of draft.entries()) {
    const entry: UnitVerification = { original: unit, attempts: [], repairs: [], outcome: 'cut' }
    report.units.push(entry)
    if (repeatsShippedUnit(unit, earlierUnits)) {
      report.cuts.push(unit.id)
      options.onProgress?.((index + 1) / draft.length)
      continue
    }
    const quotedText = unit.kind === 'connective' ? [] : unit.citations.map((citation) => citation.quote)
    // The model copies the quotes it is shown into repaired text, so their compound hyphens stay ("zero-shot", not "zeroshot").
    const quotes = quotedText.map(displayQuote)
    let text = unit.text
    const maxAttempts = options.repair === false ? 1 : 3
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const semantic = await llm.verify({ kind: unit.kind, text }, quotes)
      const details: DeterministicIssue[] = unit.kind === 'connective'
        ? facts(text, knownNames).map((signal) => ({ rule: signal.rule, detail: `Factual content in connective Unit: ${signal.value}` }))
        : deterministicIssues(unit.kind === 'heading'
          // Title case denotes topics; acronyms and mixed-case names still need evidence, even at the start.
          ? `heading ${text.replace(/\b[A-Z][a-z]+\b/g, word => word.toLowerCase())}` : text, quotedText)
      if (!normalizeQuote(text)) details.push({ rule: 'text', detail: 'A Unit must contain text.' })
      if (unit.kind === 'heading') details.push(...headingIssues(text))
      const issues = details.map((issue) => issue.detail)
      const citations = citationIssues(unit)
      const checks: VerificationCheck[] = [
        { check: 'citations', passed: citations.length === 0, issues: citations },
        { check: unit.kind === 'connective' ? 'connective' : 'deterministic', passed: issues.length === 0, issues },
        { check: 'semantic', passed: semantic.verdict === 'supported', ...semantic },
      ]
      entry.attempts.push({ text, checks, ...(details.length ? { deterministicIssues: details } : {}) })
      if (checks.every((check) => check.passed)) {
        units.push({ ...unit, text })
        earlierUnits.push({ kind: unit.kind, text: comparableUnitText(text) })
        entry.outcome = 'shipped'
        if (attempt > 0) report.passedAfterRepair.push(unit.id)
        break
      }
      if (attempt + 1 < maxAttempts) {
        const failedIssues = checks.flatMap((check) => check.passed ? [] : check.check === 'semantic'
          ? [check.reason]
          : check.issues)
        const repaired = await llm.repair({ kind: unit.kind, text }, quotes, failedIssues)
        entry.repairs.push({ from: text, to: repaired })
        text = repaired
      }
    }
    if (entry.outcome === 'cut') report.cuts.push(unit.id)
    options.onProgress?.((index + 1) / draft.length)
  }
  return { units, text: units.map((unit) => unit.text.trim()).join(' '), report }
}
