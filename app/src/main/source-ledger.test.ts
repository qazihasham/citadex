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
