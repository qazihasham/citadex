import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createArtifacts } from './artifacts'
import { createArtifactThemes } from './artifact-themes'
import { createSlidesJobType } from './slides-job'
import type { StageContext } from './jobs'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'
import type { LedgerClaim } from './source-ledger'
import type { LayoutPlan } from './slides-layouts'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })

function reply(json: unknown): LlamaChatResponse {
  return { json, responseText: JSON.stringify(json), reasoningChars: 0, promptTokens: 0, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null, finishReason: 'stop' }
}

test('the replay ledger contains only invented Bellora Sources with representative text lengths', () => {
  const { claims } = JSON.parse(readFileSync(new URL('./__fixtures__/cit-223-ledger.json', import.meta.url), 'utf8')) as { claims: LedgerClaim[] }
  const syntheticSources = new Map([
    ['synthetic-bellora-lantern-atlas', 'An invented atlas of clockwork lantern routing through the floating orchards of Bellora and its neighboring cloud gardens'],
    ['synthetic-bellora-orchard-manual', 'The imaginary Bellora orchard manual: A fictional comparison of windup lantern carriers, brass blossom gates, and cloud ferry schedules for seasonal moonfruit harvesting'],
  ])
  expect(claims).toHaveLength(60)
  expect(claims.every(claim => syntheticSources.get(claim.sourceId) === claim.sourceTitle)).toBe(true)
  expect(new Set(claims.map(claim => claim.claim)).size).toBe(60)
  expect(claims.every(claim => claim.claim.length >= 50 && claim.claim.length <= 260)).toBe(true)
  expect(claims.every(claim => claim.passageText.length >= 800 && claim.passageText.length <= 2050 && claim.passageText.includes(claim.quote))).toBe(true)
})

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-plan-'))
  const database = openDatabase(join(directory, 'test.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Bellora clockwork orchards')
  const ledgerPath = join(directory, '01-ledger.json')
  copyFileSync(new URL('./__fixtures__/cit-223-ledger.json', import.meta.url), ledgerPath)
  const { claims } = JSON.parse(readFileSync(ledgerPath, 'utf8')) as { claims: LedgerClaim[] }
  const sourceIds = [...new Set(claims.map(claim => claim.sourceId))]
  for (const id of sourceIds) database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, 'study.pdf', 'study.pdf', 'pdf', ?, 'ready', 'now')", id, id, claims.find(claim => claim.sourceId === id)!.sourceTitle)
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('clockwork-orchard', ?, 1, 'Fictional clockwork orchard lantern routes.', 'figure.png')", sourceIds[0])
  const realisticResponse = readFileSync(new URL('./__fixtures__/cit-223-layout-plan.json', import.meta.url), 'utf8')
  const realisticPlan = JSON.parse(realisticResponse) as LayoutPlan
  const requests: LlamaChatRequest[] = []
  const engine = {
    id: 'fake-plan', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async (request: LlamaChatRequest) => request.messages.length * 100,
    chat: async (request: LlamaChatRequest) => { requests.push(request); return reply(realisticPlan) },
  }
  const type = createSlidesJobType({ database, engine, artifacts: createArtifacts(database, { storageRoot: directory, workspace }), illustrate: async () => Buffer.from('png') })
  const workDirectory = join(directory, '02-figures')
  mkdirSync(workDirectory)
  const ctx: StageContext = {
    jobId: 'replay', notebookId: notebook.id,
    input: { sourceIds, slideCount: 12, focus: '', slideInstructions: '', snapshot: createArtifactThemes(database).snapshot('paper') },
    outputPaths: [ledgerPath], workDirectory, signal: new AbortController().signal, reportProgress: () => {},
    runEngine: work => work.execute(work.engine, () => {}),
    piece: async (name, make) => {
      const path = join(workDirectory, name)
      if (!existsSync(path)) writeFileSync(path, await make())
      return path
    },
  }
  async function run() {
    const result = await type.stages.find(stage => stage.name === 'figures')!.run(ctx)
    if (!('json' in result)) throw new Error('Missing layout plan')
    return result.json as { plan: LayoutPlan }
  }
  return { directory, claims, engine, requests, realisticPlan, realisticResponse, run }
}

test('the synthetic 60-claim ledger yields the realistic planned layouts with a bounded engine response', async () => {
  const { claims, engine, requests, realisticPlan, realisticResponse, run } = setup()
  expect(claims).toHaveLength(60)
  engine.chat = async request => {
    requests.push(request)
    // Measured offline with llama-tokenize and Qwen3.5-9B: this synthetic response takes 1,113 tokens.
    return (request.max_tokens ?? 0) < 1113
      ? { ...reply(undefined), responseText: realisticResponse.slice(0, 1500), predictedTokens: request.max_tokens!, finishReason: 'length' }
      : { ...reply(realisticPlan), responseText: realisticResponse, predictedTokens: 1113 }
  }
  const { plan } = await run()
  expect(plan.layouts.map(slide => slide.layout)).toEqual(realisticPlan.layouts.map(slide => slide.layout))
  expect(plan.layouts[0].picture).toMatchObject({ kind: 'source-figure', src: 'citadex-media://figures/clockwork-orchard' })
  expect(plan.layouts[4].picture).toMatchObject({ kind: 'illustration', alt: 'A paper bridge connecting two islands' })
  expect(requests).toHaveLength(1)
})

