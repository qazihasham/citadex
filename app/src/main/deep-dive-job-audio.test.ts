import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createDeepDiveJobType } from './deep-dive-job'
import { addFillers, turnGaps } from './deep-dive-delivery'
import { EngineScheduler, type Engine } from './engine-scheduler'
import { createJobs } from './jobs'
import { readMonoPcmWav, writeMonoPcmWav, type AudioCppEngine, type voiceHostTurns } from './higgs'
import { createWorkspace } from './workspace'
import type { LlamaServer } from './llama-server'
import { createArtifacts } from './artifacts'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

type AudioTestTurn = {
  slot: number
  voiceName: string
  units: { id: string; kind: 'factual' | 'connective'; text: string; citations: { sourceId: string; passage: { page: number; text: string }; quote: string }[]; fixed?: boolean }[]
}

function clip(samples: number, value: number) {
  return writeMonoPcmWav({ sampleRate: 10, samples: new Int16Array(samples).fill(value) })
}

function setup(turnsOverride?: AudioTestTurn[]) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-deep-dive-audio-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  writeFileSync(join(directory, 'catalogue.json'), JSON.stringify({ voices: [
    { id: 'ada', name: 'Ada', reference: 'ada.wav', referenceText: 'I am Ada.' },
    { id: 'sam', name: 'Sam', reference: 'sam.wav', referenceText: 'I am Sam.' },
  ] }))
  const scheduler = new EngineScheduler()
  cleanups.push(() => scheduler.stop())
  const engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'> = {
    id: 'fake-llm', device: 'gpu', isRunning: () => true, start: async () => {}, stop: vi.fn(async () => {}),
    chat: async () => { throw new Error('No LLM needed for audio stages') }, countChatTokens: async () => 0,
  }
  const audioEngine: Engine & Pick<AudioCppEngine, 'run'> = {
    id: 'fake-audio', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {},
    run: async () => { throw new Error('No audio.cpp process in tests') },
  }
  const voice = vi.fn<typeof voiceHostTurns>().mockImplementation(async options =>
    options.voiceRef.name === 'Ada' ? [clip(10, 11), clip(20, 33)] : [clip(5, 22)])
  const turns = turnsOverride ?? [
    { slot: 1, voiceName: 'Ada', units: [
      { id: 'u1', kind: 'factual', text: 'The rate was 15%.', citations: [{ sourceId: 'source', passage: { page: 1, text: 'The rate was 15%.' }, quote: 'The rate was 15%.' }] },
      { id: 'u2', kind: 'connective', text: 'What does that mean?', citations: [] },
    ] },
    { slot: 2, voiceName: 'Sam', units: [{ id: 'u3', kind: 'connective', text: 'Let us explain.', citations: [] }] },
    { slot: 1, voiceName: 'Ada', units: [{ id: 'u4', kind: 'connective', text: 'Thanks for listening.', citations: [] }] },
  ]
  const input = { minutes: 5, sourceIds: ['source'], lineUp: { hosts: [
    { slot: 2, voiceId: 'sam', voiceName: 'Sam' }, { slot: 1, voiceId: 'ada', voiceName: 'Ada' },
  ] } }
  const type = createDeepDiveJobType({ database, scheduler, engine, retrieve: async () => [],
    artifacts: createArtifacts(database, { storageRoot: directory, workspace: createWorkspace(database) }),
    audioEngine, voicesDirectory: directory, voiceHostTurns: voice })
  const notebookId = createWorkspace(database).create('Research').id
  function start(assembly = false) {
    const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [{ ...type,
      stages: type.stages.slice(0, assembly ? 5 : 4).map((stage, index) => index < 3
        ? { ...stage, run: async () => ({ json: { turns, report: {} } }) } : stage),
    }] })
    cleanups.push(() => jobs.stop())
    return jobs
  }
  return { directory, database, scheduler, engine, audioEngine, voice, turns, input, notebookId, start }
}

test('records each Host in slot order with their Voice through the GPU scheduler', async () => {
  const { start, input, notebookId, voice, directory, scheduler, engine, audioEngine, turns } = setup()
  await scheduler.run({ engine, execute: async () => {} })
  const scheduled = vi.spyOn(scheduler, 'run')
  const jobs = start()
  jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const job = jobs.list(notebookId)[0]
  expect(job).toMatchObject({ state: 'done', currentStage: 'voicing', progress: 1 })
  const voicedTexts = addFillers(turns, job.id)
  expect(voice.mock.calls.map(([options]) => ({ texts: options.texts, voiceRef: options.voiceRef }))).toEqual([
    { texts: [voicedTexts[0].join(' '), voicedTexts[2].join(' ')], voiceRef: { path: join(directory, 'ada.wav'), text: 'I am Ada.', name: 'Ada' } },
    { texts: [voicedTexts[1].join(' ')], voiceRef: { path: join(directory, 'sam.wav'), text: 'I am Sam.', name: 'Sam' } },
  ])
  expect(scheduled.mock.calls.map(([work]) => work.engine)).toEqual([audioEngine, audioEngine])
  expect(engine.stop).toHaveBeenCalledOnce()
  const voiced = JSON.parse(readFileSync(job.stages[3].outputPath!, 'utf8'))
  expect(voiced.turns).toEqual([
    { slot: 1, clipFile: expect.any(String), duration: 1 },
    { slot: 2, clipFile: expect.any(String), duration: 0.5 },
    { slot: 1, clipFile: expect.any(String), duration: 2 },
  ])
  expect(voiced.turns.every((turn: { clipFile: string }) => existsSync(turn.clipFile))).toBe(true)
})

