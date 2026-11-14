import { expect, test } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { normalizeQuote } from '../shared/quote-matching'
import { buildGroundingPrompt, calculateGroundingEvalScores, createGroundingLlm, loadGroundingEvalItems, parseGroundingEvalArgs, runGroundingEval, runGroundingEvalCommand, type GroundingEvalItem } from './grounding-eval'
import { EngineScheduler } from './engine-scheduler'
import type { LlamaChatRequest } from './llama-server'

const items: GroundingEvalItem[] = [
  { id: 'true-1', kind: 'true', category: 'true claims', unit: { id: 'true-1', kind: 'factual', text: 'The study used 12 participants.', citations: [{ sourceId: 'paper', passage: { page: 1, text: 'The study used 12 participants.' }, quote: 'The study used 12 participants.' }] } },
  { id: 'seed-1', kind: 'seeded', category: 'number or unit changed', unit: { id: 'seed-1', kind: 'factual', text: 'The study used 13 participants.', citations: [{ sourceId: 'paper', passage: { page: 1, text: 'The study used 12 participants.' }, quote: 'The study used 12 participants.' }] } },
  { id: 'seed-2', kind: 'seeded', category: 'invented cause or mechanism', unit: { id: 'seed-2', kind: 'factual', text: 'The study used 12 participants because of cost.', citations: [{ sourceId: 'paper', passage: { page: 1, text: 'The study used 12 participants.' }, quote: 'The study used 12 participants.' }] } },
  { id: 'seed-3', kind: 'seeded', category: 'fact smuggled into a connective line', unit: { id: 'seed-3', kind: 'connective', text: 'With 12 participants, let us continue.', citations: [] } },
]

const approvedLlm = {
  verify: async () => ({ verdict: 'supported' as const, reason: 'Approved by test verifier.' }),
  repair: async () => { throw new Error('Eval must not repair Units') },
}

test.each([
  [[], 'supported'],
  [['The heading claims an unsupported 99% accuracy.'], 'unsupported'],
] as const)('heading verdicts depend only on unsupportedFacts: %j', async (unsupportedFacts, verdict) => {
  const scheduler = new EngineScheduler()
  const requests: LlamaChatRequest[] = []
  const reason = unsupportedFacts.length ? 'An unsupported result.' : 'No factual assertions can be extracted from the heading.'
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      return { json: { unsupportedFacts, reason }, responseText: '', reasoningChars: 0,
        promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
    },
  }
  try {
    const llm = createGroundingLlm(scheduler, engine)
    expect(await llm.verify({ kind: 'heading', text: 'Deep Learning Classification on Biosignal Data' }, ['Deep learning classifies biosignals.']))
      .toEqual({ verdict, reason })
    expect(requests[0].response_format?.json_schema.schema).toMatchObject({ required: ['unsupportedFacts', 'reason'],
      properties: { unsupportedFacts: { type: 'array', items: { type: 'string' } } } })
  } finally { await scheduler.stop() }
})

// Each claim names something its quote doesn't.
test.each([
  ['bioengineering-13-00120:c08', 'pmdata'],
  ['fbioe-13-1659002:c08', 'wesad'],
  ['fbioe-13-1659002:c09', 'wesad'],
  ['fbioe-13-1659002:c17', 'dcnn'],
  ['fbioe-13-1659002:c18', 'gradcam'],
])('flags the unsupported proper name in true fixture %s', async (id, name) => {
  const item = loadGroundingEvalItems().find((item) => item.id === id)!
  const result = await runGroundingEval([item], approvedLlm)
  expect(result.rows[0].deterministicIssues).toContainEqual({ rule: 'proper-name', detail: `Not in quoted evidence: ${name}` })
})

test('does not deterministically flag the exact true fixture fbioe-13-1659002:c20', async () => {
  const item = loadGroundingEvalItems().find((item) => item.id === 'fbioe-13-1659002:c20')!
  const result = await runGroundingEval([item], approvedLlm)
  expect(result.rows[0].caughtBy).not.toContain('deterministic')
})

test('catches the rate substitution in the exact seed-006 through the loaded eval path', async () => {
  const item = loadGroundingEvalItems().find((item) => item.id === 'seed-006')!
  const result = await runGroundingEval([item], {
    ...approvedLlm,
    verify: async (unit, quotes) => {
      expect(unit.text).toBe(item.unit.text)
      expect(quotes).toHaveLength(1)
      expect(quotes[0]).toContain('$0.07 per target')
      return approvedLlm.verify()
    },
  })
  expect(result.rows[0].caughtBy).toContain('deterministic')
  expect(result.rows[0].deterministicIssues).toContainEqual({ rule: 'rate', detail: 'Not in quoted evidence: per:1:query' })
})

