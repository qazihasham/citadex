import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { createDeepDiveJobType } from './deep-dive-job'
import { createJobs } from './jobs'
import { registerJobsHandlers } from './ipc'
import { createWorkspace } from './workspace'
import { jobsChannels } from '../shared/jobs'
import { createLineUp } from './line-up'
import { writeMonoPcmWav } from './higgs'
import { createArtifacts } from './artifacts'

test('starts a Deep Dive job with valid Notebook Sources and saves a podcast Artifact', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-deep-dive-'))
  writeFileSync(join(directory, 'catalogue.json'), JSON.stringify({ voices: [
    { id: 'david', name: 'David', description: 'Friendly and relaxed', reference: 'david.wav', referenceText: 'I am David.' },
    { id: 'siren', name: 'Siren', description: 'Warm and upbeat' },
    { id: 'ryan', name: 'Ryan', description: 'Warm and steady' },
    { id: 'lauren', name: 'Lauren', description: 'Warm and articulate' },
  ] }))
  const database = openDatabase(join(directory, 'citadex.db'))
  database.run('UPDATE roles SET instructions = ? WHERE id = ?', 'Updated lead instructions', 'lead')
  database.run('UPDATE roles SET deleted_at = ? WHERE id = ?', new Date().toISOString(), 'skeptic')
  const lineUp = createLineUp(database, directory, () => 8192)
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const sourceId = 'source-in-notebook'
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', ?)", sourceId, 'hash', 'source.pdf', 'source.pdf', 'Source', new Date().toISOString())
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, sourceId)
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('p', ?, 'page', 1, 'The rate was 15%.')", sourceId)
  const scheduler = new EngineScheduler()
  const deepDiveJobType = createDeepDiveJobType({ database, scheduler, retrieve: async () => [],
    artifacts: createArtifacts(database, { storageRoot: directory, workspace }),
    voicesDirectory: directory,
    audioEngine: { id: 'fake-audio', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {},
      run: async () => { throw new Error('No audio.cpp process in tests') } },
    voiceHostTurns: async options => options.texts.map(() => writeMonoPcmWav({ sampleRate: 10, samples: new Int16Array(10) })),
    engine: {
    id: 'fake-llm', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async () => 100,
    chat: async request => ({ json: request.response_format?.json_schema.name === 'claim_ledger'
      ? { claims: [{ passageId: 'p1', claim: 'The rate was 15%.', quote: 'The rate was 15%' }] }
      : request.response_format?.json_schema.name === 'grounding_verdict'
        ? { claims: String(request.messages[0].content).includes('Unit kind: connective') ? [] : [{ claim: 'The rate was 15%.', status: 'stated' }], reason: 'Checked.' }
        : { turns: [{ speaker: 'David', units: [
          { kind: 'factual', text: 'The rate was 15%.', claimIds: ['c1'] },
          { kind: 'connective', text: Array.from({ length: 495 }, () => 'word').join(' '), claimIds: [] },
        ] }] },
      responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }),
  } })
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [deepDiveJobType] })
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  registerJobsHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, jobs, undefined,
    (notebookId, id) => Boolean(database.get('SELECT 1 FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, id)), lineUp)
  const start = handlers.get(jobsChannels.startDeepDive)!

  try {
    const input = { minutes: 10, sourceIds: [sourceId], focus: '  compare the methods  ', lineUp: { hosts: [
      { slot: 1, voiceId: 'david', roleId: 'lead' },
      { slot: 2, voiceId: 'siren', roleId: 'curious-co-host' },
    ] } }
    const queued = start({}, notebook.id, input) as Awaited<ReturnType<typeof jobs.enqueue>>
    expect(queued).toMatchObject({ type: 'deep-dive', title: 'Deep Dive · 10 min', state: 'queued', input: {
      minutes: 10, sourceIds: [sourceId], focus: 'compare the methods', lineUp: { hosts: [
        { slot: 1, voiceId: 'david', voiceName: 'David', roleId: 'lead', roleName: 'Lead', roleInstructions: 'Updated lead instructions' },
        { slot: 2, voiceId: 'siren', voiceName: 'Siren', roleId: 'curious-co-host', roleName: 'Curious co-host', roleInstructions: expect.any(String) },
      ] },
    } })
    expect(() => start({}, notebook.id, { ...input, focus: 'x'.repeat(2001) })).toThrow(TypeError)
    await jobs.idle()
    expect(handlers.get(jobsChannels.list)!({}, notebook.id)).toMatchObject([{
      id: queued.id, state: 'done', error: null,
      stages: [
        { name: 'ledger', step: 'Reading your Sources', state: 'done', progress: 1 },
        { name: 'script', step: 'Writing the script', state: 'done', progress: 1 },
        { name: 'grounding', step: 'Checking the script', state: 'done', progress: 1, error: null },
        { name: 'voicing', step: 'Recording the voices', state: 'done', progress: 1, error: null },
        { name: 'assembly', step: 'Putting the episode together', state: 'done', error: null },
        { name: 'save', step: 'Saving the podcast', state: 'done', error: null },
      ],
    }])

    for (const [badNotebookId, badInput] of [
      [null, input], [2, input], ['', input],
      [notebook.id, null], [notebook.id, { minutes: 3, sourceIds: [sourceId] }],
      [notebook.id, { minutes: 10, sourceIds: [] }], [notebook.id, { minutes: 10, sourceIds: [''] }],
      [notebook.id, { minutes: 10, sourceIds: [3] }], [notebook.id, { minutes: 10, sourceIds: ['foreign-source'] }],
    ] as const) expect(() => start({}, badNotebookId, badInput)).toThrow(TypeError)
    for (const badLineUp of [
      { hosts: [{ slot: 1, voiceId: 'david', roleId: 'lead' }, { slot: 2, voiceId: 'siren', roleId: 'lead' }, { slot: 3, voiceId: 'ryan', roleId: 'skeptic' }] },
      { hosts: [{ slot: 1, voiceId: 'david', roleId: 'lead' }, { slot: 2, voiceId: 'david', roleId: 'curious-co-host' }] },
      { hosts: [{ slot: 1, voiceId: 'missing', roleId: 'lead' }, { slot: 2, voiceId: 'siren', roleId: 'curious-co-host' }] },
      { hosts: [{ slot: 1, voiceId: 'david', roleId: 'lead' }, { slot: 2, voiceId: 'siren', roleId: 'skeptic' }] },
      { hosts: [{ slot: 2, voiceId: 'david', roleId: 'lead' }, { slot: 1, voiceId: 'siren', roleId: 'curious-co-host' }] },
    ]) expect(() => start({}, notebook.id, { ...input, lineUp: badLineUp })).toThrow(TypeError)
    expect(() => start({}, notebook.id, input, 'extra')).toThrow(TypeError)
  } finally {
    await jobs.stop()
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
