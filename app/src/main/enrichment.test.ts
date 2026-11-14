import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ChildProcess } from 'node:child_process'
import { PassThrough } from 'node:stream'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createEnrichment } from './enrichment'
import { createRetriever } from './retrieval'
import { createWorkspace } from './workspace'
import { createLibrary } from './library'
import { EngineScheduler } from './engine-scheduler'
import { createJobs } from './jobs'
import { enrichPdf, type EnrichmentProgress } from './docling'
import type { NotebookSource } from '../shared/citadex'
import { deferred } from './engine-deferred'
import type { JobType } from './jobs'
import { createSettings } from './settings'
import { createChat } from './chat'
import type { LlamaChatRequest, LlamaServer } from './llama-server'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { vi.useRealTimers(); for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

function setup(sidecar: typeof enrichPdf, types: JobType[] = [], log?: (line: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'citadex-enrichment-'))
  const database = openDatabase(join(root, 'citadex.db'))
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const scheduler = new EngineScheduler(log)
  const jobs = createJobs(database, { storageRoot: root, scheduler, types })
  const retriever = createRetriever(database, { embed: async texts => texts.map(() => [1, ...Array<number>(767).fill(0)]) })
  const chatEngine = { id: 'figure-chat', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    chat: vi.fn<LlamaServer['chat']>().mockResolvedValue({ responseText: 'A diagram with labelled parts.', reasoningChars: 0,
      promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }) }
  const runner = createEnrichment({ database, storageRoot: root, jobs, scheduler, retriever, engine: chatEngine, enrichPdf: sidecar, idleDelayMs: 10, log })
  const library = createLibrary(database, { storageRoot: root, workspace, parser: { readBatch: async (items, onResult) => {
    for (const item of items) onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Original passage.' }] })
  } }, enrichment: runner, pdfMetadataReader: async () => ({ pageTexts: [] }) })
  cleanups.push(async () => { await runner.stop(); await jobs.stop(); await scheduler.stop(); database.close(); rmSync(root, { recursive: true, force: true }) })
  async function importPdf(name = 'study.pdf', notebookOnly = false, notebookId = notebook.id) {
    const path = join(root, name)
    writeFileSync(path, name)
    const [outcome] = await library.import(notebookId, [path], { notebookOnly })
    return outcome.source!.id
  }
  return { root, database, workspace, notebook, scheduler, jobs, retriever, runner, library, importPdf, engine: chatEngine }
}

test('asking in Chat cancels a running Figure description before retrieval and requeues the Source within one second', async () => {
  const lines: string[] = []
  const log = (line: string) => lines.push(line)
  const app = setup(async (_pdf, outDir) => {
    writeFileSync(join(outDir, 'figure.png'), 'pixels')
    return { equations: [], tableRows: [], figures: [{ page: 1, bbox: [1, 2, 3, 4], caption: 'A chart.', image: 'figure.png' }] }
  }, [], log)
  const sourceId = await app.importPdf()
  const conversation = app.workspace.createChat(app.notebook.id)
  app.workspace.setChatSourceSelection(conversation.id, [sourceId])
  const release = deferred<void>()
  cleanups.push(async () => { release.resolve() })
  let signal: AbortSignal | undefined
  let abortedBeforeRetrieval: boolean | undefined
  app.engine.chat.mockImplementation(async (request, options) => {
    if (typeof request.messages[0].content !== 'string') {
      signal = options?.signal
      await Promise.race([release.promise, new Promise<void>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal!.reason), { once: true })
      })])
    }
    return { responseText: 'A chart.', json: { units: [] }, reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
  })
  const chat = createChat(app.database, { ...app, enrichment: app.runner, log, retrieve: async request => {
    // Retrieval is Chat's first scheduler caller (query embedding in production).
    abortedBeforeRetrieval = signal?.aborted
    return app.retriever.retrieve(request)
  } })
  vi.useFakeTimers()
  app.runner.start()
  await vi.advanceTimersByTimeAsync(10)
  expect(app.runner.state(sourceId)?.state).toBe('running')
  expect(app.engine.chat).toHaveBeenCalledTimes(1)
  const began = Date.now()
  let outcome: unknown
  const answer = chat.ask(conversation.id, 'What does the chart show?').then(value => { outcome = { value } }, error => { outcome = { error } })
  await vi.advanceTimersByTimeAsync(0)
  expect(outcome).toMatchObject({ value: { role: 'assistant' } })
  await answer
  expect(abortedBeforeRetrieval).toBe(true)
  expect(Date.now() - began).toBeLessThan(1000)
  expect(app.runner.state(sourceId)).toMatchObject({ state: 'queued', step: 'figures', done: 0, total: 1, error: null })
  expect(app.library.figures(sourceId)[0].description).toBeNull()
  const traces = lines.map(line => JSON.parse(line) as Record<string, unknown>)
  expect(traces).toEqual(expect.arrayContaining([
    expect.objectContaining({ component: 'enrichment', sourceId, event: 'yield-requested', step: 'figure-description' }),
    expect.objectContaining({ component: 'enrichment', sourceId, event: 'requeued', step: 'figure-description' }),
    expect.objectContaining({ component: 'chat', chatId: conversation.id, event: 'asked' }),
    expect.objectContaining({ component: 'chat', event: 'foreground-ready', elapsedMs: 0 }),
    expect.objectContaining({ component: 'scheduler', label: 'Chat answer', event: 'running' }),
  ]))
  for (const trace of traces) expect(trace.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/)
})

