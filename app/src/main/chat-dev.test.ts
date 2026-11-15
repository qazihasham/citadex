import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { runDevChat } from './chat-dev'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { LlamaServer, type LlamaChatResponse } from './llama-server'

test('the reviewer command prints timed steps, Source titles, pages, exact quotes and cuts', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-chat-dev-'))
  const path = join(directory, 'chat.db')
  const database = openDatabase(path)
  database.run("UPDATE settings SET value = '1' WHERE key = 'grounding.enabled'")
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Golden PDFs')
  database.run(`INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created)
    VALUES ('golden', 'sha', 'golden.pdf', 'golden.pdf', 'pdf', 'Golden Source', 'ready', 'now')`)
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'golden')
  database.run(`INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('passage', 'golden', 'page', 4, 'Training helped.')`)
  database.close()
  vi.stubEnv('CITADEX_DATABASE_PATH', path)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(LlamaServer.prototype, 'start').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'isRunning').mockReturnValue(true)
  const stop = vi.spyOn(LlamaServer.prototype, 'stop').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'embed').mockResolvedValue([Array<number>(768).fill(0)])
  vi.spyOn(LlamaServer.prototype, 'chat').mockImplementation(async request => ({
    responseText: 'Unsupported.', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null,
    json: request.response_format?.json_schema.name === 'cited_answer'
      ? { units: [
          { kind: 'factual', text: 'Training helped.', citations: [{ passageId: 'p1', quote: 'Training helped.' }] },
          { kind: 'factual', text: 'Unsupported.', citations: [{ passageId: 'missing', quote: 'Invented.' }] },
        ] }
      : { claims: [{ claim: 'Training helped.', status: 'stated' }], reason: 'Checked' },
  } satisfies LlamaChatResponse))
  try {
    await runDevChat([notebook.id, 'Did training help?'])
    const output = log.mock.calls.map(args => args.join(' ')).join('\n')
    expect(output).toMatch(/finding.*\d+\.\d+s/)
    expect(output).toMatch(/writing.*\d+\.\d+s/)
    expect(output).toMatch(/checking.*2.*\d+\.\d+s/)
    expect(output).toContain('Golden Source · page 4')
    expect(output).toContain('"Training helped."')
    expect(output).toContain('Cuts (1)')
    expect(output).toContain('Unsupported.')
    expect(stop).toHaveBeenCalled()
    const reopened = openDatabase(path)
    try { expect(createWorkspace(reopened).listChats(notebook.id)[0].title).toBe('Did training help?') } finally { reopened.close() }
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true })
  }
})