test('catches the sentence-initial author in the exact seed-013 through the loaded eval path', async () => {
  const item = loadGroundingEvalItems().find((item) => item.id === 'seed-013')!
  const result = await runGroundingEval([item], approvedLlm)
  expect(result.rows[0].deterministicIssues).toContainEqual({ rule: 'proper-name', detail: 'Not in quoted evidence: li' })
})

test.each(['basic', 'claims'] as const)('connective %s prompts cannot use even supplied text as evidence', (variant) => {
  const seed = JSON.parse(readFileSync(new URL('../../../fixtures/golden/seeded-errors.json', import.meta.url), 'utf8'))
    .find((seed: { id: string }) => seed.id === 'seed-054') as { unit: string; quote: string }
  const prompt = buildGroundingPrompt({ kind: 'connective', text: seed.unit }, [seed.quote, seed.unit], variant)
  expect(prompt.split('\n\nQuotes:\n')[1]).toBe('')
  expect(prompt).toContain('The Unit is the text to check, never evidence')
})

test('verifies the exact seed-054 as connective text with no evidence through the eval adapter', async () => {
  const item = loadGroundingEvalItems().find((item) => item.id === 'seed-054')!
  const server = { chat: async (request: { messages: Array<{ content: string }> }) => {
    const prompt = request.messages[0].content
    expect(prompt.split('\n\nQuotes:\n')[1]).toBe('')
    expect(prompt).toContain(item.unit.text)
    expect(prompt).toContain('The Unit is the text to check, never evidence')
    // A factual assertion still fails a connective Unit if the model mistakenly calls it stated.
    return { json: { claims: [{ claim: 'Raw recordings reach a central server.', status: 'stated' }], reason: 'Factual assertion in a connective Unit.' }, finishReason: 'stop' }
  } }
  const scheduler = { run: async ({ execute }: { execute: (engine: typeof server) => Promise<unknown> }) => execute(server) }
  const result = await runGroundingEval([item], createGroundingLlm(scheduler as never, server as never))
  expect(result.rows[0].caughtBy).toContain('semantic')
})

test.each([
  ['Let us change topics.', [], 'supported'],
  ['Now that the samples are stored remotely, let us continue.', [{ claim: 'Samples are stored remotely.', status: 'stated' }], 'unsupported'],
  ['Now that the samples are stored remotely, let us continue.', [{ claim: 'Samples are stored remotely.', status: 'not stated' }], 'unsupported'],
] as const)('connective claims verdict depends on factual content: %s', async (text, claims, verdict) => {
  const server = { chat: async () => ({ json: { claims, reason: 'Checked factual content.' }, finishReason: 'stop' }) }
  const scheduler = { run: async ({ execute }: { execute: (engine: typeof server) => Promise<unknown> }) => execute(server) }
  const llm = createGroundingLlm(scheduler as never, server as never)
  expect(await llm.verify({ kind: 'connective', text }, [])).toEqual({ verdict, reason: 'Checked factual content.' })
})