test.each(['Chat', 'quit'])('%s stops the PDF Enrichment process tree before continuing and requeues the Source', async kind => {
  const child = new ChildProcess()
  Object.defineProperty(child, 'pid', { value: 42 })
  child.stdout = new PassThrough()
  const release = deferred<void>()
  const killTree = vi.fn(async () => { await release.promise; child.emit('close', null) })
  const app = setup((pdf, outDir, options) => enrichPdf(pdf, outDir, { ...options, spawnProcess: () => child, killTree }))
  cleanups.push(async () => { release.resolve() })
  const sourceId = await app.importPdf()
  const conversation = app.workspace.createChat(app.notebook.id)
  app.workspace.setChatSourceSelection(conversation.id, [sourceId])
  app.engine.chat.mockResolvedValue({ responseText: '', json: { units: [] }, reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null })
  const chat = createChat(app.database, { ...app, enrichment: app.runner, retrieve: async request => {
    expect(killTree).toHaveResolved()
    return app.retriever.retrieve(request)
  } })
  vi.useFakeTimers()
  app.runner.start()
  await vi.advanceTimersByTimeAsync(10)
  expect(app.runner.state(sourceId)?.state).toBe('running')
  const began = Date.now()
  let finished = false
  const action = kind === 'Chat' ? chat.ask(conversation.id, 'What does the Source say?') : app.runner.stop()
  const outcome = action.then(value => { finished = true; return { value } }, error => ({ error }))
  await vi.advanceTimersByTimeAsync(0)
  expect(killTree).toHaveBeenCalledExactlyOnceWith(42)
  expect(finished).toBe(false)
  expect(app.engine.chat).not.toHaveBeenCalled()
  release.resolve()
  await vi.advanceTimersByTimeAsync(0)
  expect(await outcome).not.toHaveProperty('error')
  expect(finished).toBe(true)
  expect(Date.now() - began).toBeLessThan(1000)
  expect(app.runner.state(sourceId)).toMatchObject({ state: 'queued', error: null })
})