test.each([
  ['truncated', 'response was truncated'],
  ['bad JSON', 'response was not valid JSON'],
  ['sections', 'invalid section count'],
  ['count', 'expected 10 content slides'],
  ['layout', 'invalid layout'],
  ['source page layout', 'invalid layout'],
  ['claims', 'invalid claim ids'],
  ['reference', 'unknown or trimmed claim'],
  ['budget', 'minimum request exceeds the 8192-token context budget'],
] as const)('logs and fails loudly for a %s plan instead of saving an all-Bullets fallback', async (scenario, reason) => {
  const { directory, engine, requests, realisticPlan, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  const value = structuredClone(realisticPlan)
  if (scenario === 'sections') value.sections = 99
  if (scenario === 'count') value.layouts.pop()
  if (scenario === 'layout') Object.assign(value.layouts[0], { layout: 'Unknown' })
  if (scenario === 'source page layout') Object.assign(value.layouts[0], { layout: 'SourcePage' })
  if (scenario === 'claims') value.layouts[0].claimIds = []
  if (scenario === 'reference') value.layouts[0].claimIds = ['c999']
  engine.countChatTokens = async () => scenario === 'budget' ? 9000 : 100
  engine.chat = async request => {
    requests.push(request)
    return scenario === 'truncated' ? { ...reply(value), finishReason: 'length' }
      : scenario === 'bad JSON' ? { ...reply(undefined), responseText: '{broken JSON' } : reply(value)
  }
  await expect(run()).rejects.toThrow(reason)
  expect(requests).toHaveLength(scenario === 'budget' ? 0 : 2)
  expect(log.mock.calls.flat().join(' ')).toContain(reason)
  expect(readFileSync(join(directory, 'job.log'), 'utf8')).toContain(reason)
  expect(existsSync(join(directory, '02-figures', 'layout-plan.json'))).toBe(false)
})

test.each(['initial', 'retry'] as const)('fits the synthetic ledger and complete response budget on the %s plan request', async scenario => {
  const { directory, engine, requests, realisticPlan, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  const offered = (request: LlamaChatRequest) => JSON.parse(String(request.messages[0].content).split('Claims:\n')[1].split('\n')[0]) as { id: string }[]
  engine.countChatTokens = async request => (scenario === 'initial' || String(request.messages[0].content).includes('previous response')) && offered(request).length > 10 ? 6000 : 5000
  engine.chat = async request => {
    requests.push(request)
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    if (scenario === 'retry' && requests.length === 1) return reply(undefined)
    expect(offered(request).map(claim => claim.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10'])
    const ids = new Set(offered(request).map(claim => claim.id))
    expect((request.response_format!.json_schema.schema as { properties: { layouts: { items: { properties: { claimIds: { items: { enum: string[] } } } } } } }).properties.layouts.items.properties.claimIds.items.enum).toEqual([...ids])
    return reply({ ...realisticPlan, layouts: realisticPlan.layouts.map((slide, i) => ({ ...slide, claimIds: [`c${i + 1}`] })) })
  }
  const { plan } = await run()
  expect(plan.layouts.map(slide => slide.layout)).toEqual(realisticPlan.layouts.map(slide => slide.layout))
  expect(requests).toHaveLength(scenario === 'initial' ? 1 : 2)
  if (scenario === 'retry') expect(readFileSync(join(directory, 'job.log'), 'utf8')).toContain('response was not valid JSON')
})

test('a deterministic repair logs its reason and satisfies the layout variety rules', async () => {
  const { directory, engine, realisticPlan, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  engine.chat = async () => reply({ ...realisticPlan, layouts: realisticPlan.layouts.map(slide => ({ ...slide, layout: 'Bullets' })) })
  const { plan } = await run()
  const layouts = ['Title', ...plan.layouts.map(slide => slide.layout), 'Recap']
  expect(new Set(layouts).size).toBeGreaterThanOrEqual(5)
  for (let i = 1; i < layouts.length; i++) expect(layouts[i]).not.toBe(layouts[i - 1])
  expect(log.mock.calls.flat().join(' ')).toContain('Layout plan fallback: repairing layout variety')
  expect(readFileSync(join(directory, 'job.log'), 'utf8')).toContain('Reason: Never use the same layout two slides in a row')
})