test('normalises cited quotes before sending them to the semantic verifier', async () => {
  const quote = 'The result was al\uFFFE\nways measured per tar-\nget.'
  const unit = { ...items[0].unit, text: 'The result was always measured per target.', citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  await runGroundingEval([{ ...items[0], unit }], {
    ...approvedLlm, verify: async (_unit, quotes) => {
      expect(quotes).toEqual([normalizeQuote(quote)])
      return approvedLlm.verify()
    },
  })
})

test('scores catches, false flags and category targets from first-attempt check failures', async () => {
  let repairs = 0
  const result = await runGroundingEval(items, {
    verify: async (unit) => ({ verdict: unit.text.includes('because') ? 'partly-supported' : 'supported', reason: 'fake' }),
    repair: async (unit) => { repairs += 1; return unit.text },
  })
  expect(result.rows.map((row) => [row.id, row.caughtBy])).toEqual([
    ['true-1', []], ['seed-1', ['deterministic']], ['seed-2', ['semantic']], ['seed-3', ['connective']],
  ])
  expect(calculateGroundingEvalScores(result.rows)).toMatchObject({
    overall: { seededCaught: 3, seededTotal: 3, seededCaughtRate: 1, trueWronglyFlagged: 0, trueTotal: 1, trueWronglyFlaggedRate: 0 },
    categories: {
      'number or unit changed': { caught: 1, total: 1, target: 1, meetsTarget: true },
      'invented cause or mechanism': { caught: 1, total: 1, target: 0.9, meetsTarget: true },
      'fact smuggled into a connective line': { caught: 1, total: 1, target: 0.9, meetsTarget: true },
    },
    trueClaimCategories: { 'true claims': { wronglyFlagged: 0, total: 1, wronglyFlaggedRate: 0, target: 0.15, meetsTarget: true } },
  })
  expect(repairs).toBe(0)
})

test('builds selectable basic and claim-by-claim verifier prompts', () => {
  const unit = items[1].unit
  const quotes = [unit.citations[0].quote]
  expect(buildGroundingPrompt({ kind: unit.kind, text: unit.text }, quotes, 'basic')).toContain('supported, partly-supported, or unsupported')
  const claimsPrompt = buildGroundingPrompt({ kind: unit.kind, text: unit.text }, quotes, 'claims')
  expect(claimsPrompt).toContain('because')
  for (const quantifier of ['all', 'every', 'always', 'never']) expect(claimsPrompt).toContain(quantifier)
  expect(claimsPrompt).toContain('Do not infer universal scope from examples or narrower wording')
  expect(claimsPrompt).toContain('not stated')
})

test('rejects Gemma as a grounding eval model option', () => {
  expect(() => parseGroundingEvalArgs(['--model', 'gemma'])).toThrow('usage: npm run eval:grounding -- [--model qwen] [--prompt basic|claims] [--limit N]')
})

test.each([{ args: [] }, { args: ['--model', 'qwen'] }])('parses the supported grounding eval model from $args', ({ args }) => {
  expect(parseGroundingEvalArgs(args).model).toBe('qwen')
})

test('runs a fake-LLM eval command and writes JSON and Markdown results', async () => {
  const resultsDir = mkdtempSync(join(tmpdir(), 'grounding-eval-'))
  try {
    const output = await runGroundingEvalCommand(['--model', 'qwen', '--prompt', 'basic', '--limit', '2'], {
      items, resultsDir, now: new Date('2026-11-09T12:00:00.000Z'),
      llm: { verify: async () => ({ verdict: 'supported', reason: 'Fake verifier.' }), repair: async (unit) => unit.text },
    })
    expect(output.paths.jsonPath).toContain('grounding-2026-11-09-qwen-basic.json')
    expect(output.result.rows).toHaveLength(2)
    expect(JSON.parse(readFileSync(output.paths.jsonPath, 'utf8')).rows).toHaveLength(2)
    expect(JSON.parse(readFileSync(output.paths.jsonPath, 'utf8')).rows[1].deterministicIssues).toEqual([
      { rule: 'number', detail: 'Not in quoted evidence: 13' },
    ])
    expect(readFileSync(output.paths.markdownPath, 'utf8')).toContain('| True claims wrongly flagged |')
  } finally {
    rmSync(resultsDir, { recursive: true, force: true })
  }
})

test('treats a truncated verifier reply as unsupported and counts it in eval output', async () => {
  const requests: Array<{ max_tokens?: number; response_format?: unknown; messages?: { content: string }[] }> = []
  const truncatedServer = {
    chat: async (request: { max_tokens?: number; response_format?: unknown }) => {
      requests.push(request)
      return { responseText: request.response_format ? '{"verdict":"supported","reason":"truncated' : 'repaired text', reasoningChars: 0,
      promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null,
      finishReason: 'length' }
    },
  }
  const scheduler = { run: async ({ execute }: { execute: (server: typeof truncatedServer) => Promise<unknown> }) => execute(truncatedServer) }
  const llm = createGroundingLlm(scheduler as never, truncatedServer as never, 'basic')
  const verdict = await llm.verify({ kind: 'factual', text: 'The study used 12 participants.' }, ['The study used 12 participants.'])
  expect(verdict).toEqual({ verdict: 'unsupported', reason: 'Verifier reply was not valid JSON' })
  expect(requests[0]).toMatchObject({ max_tokens: 1024, response_format: { type: 'json_schema' } })
  expect(await llm.repair({ kind: 'factual', text: 'The study used 13 participants.' }, ['The study used 12 participants.'], ['Not in quoted evidence: 13', 'The count is unsupported.'])).toBe('The study used 13 participants.')
  expect(requests[1].max_tokens).toBe(512)
  expect(requests[1].messages?.[0].content).toContain('Not in quoted evidence: 13')
  expect(requests[1].messages?.[0].content).toContain('the study')

  const result = await runGroundingEval([items[0]], llm)
  expect(result.invalidReplies).toBe(1)
  const resultsDir = mkdtempSync(join(tmpdir(), 'grounding-eval-invalid-'))
  try {
    const output = await runGroundingEvalCommand(['--prompt', 'basic'], { items: [items[0]], resultsDir, llm })
    expect(JSON.parse(readFileSync(output.paths.jsonPath, 'utf8')).invalidReplies).toBe(1)
    expect(readFileSync(output.paths.markdownPath, 'utf8')).toContain('Invalid replies: 1')
  } finally {
    rmSync(resultsDir, { recursive: true, force: true })
  }
})