test('Enrichment describes stored figures once in order, reports figures progress and replaces figure passages on re-enrichment', async () => {
  const app = setup(async (_pdf, outDir) => {
    writeFileSync(join(outDir, 'figure.png'), 'pixels')
    return { equations: [], tableRows: [], figures: [
      { page: 3, bbox: [1, 2, 3, 4], caption: 'Training objective.', image: 'figure.png' },
      { page: 4, bbox: [1, 2, 3, 4], caption: '', image: 'figure.png' },
    ] }
  })
  const id = await app.importPdf()
  const progress: unknown[] = []
  app.engine.chat.mockImplementation(async () => {
    progress.push(app.runner.state(id))
    return { responseText: 'The loss curves decrease.', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
  })
  app.runner.start()
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  expect(progress).toMatchObject([{ step: 'figures', done: 0, total: 2 }, { step: 'figures', done: 1, total: 2 }])
  expect(app.runner.state(id)).toMatchObject({ done: 2, total: 2 })
  expect(app.engine.chat.mock.calls.map(([request]) => request)).toEqual([3, 4].map(page => ({
    messages: [{ role: 'user', content: [
      { type: 'text', text: `This is a figure from page ${page} of a research paper. Its caption: "${page === 3 ? 'Training objective.' : '(no caption)'}". Describe in at most 3 short factual sentences what the figure shows (type of chart or diagram, labelled parts, axes, visible values). Do not interpret beyond what is visible.` },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,cGl4ZWxz' } },
    ] }], temperature: 0.2, max_tokens: 220,
  })))
  const figures = app.library.figures(id)
  expect(figures).toMatchObject([{ description: 'The loss curves decrease.' }, { description: 'The loss curves decrease.' }])
  const retrieve = () => app.retriever.retrieve({ notebookId: app.notebook.id, sourceIds: [id], query: 'loss curves', limit: 20 })
  expect((await retrieve()).map(passage => passage.text)).toEqual(expect.arrayContaining([
    'Figure (page 3): Training objective.', 'Figure (page 3), described: The loss curves decrease.', 'Figure (page 4), described: The loss curves decrease.',
  ]))
  app.runner.enrichNow(id)
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  expect(app.engine.chat).toHaveBeenCalledTimes(4)
  expect(await retrieve()).toHaveLength(4)
  expect(app.library.figures(id).map(figure => figure.id)).not.toEqual(figures.map(figure => figure.id))
})

test.each(['Chat', 'Job'])('%s queued between figures preserves descriptions and a restarted runner describes only the rest', async kind => {
  let sidecarRuns = 0
  const app = setup(async (_pdf, outDir) => {
    sidecarRuns++
    writeFileSync(join(outDir, 'figure.png'), 'pixels')
    return { equations: [], tableRows: [], figures: [1, 2, 3].map(page => ({ page, bbox: [1, 2, 3, 4], caption: `Caption ${page}`, image: 'figure.png' })) }
  }, [{ type: 'foreground', stages: [{ name: 'work', step: 'Work', run: async () => { await foreground.promise; return { json: {} } } }] }])
  const first = deferred<void>()
  const foreground = deferred<void>()
  cleanups.push(async () => { first.resolve(); foreground.resolve() })
  const id = await app.importPdf()
  app.engine.chat.mockImplementation(async () => {
    if (app.engine.chat.mock.calls.length === 2) await first.promise
    return { responseText: 'A labelled chart.', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
  })
  vi.useFakeTimers()
  app.runner.start()
  await vi.advanceTimersByTimeAsync(10)
  expect(app.engine.chat).toHaveBeenCalledTimes(2)
  const chat = kind === 'Chat' ? app.scheduler.run({ engine, execute: () => foreground.promise }) : undefined
  if (kind === 'Job') app.jobs.enqueue({ notebookId: app.notebook.id, type: 'foreground', title: 'Foreground', input: {} })
  first.resolve()
  await vi.advanceTimersByTimeAsync(0)
  expect(app.runner.state(id)).toMatchObject({ state: 'queued', step: 'figures', done: 1, total: 3 })
  expect(app.library.figures(id)).toMatchObject([{ description: 'A labelled chart.' }, { description: null }, { description: null }])
  expect(app.engine.chat).toHaveBeenCalledTimes(2)
  await app.runner.stop()
  foreground.resolve()
  await chat
  await app.jobs.idle()
  app.runner.start()
  await vi.advanceTimersByTimeAsync(1010)
  expect(app.runner.state(id)).toMatchObject({ state: 'done', done: 3, total: 3 })
  expect(app.engine.chat).toHaveBeenCalledTimes(4)
  expect(sidecarRuns).toBe(1)
})

test('interrupted sidecar figures progress does not resume descriptions from an earlier Enrichment', async () => {
  let runs = 0
  const app = setup(async (_pdf, outDir, options) => {
    runs++
    if (runs === 2) {
      options?.onProgress?.({ step: 'figures', done: 1, total: 1 })
      await new Promise<void>((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal!.reason), { once: true }))
    }
    writeFileSync(join(outDir, 'figure.png'), 'pixels')
    return { equations: [], tableRows: [], figures: [{ page: 3, bbox: [1, 2, 3, 4], caption: runs === 1 ? 'Old caption.' : 'New caption.', image: 'figure.png' }] }
  })
  const id = await app.importPdf()
  app.runner.start()
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  const foreground = deferred<void>()
  cleanups.push(async () => { foreground.resolve() })
  vi.useFakeTimers()
  app.runner.enrichNow(id)
  await vi.advanceTimersByTimeAsync(10)
  expect(runs).toBe(2)
  const chat = app.scheduler.run({ engine, execute: () => foreground.promise })
  await vi.advanceTimersByTimeAsync(0)
  expect(app.runner.state(id)?.state).toBe('queued')
  foreground.resolve()
  await chat
  await vi.advanceTimersByTimeAsync(1010)
  expect(app.runner.state(id)?.state).toBe('done')
  expect(runs).toBe(3)
  expect(app.library.figures(id)).toMatchObject([{ caption: 'New caption.' }])
})

test('Enrichment stores exact Code listings with language and line numbers and replaces them', async () => {
  let run = 0
  const app = setup(async (_pdf, outDir) => {
    run++
    writeFileSync(join(outDir, 'figure.png'), 'figure pixels')
    return {
      equations: [{ page: 3, latex: 'E = mc^2 & & ( 1 ) & & 6 4', text: 'Mass energy relation.' }],
      tableRows: [{ page: 4, table: 2, row: 3, header: ['Model', 'Accuracy'], cells: ['CNN', '98%'], text: 'Model: CNN; Accuracy: 98%' }],
      codeListings: [{ page: 6, text: run === 1 ? 'def fit(x):\n    return x + 1' : '...\nreturn x + 2', language: 'python', lineNumbers: run === 1 ? [40, 41] : [null, 557] }],
      figures: [{ page: 5, bbox: [1, 2, 3, 4], caption: 'Network architecture', image: 'figure.png' }],
    }
  })
  const id = await app.importPdf()
  app.runner.enqueue(id)
  app.runner.start()
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  const retrieve = () => app.retriever.retrieve({ notebookId: app.notebook.id, sourceIds: [id], query: 'energy CNN', limit: 10 })
  expect((await retrieve()).map(passage => passage.text)).toEqual(expect.arrayContaining([
    'Original passage.', 'Equation (page 3): E = mc^2\nMass energy relation.', 'Table 2, row 3: Model: CNN; Accuracy: 98%',
  ]))
  expect(app.database.all("SELECT text, code_language, line_numbers FROM passages WHERE source_id = ? AND kind = 'code'", id)).toEqual([
    { text: 'def fit(x):\n    return x + 1', code_language: 'python', line_numbers: '[40,41]' },
  ])
  const figures = app.library.figures(id)
  expect(figures).toMatchObject([{ page: 5, bbox: [1, 2, 3, 4], caption: 'Network architecture' }])
  expect(figures[0].imagePath.startsWith(join(app.root, 'Library', id, 'figures'))).toBe(true)
  expect(readFileSync(figures[0].imagePath, 'utf8')).toBe('figure pixels')
  app.runner.enrichNow(id)
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  expect(await retrieve()).toHaveLength(6)
  expect(app.database.all("SELECT text, code_language, line_numbers FROM passages WHERE source_id = ? AND kind = 'code'", id)).toEqual([
    { text: '...\nreturn x + 2', code_language: 'python', line_numbers: '[null,557]' },
  ])
  expect(app.library.figures(id)).toHaveLength(1)
  expect(readdirSync(join(app.root, 'Library', id, 'figures'))).toHaveLength(1)
})

const engine = { id: 'chat', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {} }

test('Enrichment waits for queued Jobs and scheduler work to finish', async () => {
  let runs = 0
  const jobGate = deferred<void>()
  const chatGate = deferred<void>()
  const app = setup(async () => { runs++; return { equations: [], tableRows: [], figures: [] } }, [
    { type: 'test', stages: [{ name: 'work', step: 'Work', run: async () => { await jobGate.promise; return { json: {} } } }] },
  ])
  const id = await app.importPdf()
  app.jobs.enqueue({ notebookId: app.notebook.id, type: 'test', title: 'Deep Dive', input: {} })
  expect(app.jobs.isIdle()).toBe(false)
  const chat = app.scheduler.run({ engine, execute: () => chatGate.promise })
  expect(app.scheduler.isIdle()).toBe(false)
  app.runner.enqueue(id)
  vi.useFakeTimers()
  app.runner.start()
  await vi.advanceTimersByTimeAsync(40)
  expect(runs).toBe(0)
  jobGate.resolve()
  await app.jobs.idle()
  await vi.advanceTimersByTimeAsync(40)
  expect(runs).toBe(0)
  chatGate.resolve()
  await chat
  await vi.advanceTimersByTimeAsync(1010)
  expect(app.runner.state(id)?.state).toBe('done')
  expect(runs).toBe(1)
})

test.each(['Chat', 'Job'])('%s starting mid-run aborts Enrichment and the interrupted Source resumes first after idle', async kind => {
  const calls: string[] = []
  let signal: AbortSignal | undefined
  const gate = deferred<void>()
  const app = setup(async (pdf, _outDir, options) => {
    calls.push(pdf)
    if (calls.length === 1) {
      signal = options?.signal
      await new Promise<void>((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal!.reason), { once: true }))
    }
    return { equations: [], tableRows: [], figures: [] }
  }, [{ type: 'test', stages: [{ name: 'work', step: 'Work', run: async () => { await gate.promise; return { json: {} } } }] }])
  const first = await app.importPdf('first.pdf')
  const second = await app.importPdf('second.pdf')
  app.runner.enqueue(first)
  app.runner.enqueue(second)
  vi.useFakeTimers()
  app.runner.start()
  await vi.advanceTimersByTimeAsync(10)
  expect(calls).toHaveLength(1)
  const chat = kind === 'Chat' ? app.scheduler.run({ engine, execute: () => gate.promise }) : undefined
  if (kind === 'Job') app.jobs.enqueue({ notebookId: app.notebook.id, type: 'test', title: 'Deep Dive', input: {} })
  expect(signal?.aborted).toBe(true)
  await vi.advanceTimersByTimeAsync(0)
  expect(app.runner.state(first)?.state).toBe('queued')
  await vi.advanceTimersByTimeAsync(40)
  expect(calls).toHaveLength(1)
  gate.resolve()
  await chat
  await app.jobs.idle()
  await vi.advanceTimersByTimeAsync(1010)
  expect(app.runner.state(second)?.state).toBe('done')
  expect(app.runner.state(first)?.state).toBe('done')
  expect(calls.map(path => path.endsWith('first.pdf'))).toEqual([true, true, false])
})