test('chunks a long Host turn at Unit boundaries and joins its clips with 0.15 second gaps', async () => {
  const unitTexts = Array.from({ length: 9 }, (_, index) => `${`unit${index + 1} `.repeat(index === 8 ? 27 : 26).trim()}.`)
  const turns: AudioTestTurn[] = [
    { slot: 1, voiceName: 'Ada', units: [{ id: 'start', kind: 'connective', text: 'Start.', citations: [], fixed: true }] },
    { slot: 2, voiceName: 'Sam', units: unitTexts.map((text, index) => ({ id: `u${index}`, kind: 'connective', text, citations: [], fixed: true })) },
    { slot: 1, voiceName: 'Ada', units: [{ id: 'end', kind: 'connective', text: 'End.', citations: [], fixed: true }] },
  ]
  const { start, input, notebookId, voice } = setup(turns)
  voice.mockReset().mockImplementation(async ({ texts }) => texts.map((_, index) =>
    writeMonoPcmWav({ sampleRate: 20, samples: new Int16Array(2).fill(index + 1) })))
  const jobs = start()
  jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const job = jobs.list(notebookId)[0]
  const samTexts = voice.mock.calls.find(([options]) => options.voiceRef.name === 'Sam')![0].texts
  expect(samTexts.map(text => text.split(/\s+/).length)).toEqual([52, 52, 52, 52, 27])
  expect(samTexts).toEqual([
    `${unitTexts[0]} ${unitTexts[1]}`, `${unitTexts[2]} ${unitTexts[3]}`,
    `${unitTexts[4]} ${unitTexts[5]}`, `${unitTexts[6]} ${unitTexts[7]}`, unitTexts[8],
  ])
  const voiced = JSON.parse(readFileSync(job.stages[3].outputPath!, 'utf8'))
  const joined = readMonoPcmWav(readFileSync(voiced.turns[1].clipFile))
  expect([...joined.samples]).toEqual([1, 1, 0, 0, 0, 2, 2, 0, 0, 0, 3, 3, 0, 0, 0, 4, 4, 0, 0, 0, 5, 5])
  expect(voiced.turns[1].duration).toBe(1.1)
})

test('splits an oversized Unit at sentence boundaries', async () => {
  const sentences = Array.from({ length: 3 }, (_, index) => `${`sentence${index + 1} `.repeat(29).trim()} ${index + 1}.`)
  const turns: AudioTestTurn[] = [
    { slot: 1, voiceName: 'Ada', units: [{ id: 'start', kind: 'connective', text: 'Start.', citations: [], fixed: true }] },
    { slot: 2, voiceName: 'Sam', units: [{ id: 'long', kind: 'connective', text: sentences.join(' '), citations: [], fixed: true }] },
    { slot: 1, voiceName: 'Ada', units: [{ id: 'end', kind: 'connective', text: 'End.', citations: [], fixed: true }] },
  ]
  const { start, input, notebookId, voice } = setup(turns)
  voice.mockReset().mockImplementation(async ({ texts }) => texts.map(() => clip(2, 4)))
  const jobs = start()
  jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const samTexts = voice.mock.calls.find(([options]) => options.voiceRef.name === 'Sam')![0].texts
  expect(samTexts).toEqual([`${sentences[0]} ${sentences[1]}`, sentences[2]])
  expect(samTexts.every(text => text.split(/\s+/).length <= 60)).toBe(true)
})

test('after a crash in Host 2, restart and Retry reuse Host 1 clips', async () => {
  const { start, input, notebookId, voice } = setup()
  voice.mockReset().mockResolvedValueOnce([clip(10, 11), clip(20, 33)])
    .mockRejectedValueOnce(new Error('Host 2 crashed'))
    .mockResolvedValueOnce([clip(5, 22)])
  let jobs = start()
  jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const failed = jobs.list(notebookId)[0]
  expect(failed).toMatchObject({ state: 'failed', currentStage: 'voicing', error: 'Host 2 crashed', progress: 0.5 })
  await jobs.stop()
  jobs = start()
  jobs.retry(failed.id)
  await jobs.idle()
  expect(jobs.list(notebookId)[0]).toMatchObject({ state: 'done', error: null })
  expect(voice.mock.calls.map(([options]) => options.voiceRef.name)).toEqual(['Ada', 'Sam', 'Sam'])
  const voiced = JSON.parse(readFileSync(jobs.list(notebookId)[0].stages[3].outputPath!, 'utf8'))
  expect(voiced.turns.map((turn: { clipFile: string }) => [...readMonoPcmWav(readFileSync(turn.clipFile)).samples]))
    .toEqual([Array(10).fill(11), Array(5).fill(22), Array(20).fill(33)])
})

