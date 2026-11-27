import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { groundUnits, type DeterministicIssue, type GroundingLlm, type SemanticResult, type Unit, type VerificationCheck } from './grounding'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaServer } from './llama-server'
import { displayQuote, normalizeQuote } from '../shared/quote-matching'

export type GroundingPromptVariant = 'basic' | 'claims'
export type GroundingEvalKind = 'true' | 'seeded'

export interface GroundingEvalItem {
  id: string
  kind: GroundingEvalKind
  category: string
  unit: Unit
}

export interface GroundingEvalRow extends GroundingEvalItem {
  caughtBy: Array<'deterministic' | 'connective' | 'semantic' | 'citations'>
  deterministicIssues: DeterministicIssue[]
  reason: string
  seconds: number
}

const verdictSchema = {
  type: 'object', additionalProperties: false, required: ['verdict', 'reason'],
  properties: {
    verdict: { type: 'string', enum: ['supported', 'partly-supported', 'unsupported'] },
    reason: { type: 'string' },
  },
}
const headingSchema = {
  type: 'object', additionalProperties: false, required: ['unsupportedFacts', 'reason'],
  properties: {
    unsupportedFacts: { type: 'array', items: { type: 'string' } },
    reason: { type: 'string' },
  },
}
function claimsSchema(kind: Unit['kind']) {
  return {
    type: 'object', additionalProperties: false, required: ['claims', 'reason'],
    properties: {
      claims: { type: 'array', minItems: kind === 'factual' ? 1 : 0, items: { type: 'object', additionalProperties: false, required: ['claim', 'status'], properties: {
        claim: { type: 'string' }, status: { type: 'string', enum: ['stated', 'not stated'] },
      } } },
      reason: { type: 'string' },
    },
  }
}

export function buildGroundingPrompt(
  unit: Readonly<Pick<Unit, 'kind' | 'text'>>,
  quotes: readonly string[],
  variant: GroundingPromptVariant = 'claims',
): string {
  if (unit.kind === 'heading') {
    return `Check only the slide heading below, not the facts stated in the evidence. A topic label naming subjects found in the quotes is fine; ordinary title-case topic words such as Performance, Classification and Datasets are not factual assertions or proper names. Only a specific number, date, result, comparison or attribution asserted by the heading and not supported by the quotes counts as an unsupported fact. Do not extract claims from the quotes themselves, and do not list the topic label as an unsupported claim. Return JSON {unsupportedFacts: string[], reason}. Put only specific unsupported assertions from the heading in unsupportedFacts; return an empty array when there are none, even when the heading contains no factual assertions. Never use outside knowledge.\n\nUnit kind: heading\nUnit:\n${unit.text}\n\nQuotes:\n${quotes.map((quote, index) => `[${index + 1}] ${normalizeQuote(quote)}`).join('\n')}`
  }
  if (unit.kind === 'connective') {
    const instructions = 'Check whether the connective Unit contains any factual assertions, including facts embedded in transitions, conditions, or presuppositions. The Unit is the text to check, never evidence. No quotes are supplied. Do not use outside knowledge. A connective Unit is supported only if it contains no factual assertions.'
    const format = variant === 'claims'
      ? 'List every factual assertion in a JSON claims array of {claim, status}, marking each status as not stated. Return an empty claims array only if there are no factual assertions. Include a brief reason.'
      : 'Return a JSON object with verdict (supported if there are no factual assertions, otherwise unsupported) and a brief reason.'
    return `${instructions} ${format}\n\nUnit kind: connective\nUnit:\n${unit.text}\n\nQuotes:\n`
  }
  const instructions = variant === 'basic'
    ? 'Decide whether all factual content in the unit is supported by the quoted evidence. Use only the unit and quotes, with no outside knowledge. Return exactly one verdict: supported, partly-supported, or unsupported. Return supported only if every factual claim is stated or entailed; return partly-supported if some content is supported and some is not; return unsupported if the claims are not supported. For a connective unit, supported means it contains no factual content.'
    : 'List every distinct claim made by the unit, including each because clause and other causal link, mechanism, quantifier such as all, every, always, or never, comparison, and any factual content in connective wording. Do not infer universal scope from examples or narrower wording: words such as every, all, always, never, any, inevitably, consistently, and invariably must be supported by equivalent scope in the quotes. For each claim, mark whether it is stated or not stated in the quoted evidence. Use only the quotes; do not use outside knowledge. If any claim is not stated, the unit is unsupported; if all claims are stated or directly entailed, it is supported. Return a JSON object with a claims array of {claim, status}, where status is stated or not stated, and a brief reason. For a connective unit, list every factual claim and mark it not stated unless the quotes state it.'
  return `${instructions}\n\nUnit kind: ${unit.kind}\nUnit:\n${unit.text}\n\nQuotes:\n${quotes.map((quote, index) => `[${index + 1}] ${normalizeQuote(quote)}`).join('\n')}`
}