test('starting after a restart recovers running and queued Enrichment', async () => {
  const sidecar: typeof enrichPdf = async () => ({ equations: [], tableRows: [], figures: [] })
  const app = setup(sidecar)
  const first = await app.importPdf('interrupted.pdf')
  const second = await app.importPdf('queued.pdf')
  app.runner.enqueue(first)
  app.runner.enqueue(second)
  app.database.run("UPDATE source_enrichment SET state = 'running' WHERE source_id = ?", first)
  const recoveredDatabase = openDatabase(join(app.root, 'citadex.db'))
  const recovered = createEnrichment({ ...app, database: recoveredDatabase, storageRoot: app.root, enrichPdf: sidecar, idleDelayMs: 10 })
  cleanups.push(async () => { await recovered.stop(); recoveredDatabase.close() })
  recovered.start()
  expect(recovered.state(first)?.state).toBe('queued')
  await expect.poll(() => recovered.state(first)?.state).toBe('done')
  await expect.poll(() => recovered.state(second)?.state).toBe('done')
})

test('Ready PDFs enqueue automatically in the Library and Notebook-only; non-PDFs, Note-Sources and auto-off do not', async () => {
  const app = setup(async () => ({ equations: [], tableRows: [], figures: [] }))
  const settings = createSettings(app.database)
  expect(settings.get('enrichment.auto')).toBe('1')
  const libraryPdf = await app.importPdf('library.PDF', false, '')
  const notebookPdf = await app.importPdf('notebook.pdf', true)
  expect(app.runner.state(libraryPdf)?.state).toBe('queued')
  expect(app.runner.state(notebookPdf)?.state).toBe('queued')
  expect(app.library.listLibrary({})).toMatchObject([{ id: libraryPdf, enrichment: { state: 'queued', step: null, done: null, total: null } }])
  expect(app.library.listNotebookSources(app.notebook.id)).toMatchObject([{ id: notebookPdf, state: 'ready', enrichment: { state: 'queued' } }])
  for (const name of ['study.docx', 'slides.pptx', 'rows.xlsx']) {
    const id = await app.importPdf(name)
    expect(app.runner.state(id)).toBeNull()
  }
  const note = app.workspace.createNote(app.notebook.id)
  const noteSource = await app.library.snapshotNote(note)
  expect(app.runner.state(noteSource.id)).toBeNull()
  settings.set('enrichment.auto', '0')
  const off = await app.importPdf('off.pdf')
  expect(app.runner.state(off)).toBeNull()
  expect(app.library.listNotebookSources(app.notebook.id).find(source => source.id === off)?.enrichment).toBeNull()
  app.runner.enrichNow(off)
  app.runner.start()
  await expect.poll(() => app.runner.state(off)?.state).toBe('done')
})

