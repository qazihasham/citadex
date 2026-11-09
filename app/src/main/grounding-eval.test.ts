import { expect, test } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildGroundingPrompt, calculateGroundingEvalScores, createGroundingLlm, runGroundingEval, runGroundingEvalCommand, type GroundingEvalItem } from './grounding-eval'

const items: GroundingEvalItem[] = [
  { id: 'true-1', kind: 'true', category: 'true claims', unit: { id: 'true-1', kind: 'factual', text: 'The study used 12 participants.', citations: [{ sourceId: 'paper', passage: { page: 1, text: 'The study used 12 participants.' }, quote: 'The study used 12 participants.' }] } },
  { id: 'seed-1', kind: 'seeded', category: 'number or unit changed', unit: { id: 'seed-1', kind: 'factual', text: 'The study used 13 participants.', citations: [{ sourceId: 'paper', passage: { page: 1, text: 'The study used 12 participants.' }, quote: 'The study used 12 participants.' }] } },
  { id: 'seed-2', kind: 'seeded', category: 'invented cause or mechanism', unit: { id: 'seed-2', kind: 'factual', text: 'The study used 12 participants because of cost.', citations: [{ sourceId: 'paper', passage: { page: 1, text: 'The study used 12 participants.' }, quote: 'The study used 12 participants.' }] } },
  { id: 'seed-3', kind: 'seeded', category: 'fact smuggled into a connective line', unit: { id: 'seed-3', kind: 'connective', text: 'With 12 participants, let us continue.', citations: [] } },
]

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
  expect(claimsPrompt).toContain('not stated')
})

test('runs a fake-LLM eval command and writes JSON and Markdown results', async () => {
  const resultsDir = mkdtempSync(join(tmpdir(), 'grounding-eval-'))
  try {
    const output = await runGroundingEvalCommand(['--model', 'gemma', '--prompt', 'basic', '--limit', '2'], {
      items, resultsDir, now: new Date('2026-11-09T12:00:00.000Z'),
      llm: { verify: async () => ({ verdict: 'supported', reason: 'Fake verifier.' }), repair: async (unit) => unit.text },
    })
    expect(output.paths.jsonPath).toContain('grounding-2026-11-09-gemma-basic.json')
    expect(output.result.rows).toHaveLength(2)
    expect(JSON.parse(readFileSync(output.paths.jsonPath, 'utf8')).rows).toHaveLength(2)
    expect(readFileSync(output.paths.markdownPath, 'utf8')).toContain('| True claims wrongly flagged |')
  } finally {
    rmSync(resultsDir, { recursive: true, force: true })
  }
})

test('treats a truncated verifier reply as unsupported and counts it in eval output', async () => {
  const requests: Array<{ max_tokens?: number; response_format?: unknown }> = []
  const truncatedServer = {
    chat: async (request: { max_tokens?: number; response_format?: unknown }) => {
      requests.push(request)
      return { responseText: request.response_format ? '{"verdict":"supported","reason":"truncated' : 'repaired text', reasoningChars: 0,
      promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null,
      finishReason: request.response_format ? 'length' : 'stop' }
    },
  }
  const scheduler = { run: async ({ execute }: { execute: (server: typeof truncatedServer) => Promise<unknown> }) => execute(truncatedServer) }
  const llm = createGroundingLlm(scheduler as never, truncatedServer as never, 'basic')
  const verdict = await llm.verify({ kind: 'factual', text: 'The study used 12 participants.' }, ['The study used 12 participants.'])
  expect(verdict).toEqual({ verdict: 'unsupported', reason: 'Verifier reply was not valid JSON' })
  expect(requests[0]).toMatchObject({ max_tokens: 1024, response_format: { type: 'json_schema' } })
  expect(await llm.repair({ kind: 'factual', text: 'The study used 13 participants.' }, ['The study used 12 participants.'])).toBe('repaired text')
  expect(requests[1].max_tokens).toBe(512)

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