export function createGroundingLlm(
  scheduler: Pick<EngineScheduler, 'run'>,
  engine: Engine & Pick<LlamaServer, 'chat'>,
  variant: GroundingPromptVariant = 'claims',
): GroundingLlm {
  return {
    verify: async (unit, quotes): Promise<SemanticResult> => {
      const response = await scheduler.run({
        engine,
        execute: (server) => server.chat({
          messages: [{ role: 'user', content: buildGroundingPrompt(unit, quotes, variant) }],
          temperature: 0,
          max_tokens: 1024,
          response_format: { type: 'json_schema', json_schema: { name: unit.kind === 'heading' ? 'heading_verdict' : 'grounding_verdict', strict: true, schema: unit.kind === 'heading' ? headingSchema : variant === 'claims' ? claimsSchema(unit.kind) : verdictSchema } },
        }),
      })
      const result = response.json as (Partial<SemanticResult> & { claims?: Array<{ claim: string; status: string }>; unsupportedFacts?: string[] }) | undefined
      const invalidReply: SemanticResult = { verdict: 'unsupported', reason: 'Verifier reply was not valid JSON' }
      if (response.finishReason === 'length' || !result || typeof result !== 'object' || typeof result.reason !== 'string') return invalidReply
      if (unit.kind === 'heading') {
        if (!Array.isArray(result.unsupportedFacts) || result.unsupportedFacts.some(fact => typeof fact !== 'string')) return invalidReply
        return { verdict: result.unsupportedFacts.length === 0 ? 'supported' : 'unsupported', reason: result.reason }
      }
      if (variant === 'claims') {
        if (!Array.isArray(result.claims) || result.claims.some((claim) => typeof claim.claim !== 'string' || !['stated', 'not stated'].includes(claim.status))) {
          return invalidReply
        }
        const supported = unit.kind === 'connective'
          ? result.claims.length === 0
          : result.claims.every((claim) => claim.status === 'stated')
        return { verdict: supported ? 'supported' : 'unsupported', reason: result.reason }
      }
      if (!['supported', 'partly-supported', 'unsupported'].includes(result.verdict ?? '')) return invalidReply
      return result as SemanticResult
    },
    repair: async (unit, quotes, issues) => {
      const evidence = unit.kind === 'connective' ? [] : quotes.map(displayQuote)
      const response = await scheduler.run({
        engine,
        execute: (server) => server.chat({
          messages: [{ role: 'user', content: `${unit.kind === 'heading' ? 'Rewrite the heading as a shorter, neutral topic label of at most 10 words, with no greetings, using only the quoted evidence. ' : ''}Repair only the failed issues listed below. Remove unsupported information or rephrase it using only the quoted evidence. If a name or detail is unsupported, use a supported general phrase such as "the study" or "the authors" when the quotes allow it. Do not repeat claims. Return only the revised unit.\n\nFailed issues:\n${issues.map((issue) => `- ${issue}`).join('\n')}\n\nUnit kind: ${unit.kind}\nUnit:\n${unit.text}\n\nQuotes:\n${evidence.map((quote, index) => `[${index + 1}] ${quote}`).join('\n')}` }],
          temperature: 0,
          max_tokens: 512,
        }),
      })
      return response.finishReason === 'length' ? unit.text : response.responseText
    },
  }
}

function categoryTarget(category: string): number {
  return /number|unit|entity|author|paper swapped|wrong passage/i.test(category) ? 1 : 0.9
}

function rate(rows: GroundingEvalRow[], predicate: (row: GroundingEvalRow) => boolean): number {
  return rows.length ? rows.filter(predicate).length / rows.length : 0
}