test('a failed Enrichment leaves the Source Ready and Enrich now retries with auto off', async () => {
  let fail = true
  const app = setup(async () => {
    if (fail) throw new Error('Sidecar failed to read equations')
    return { equations: [], tableRows: [], figures: [] }
  })
  const id = await app.importPdf()
  createSettings(app.database).set('enrichment.auto', '0')
  app.runner.start()
  await expect.poll(() => app.runner.state(id)?.state).toBe('failed')
  expect(app.runner.state(id)?.error).toBe('Sidecar failed to read equations')
  expect(app.library.listNotebookSources(app.notebook.id)[0]).toMatchObject({ state: 'ready', error: null, enrichment: { state: 'failed' } })
  fail = false
  app.library.enrichNow(id)
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  expect(app.runner.state(id)?.error).toBeNull()
})

test('progress is visible on Source rows and pushes the latest state at most once a second', async () => {
  const gate = deferred<void>()
  let report: NonNullable<Parameters<typeof enrichPdf>[2]>['onProgress']
  const sidecar: typeof enrichPdf = async (_pdf, _out, options) => {
    report = options?.onProgress
    await Promise.race([gate.promise, new Promise<void>((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal!.reason), { once: true }))])
    return { equations: [], tableRows: [], figures: [] }
  }
  const app = setup(sidecar)
  const id = await app.importPdf()
  const pushes: { time: number; state: unknown }[] = []
  const runner = createEnrichment({ ...app, storageRoot: app.root, enrichPdf: sidecar, idleDelayMs: 10,
    onStateChange: sourceId => pushes.push({ time: Date.now(), state: runner.state(sourceId) }),
  })
  cleanups.push(() => runner.stop())
  vi.useFakeTimers()
  runner.start()
  await vi.advanceTimersByTimeAsync(10)
  for (let done = 1; done <= 100; done++) report?.({ step: 'tables', done, total: 100 })
  expect(app.library.listNotebookSources(app.notebook.id).find(source => source.id === id)?.enrichment).toMatchObject({ state: 'running', step: 'tables', done: 100, total: 100 })
  expect(pushes).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(999)
  expect(pushes).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(pushes[1].state).toMatchObject({ step: 'tables', done: 100, total: 100 })
  gate.resolve()
  await vi.advanceTimersByTimeAsync(1000)
  expect(pushes.at(-1)?.state).toMatchObject({ state: 'done' })
  expect(pushes.slice(1).every((push, index) => push.time - pushes[index].time >= 1000)).toBe(true)
})

