import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { readSourceLedger } from './source-ledger'

test('the shared ledger selects claims across the selected Sources and preserves exact evidence', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-ledger-'))
  const database = openDatabase(join(directory, 'test.db'))
  try {
    for (const id of ['first', 'second', 'unticked']) {
      database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', 'now')", id, id, id, id, id)
      database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, 'page', 3, 'The rate was 15%.')", id, id)
    }
    const scheduler = new EngineScheduler()
    const engine = {
      id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
      countChatTokens: async () => 100,
      chat: async () => ({ json: { claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%.' }] },
        responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }),
    }
    const claims = await readSourceLedger({ database, engine }, {
      jobId: 'job', notebookId: 'notebook', input: {}, outputPaths: [], workDirectory: directory,
      signal: new AbortController().signal, reportProgress: () => {}, piece: async () => { throw new Error('No pieces') },
      runEngine: work => scheduler.run(work),
    }, { sourceIds: ['first', 'second'], maxClaims: 2, focus: 'Rates' })
    expect(claims).toEqual([
      { id: 'c1', sourceId: 'first', sourceTitle: 'first', location: { type: 'page', number: 3 }, passageText: 'The rate was 15%.', quote: 'The rate was 15%.', claim: 'The rate was 15%.' },
      { id: 'c2', sourceId: 'second', sourceTitle: 'second', location: { type: 'page', number: 3 }, passageText: 'The rate was 15%.', quote: 'The rate was 15%.', claim: 'The rate was 15%.' },
    ])
  } finally {
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

function ledgerFixture(pages: number[]) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-ledger-'))
  const database = openDatabase(join(directory, 'test.db'))
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('deck', 'deck', 'deck', 'deck', 'pdf', 'deck', 'ready', 'now')")
  pages.forEach((page, index) => database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, 'deck', 'page', ?, ?)", `p-${index}`, page, `Finding on page ${page}.`))
  const scheduler = new EngineScheduler()
  const prompts: string[] = []
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async () => 100,
    chat: async (request: { messages: { content: unknown }[] }) => {
      const prompt = String(request.messages[0].content)
      prompts.push(prompt)
      const claims = [...prompt.matchAll(/\[p(\d+)\] ([^\n]*)/g)].map(([, id, text]) => ({ passageId: `p${id}`, claim: text, quote: text }))
      return { json: { claims }, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
    },
  }
  const ctx = { jobId: 'job', notebookId: 'notebook', input: {}, outputPaths: [], workDirectory: directory,
    signal: new AbortController().signal, reportProgress: () => {}, piece: async () => { throw new Error('No pieces') }, runEngine: <T,>(work: Parameters<typeof scheduler.run<never, T>>[0]) => scheduler.run(work) }
  return { directory, database, engine, ctx, prompts }
}

test('a ledger read per location asks about each page on its own, so every page can have claims', async () => {
  const { directory, database, engine, ctx, prompts } = ledgerFixture([1, 1, 2, 3, 3])
  try {
    const together = await readSourceLedger({ database, engine }, ctx as never, { sourceIds: ['deck'], maxClaims: 10 })
    expect(prompts).toHaveLength(1)
    expect(together).toHaveLength(5)
    prompts.length = 0
    const claims = await readSourceLedger({ database, engine }, ctx as never, { sourceIds: ['deck'], maxClaims: 10, perLocation: true })
    expect(prompts).toHaveLength(3)
    expect(prompts[0]).toContain('Finding on page 1.')
    expect(prompts[0]).not.toContain('Finding on page 2.')
    expect(claims.map(claim => claim.location.number)).toEqual([1, 1, 2, 3, 3])
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('a ledger read that may come back empty returns no claims instead of failing', async () => {
  const { directory, database, engine, ctx } = ledgerFixture([])
  try {
    await expect(readSourceLedger({ database, engine }, ctx as never, { sourceIds: ['deck'], maxClaims: 10 })).rejects.toThrow("Couldn't find claims")
    await expect(readSourceLedger({ database, engine }, ctx as never, { sourceIds: ['deck'], maxClaims: 10, allowEmpty: true })).resolves.toEqual([])
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})