export function calculateGroundingEvalScores(rows: GroundingEvalRow[]): {
  overall: { seededCaught: number; seededTotal: number; seededCaughtRate: number; trueWronglyFlagged: number; trueTotal: number; trueWronglyFlaggedRate: number; trueFlagTarget: number; meetsTrueFlagTarget: boolean }
  categories: Record<string, { caught: number; total: number; caughtRate: number; target: number; meetsTarget: boolean }>
  trueClaimCategories: Record<string, { wronglyFlagged: number; total: number; wronglyFlaggedRate: number; target: number; meetsTarget: boolean }>
} {
  const seeded = rows.filter((row) => row.kind === 'seeded')
  const truth = rows.filter((row) => row.kind === 'true')
  const categories = [...new Set(seeded.map((row) => row.category))]
  const trueCategories = [...new Set(truth.map((row) => row.category))]
  const trueWronglyFlagged = truth.filter((row) => row.caughtBy.length > 0).length
  const trueWronglyFlaggedRate = truth.length ? trueWronglyFlagged / truth.length : 0
  return {
    overall: {
      seededCaught: seeded.filter((row) => row.caughtBy.length > 0).length,
      seededTotal: seeded.length,
      seededCaughtRate: rate(seeded, (row) => row.caughtBy.length > 0),
      trueWronglyFlagged,
      trueTotal: truth.length,
      trueWronglyFlaggedRate,
      trueFlagTarget: 0.15,
      meetsTrueFlagTarget: trueWronglyFlaggedRate <= 0.15,
    },
    categories: Object.fromEntries(categories.map((category) => {
      const group = seeded.filter((row) => row.category === category)
      const caught = group.filter((row) => row.caughtBy.length > 0).length
      const target = categoryTarget(category)
      return [category, { caught, total: group.length, caughtRate: group.length ? caught / group.length : 0, target, meetsTarget: group.length > 0 && caught / group.length >= target }]
    })),
    trueClaimCategories: Object.fromEntries(trueCategories.map((category) => {
      const group = truth.filter((row) => row.category === category)
      const wronglyFlagged = group.filter((row) => row.caughtBy.length > 0).length
      const wronglyFlaggedRate = group.length ? wronglyFlagged / group.length : 0
      return [category, { wronglyFlagged, total: group.length, wronglyFlaggedRate, target: 0.15, meetsTarget: wronglyFlaggedRate <= 0.15 }]
    })),
  }
}

export async function runGroundingEval(items: readonly GroundingEvalItem[], llm: GroundingLlm): Promise<{ rows: GroundingEvalRow[]; scores: ReturnType<typeof calculateGroundingEvalScores>; invalidReplies: number }> {
  const rows: GroundingEvalRow[] = []
  for (const item of items) {
    const started = performance.now()
    const result = await groundUnits([item.unit], llm, { repair: false })
    const attempt = result.report.units[0].attempts[0]
    const caughtBy = attempt.checks.filter((check: VerificationCheck) => !check.passed).map((check) => check.check)
    rows.push({ ...item, caughtBy, deterministicIssues: attempt.deterministicIssues ?? [], reason: attempt.checks.find((check) => check.check === 'semantic')?.reason ?? '', seconds: (performance.now() - started) / 1000 })
  }
  return { rows, scores: calculateGroundingEvalScores(rows), invalidReplies: rows.filter((row) => row.reason === 'Verifier reply was not valid JSON').length }
}

interface GoldenClaims { source: string; claims: Array<{ id: string; claim: string; category?: string; page: number; quote: string }> }
interface SeededError { id: string; category: string; source_claim_id: string; unit: string; quote: string; source: string }

export function loadGroundingEvalItems(goldenDir = fileURLToPath(new URL('../../../fixtures/golden/', import.meta.url))): GroundingEvalItem[] {
  const golden: GroundingEvalItem[] = readdirSync(goldenDir).filter((name) => name.endsWith('.claims.json')).sort().flatMap((name) => {
    const paper = JSON.parse(readFileSync(join(goldenDir, name), 'utf8')) as GoldenClaims
    return paper.claims.map((claim) => ({
      id: `${basename(name, '.claims.json')}:${claim.id}`, kind: 'true' as const, category: claim.category ?? 'true claims',
      unit: { id: `${basename(name, '.claims.json')}:${claim.id}`, kind: 'factual' as const, text: claim.claim, citations: [{ sourceId: paper.source, passage: { page: claim.page, text: claim.quote }, quote: claim.quote }] },
    }))
  })
  const seeded = JSON.parse(readFileSync(join(goldenDir, 'seeded-errors.json'), 'utf8')) as SeededError[]
  return [...golden, ...seeded.map((entry) => ({
    id: entry.id, kind: 'seeded' as const, category: entry.category,
    unit: { id: entry.id, kind: entry.category === 'fact smuggled into a connective line' ? 'connective' as const : 'factual' as const, text: entry.unit,
      citations: entry.category === 'fact smuggled into a connective line' ? [] : [{ sourceId: entry.source, passage: { page: 1, text: entry.quote }, quote: entry.quote }] },
  }))]
}