test('replacing Enrichment passages preserves earlier answer and Note citations', async () => {
  let text = 'Mass energy relation.'
  const app = setup(async () => ({ equations: [{ page: 3, latex: 'E = mc^2', text }], tableRows: [], figures: [] }))
  const id = await app.importPdf()
  app.runner.start()
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  const conversation = app.workspace.createChat(app.notebook.id)
  const chat = createChat(app.database, { workspace: app.workspace, scheduler: app.scheduler,
    retrieve: async request => (await app.retriever.retrieve(request)).filter(passage => passage.text.startsWith('Equation')),
    engine: { ...engine, chat: async (request: LlamaChatRequest) => ({
      responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null,
      json: request.response_format?.json_schema.name === 'cited_answer'
        ? { units: [{ kind: 'factual', text: 'Mass energy relation.', citations: [{ passageId: 'p1', quote: 'Mass energy relation.' }] }] }
        : { claims: [{ claim: 'Mass energy relation.', status: 'stated' }], reason: 'Checked' },
    }) },
  })
  const answer = await chat.ask(conversation.id, 'What is the relation?')
  expect(answer.units[0].citations[0].passage.text).toBe('Equation (page 3): E = mc^2\nMass energy relation.')
  const note = app.workspace.saveAnswerToNewNote(answer.id)
  const citationId = note.markdown.match(/\[\[cite:([^\]]+)\]\]/)![1]
  const noteCitation = app.workspace.noteCitation(citationId)
  text = 'Replacement surrounding text.'
  app.library.enrichNow(id)
  await expect.poll(() => app.runner.state(id)?.state).toBe('done')
  expect(chat.messages(conversation.id)[1]).toEqual(answer)
  expect(app.workspace.noteCitation(citationId)).toEqual(noteCitation)
  expect((await app.retriever.retrieve({ notebookId: app.notebook.id, sourceIds: [id], query: 'energy', limit: 10 })).some(passage => passage.text.includes('Mass energy relation.'))).toBe(false)
})