test('Retry records only the missing turn while reusing the other saved turns of a Host', async () => {
  const { start, input, notebookId, voice, directory } = setup()
  voice.mockReset().mockResolvedValueOnce([clip(10, 11), clip(20, 33)])
    .mockRejectedValueOnce(new Error('Host 2 crashed'))
    .mockImplementation(async ({ texts, voiceRef }) => texts.map(() => clip(5, voiceRef.name === 'Ada' ? 33 : 22)))
  const jobs = start()
  const job = jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const workDir = join(directory, 'Jobs', job.id, '04-voicing')
  const pieces = readdirSync(workDir, { recursive: true }).map(String).filter(name => name.endsWith('.wav'))
  expect(pieces).toHaveLength(2)
  rmSync(join(workDir, pieces[1]))
  jobs.retry(job.id)
  await jobs.idle()
  expect(jobs.list(notebookId)[0].state).toBe('done')
  const adaCalls = voice.mock.calls.filter(([options]) => options.voiceRef.name === 'Ada')
  expect(adaCalls.map(([options]) => options.texts.length)).toEqual([2, 1])
})

test('assembles script-ordered audio with seeded pauses and a timed, cited transcript without GPU work', async () => {
  const { start, input, notebookId, scheduler, turns } = setup()
  const scheduled = vi.spyOn(scheduler, 'run')
  const jobs = start(true)
  jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  const job = jobs.list(notebookId)[0]
  expect(job).toMatchObject({ state: 'done', currentStage: 'assembly' })
  expect(scheduled).toHaveBeenCalledTimes(2)
  const path = job.stages[4].outputPath!
  expect(path).toMatch(/05-assembly\.wav$/)
  const wav = readMonoPcmWav(readFileSync(path))
  expect(wav.sampleRate).toBe(10)
  const gaps = turnGaps(turns, job.id).map(gap => Math.round(gap * wav.sampleRate))
  expect([...wav.samples]).toEqual([
    ...Array(10).fill(11), ...Array(gaps[0]).fill(0), ...Array(5).fill(22), ...Array(gaps[1]).fill(0), ...Array(20).fill(33),
  ])
  expect(wav.samples.length).toBe(35 + gaps[0] + gaps[1])
  const transcript = JSON.parse(readFileSync(join(dirname(path), '05-assembly.transcript.json'), 'utf8'))
  expect(transcript).toEqual({ lines: [
    { slot: 1, voiceName: 'Ada', start: 0, end: 1, units: turns[0].units },
    { slot: 2, voiceName: 'Sam', start: (10 + gaps[0]) / 10, end: (15 + gaps[0]) / 10, units: turns[1].units },
    { slot: 1, voiceName: 'Ada', start: (15 + gaps[0] + gaps[1]) / 10, end: (35 + gaps[0] + gaps[1]) / 10, units: turns[2].units },
  ] })
})

test('assembly rejects clips with different sample rates instead of changing a Host Voice speed', async () => {
  const { start, input, notebookId, voice } = setup()
  voice.mockReset().mockResolvedValueOnce([clip(10, 11), clip(20, 33)]).mockResolvedValueOnce([
    writeMonoPcmWav({ sampleRate: 20, samples: new Int16Array(10).fill(22) }),
  ])
  const jobs = start(true)
  jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  await jobs.idle()
  expect(jobs.list(notebookId)[0]).toMatchObject({ state: 'failed', currentStage: 'assembly',
    error: 'Host clips have different sample rates' })
})

test('cancellation aborts voicing and a late result cannot recreate the job or start assembly', async () => {
  const { start, input, notebookId, voice, directory } = setup()
  let signal: AbortSignal | undefined
  let release!: (clips: Buffer[]) => void
  voice.mockImplementationOnce(options => {
    signal = options.signal
    return new Promise(resolve => { release = resolve })
  })
  const jobs = start(true)
  const job = jobs.enqueue({ notebookId, type: 'deep-dive', title: 'Podcast', input })
  try {
    await vi.waitFor(() => expect(signal).toBeDefined())
    await jobs.cancel(job.id)
    expect(signal!.aborted).toBe(true)
  } finally { release?.([clip(10, 11), clip(20, 33)]) }
  await jobs.idle()
  await Promise.resolve()
  expect(voice).toHaveBeenCalledOnce()
  expect(jobs.list(notebookId)).toEqual([])
  expect(existsSync(join(directory, 'Jobs', job.id))).toBe(false)
})