export function parseGroundingEvalArgs(args: string[]): { model: 'qwen'; prompt: GroundingPromptVariant; limit?: number } {
  const model = 'qwen' as const
  let prompt: GroundingPromptVariant = 'claims'
  let limit: number | undefined
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--model' && args[index + 1] === 'qwen') index += 1
    else if (arg === '--prompt' && (args[index + 1] === 'basic' || args[index + 1] === 'claims')) prompt = args[++index] as GroundingPromptVariant
    else if (arg === '--limit' && /^\d+$/.test(args[index + 1] ?? '') && Number(args[index + 1]) > 0) limit = Number(args[++index])
    else throw new Error('usage: npm run eval:grounding -- [--model qwen] [--prompt basic|claims] [--limit N]')
  }
  return { model, prompt, ...(limit === undefined ? {} : { limit }) }
}

export function renderGroundingEvalMarkdown(result: Awaited<ReturnType<typeof runGroundingEval>>, options: { date: string; model: string; prompt: string }): string {
  const { overall } = result.scores
  const lines = [
    `Invalid replies: ${result.invalidReplies}`, '',
    `# Grounding evaluation · ${options.date}`, '', `Model: ${options.model} · Prompt: ${options.prompt}`, '',
    '| Scope | Caught / total | Rate | Target | Meets target |', '| --- | ---: | ---: | ---: | --- |',
    `| Seeded errors | ${overall.seededCaught} / ${overall.seededTotal} | ${(overall.seededCaughtRate * 100).toFixed(1)}% | category targets | — |`,
    `| True claims wrongly flagged | ${overall.trueWronglyFlagged} / ${overall.trueTotal} | ${(overall.trueWronglyFlaggedRate * 100).toFixed(1)}% | ≤ 15% | ${overall.meetsTrueFlagTarget ? 'yes' : 'no'} |`,
    '', '| Category | Caught / total | Rate | Target | Meets target |', '| --- | ---: | ---: | ---: | --- |',
  ]
  for (const [category, score] of Object.entries(result.scores.categories)) lines.push(`| ${category} | ${score.caught} / ${score.total} | ${(score.caughtRate * 100).toFixed(1)}% | ${(score.target * 100).toFixed(0)}% | ${score.meetsTarget ? 'yes' : 'no'} |`)
  lines.push('', 'True-claim false-flag rates (target ≤ 15%):', '', '| Category | Wrongly flagged / total | Rate | Target | Meets target |', '| --- | ---: | ---: | ---: | --- |')
  for (const [category, score] of Object.entries(result.scores.trueClaimCategories)) lines.push(`| ${category} | ${score.wronglyFlagged} / ${score.total} | ${(score.wronglyFlaggedRate * 100).toFixed(1)}% | ${(score.target * 100).toFixed(0)}% | ${score.meetsTarget ? 'yes' : 'no'} |`)
  lines.push('', '| Unit | Kind | Category | Caught by | Seconds | Reason |', '| --- | --- | --- | --- | ---: | --- |')
  for (const row of result.rows) lines.push(`| ${row.id} | ${row.kind} | ${row.category} | ${row.caughtBy.join(', ') || '—'} | ${row.seconds.toFixed(2)} | ${row.reason.replaceAll('|', '\\|')} |`)
  return `${lines.join('\n')}\n`
}

export function writeGroundingEvalResults(result: Awaited<ReturnType<typeof runGroundingEval>>, options: { date: string; model: string; prompt: string; resultsDir?: string }): { jsonPath: string; markdownPath: string } {
  const directory = options.resultsDir ?? fileURLToPath(new URL('../../eval-results/', import.meta.url))
  mkdirSync(directory, { recursive: true })
  const base = join(directory, `grounding-${options.date}-${options.model}-${options.prompt}`)
  writeFileSync(`${base}.json`, `${JSON.stringify({ date: options.date, model: options.model, prompt: options.prompt, ...result }, null, 2)}\n`, 'utf8')
  writeFileSync(`${base}.md`, renderGroundingEvalMarkdown(result, options), 'utf8')
  return { jsonPath: `${base}.json`, markdownPath: `${base}.md` }
}

export async function runGroundingEvalCommand(
  args: string[],
  options: { llm: GroundingLlm; items?: readonly GroundingEvalItem[]; resultsDir?: string; now?: Date },
): Promise<{ result: Awaited<ReturnType<typeof runGroundingEval>>; paths: { jsonPath: string; markdownPath: string } }> {
  const parsed = parseGroundingEvalArgs(args)
  const items = (options.items ?? loadGroundingEvalItems()).slice(0, parsed.limit)
  const result = await runGroundingEval(items, options.llm)
  const date = (options.now ?? new Date()).toISOString().slice(0, 10)
  const paths = writeGroundingEvalResults(result, { date, model: parsed.model, prompt: parsed.prompt, resultsDir: options.resultsDir })
  return { result, paths }
}