test('Enrich now moves a queued Source to the front even before the runner starts', async () => {
  const order: string[] = []
  const app = setup(async pdf => { order.push(pdf); return { equations: [], tableRows: [], figures: [] } })
  const first = await app.importPdf('first.pdf')
  const second = await app.importPdf('second.pdf')
  app.library.enrichNow(second)
  app.runner.start()
  await expect.poll(() => app.runner.state(first)?.state).toBe('done')
  expect(order.map(path => path.endsWith('second.pdf'))).toEqual([true, false])
})

test('Enrichment checks idle at most once a second during a long busy period and sleeps through the idle delay', async () => {
  const gate = deferred<void>()
  let runs = 0
  const app = setup(async () => { runs++; return { equations: [], tableRows: [], figures: [] } }, [
    { type: 'busy', stages: [{ name: 'work', step: 'Work', run: async () => { await gate.promise; return { json: {} } } }] },
  ])
  const id = await app.importPdf()
  const job = app.jobs.enqueue({ notebookId: app.notebook.id, type: 'busy', title: 'Deep Dive', input: {} })
  const chat = app.scheduler.run({ engine, execute: () => gate.promise })
  const jobsIdle = vi.spyOn(app.jobs, 'isIdle')
  const schedulerIdle = vi.spyOn(app.scheduler, 'isIdle')
  const runner = createEnrichment({ ...app, storageRoot: app.root, enrichPdf: async () => { runs++; return { equations: [], tableRows: [], figures: [] } } })
  cleanups.push(async () => { gate.resolve(); await runner.stop() })
  vi.useFakeTimers()
  runner.start()
  await vi.advanceTimersByTimeAsync(300_000)
  expect(jobsIdle.mock.calls.length).toBeLessThanOrEqual(301)
  await app.jobs.cancel(job.id)
  jobsIdle.mockClear()
  schedulerIdle.mockClear()
  await vi.advanceTimersByTimeAsync(300_000)
  expect(jobsIdle.mock.calls.length).toBeLessThanOrEqual(300)
  expect(schedulerIdle.mock.calls.length).toBeLessThanOrEqual(300)
  expect(runs).toBe(0)
  gate.resolve()
  await chat
  await app.jobs.idle()
  await vi.advanceTimersByTimeAsync(1000)
  jobsIdle.mockClear()
  schedulerIdle.mockClear()
  await vi.advanceTimersByTimeAsync(9999)
  expect(jobsIdle).not.toHaveBeenCalled()
  expect(schedulerIdle).not.toHaveBeenCalled()
  expect(runs).toBe(0)
  await vi.advanceTimersByTimeAsync(1)
  expect(runner.state(id)?.state).toBe('done')
  expect(runs).toBe(1)
})

test('figures progress reaches Source state events with the latest counts even when the sidecar finishes in the same throttle window', async () => {
  const child = new ChildProcess()
  const stdout = new PassThrough()
  child.stdout = stdout
  vi.spyOn(child, 'kill').mockReturnValue(true)
  const app = setup(async () => ({ equations: [], tableRows: [], figures: [] }))
  const id = await app.importPdf()
  const events: { time: number; source: NotebookSource }[] = []
  const parsed: EnrichmentProgress[] = []
  const runner = createEnrichment({ ...app, storageRoot: app.root, idleDelayMs: 0,
    enrichPdf: (pdf, outDir, options) => {
      writeFileSync(join(outDir, 'enrichment.json'), '{"equations":[],"tableRows":[],"figures":[]}')
      return enrichPdf(pdf, outDir, { ...options, spawnProcess: () => child,
        onProgress: progress => { parsed.push(progress); options?.onProgress?.(progress) },
      })
    },
    onStateChange: () => events.push({ time: Date.now(), source: app.library.listNotebookSources(app.notebook.id)[0] }),
  })
  cleanups.push(() => runner.stop())
  vi.useFakeTimers()
  runner.start()
  await vi.advanceTimersByTimeAsync(0)
  stdout.write('{"step":"equations"}\n')
  await vi.advanceTimersByTimeAsync(1000)
  stdout.write('{"step":"tables","done":47,"total":47}\n')
  await vi.advanceTimersByTimeAsync(1000)
  await vi.advanceTimersByTimeAsync(1)
  // The final figures lines and completion can arrive in the same stdout chunk.
  stdout.write('{"step":"fig')
  stdout.write('ures","done":1,"total":13}\n{"step":"figures","done":13,"total":13}\n{"step":"done"}\n')
  child.emit('close', 0)
  expect(parsed).toContainEqual({ step: 'figures', done: 13, total: 13 })
  await vi.advanceTimersByTimeAsync(999)
  expect(events.at(-1)?.source).toMatchObject({ id, state: 'ready', enrichment: { state: 'running', step: 'figures', done: 13, total: 13 } })
  await vi.advanceTimersByTimeAsync(1000)
  expect(events.at(-1)?.source.enrichment?.state).toBe('done')
  expect(events.slice(1).every((event, index) => event.time - events[index].time >= 1000)).toBe(true)
})
