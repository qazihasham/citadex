import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { AppDatabase } from './database'
import type { enrichPdf } from './docling'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaServer } from './llama-server'
import type { Jobs } from './jobs'
import type { Retriever } from './retrieval'

interface EnrichmentDeps {
  database: AppDatabase
  storageRoot: string
  jobs: Pick<Jobs, 'isIdle' | 'onBusy'>
  scheduler: EngineScheduler
  engine: Engine & Pick<LlamaServer, 'chat'>
  retriever: Pick<Retriever, 'indexSource'>
  enrichPdf: typeof enrichPdf
  idleDelayMs?: number
  log?(line: string): void
  onStateChange?(sourceId: string): void
}

export function createEnrichment(deps: EnrichmentDeps) {
  const { database } = deps
  const queue: string[] = []
  let started = false
  let worker: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let idleSince: number | undefined
  const idleDelay = deps.idleDelayMs ?? 10_000
  let active: AbortController | undefined
  let activity: { sourceId: string; step: string; figureId?: string } | undefined
  function trace(event: string) {
    deps.log?.(JSON.stringify({ timestamp: new Date().toISOString(), component: 'enrichment', event, ...activity }))
  }
  let submitting = false
  let unsubscribe: (() => void)[] = []
  const lastPush = new Map<string, number>()
  const pendingPush = new Map<string, { timer: ReturnType<typeof setTimeout>; flushed: Promise<void>; resolve(): void }>()
  function push(sourceId: string) {
    const pending = pendingPush.get(sourceId)
    clearTimeout(pending?.timer)
    pendingPush.delete(sourceId)
    lastPush.set(sourceId, Date.now())
    deps.onStateChange?.(sourceId)
    pending?.resolve()
  }
  function changed(sourceId: string) {
    if (!deps.onStateChange) return
    const delay = 1000 - (Date.now() - (lastPush.get(sourceId) ?? -Infinity))
    if (delay <= 0) {
      push(sourceId)
    } else if (!pendingPush.has(sourceId)) {
      let resolve!: () => void
      const flushed = new Promise<void>(done => { resolve = done })
      pendingPush.set(sourceId, { timer: setTimeout(() => push(sourceId), delay), flushed, resolve })
    }
  }
  async function yieldToForeground() {
    idleSince = undefined
    if (active) trace('yield-requested')
    active?.abort()
    await worker
  }

  function state(sourceId: string) {
    const row = database.get('SELECT * FROM source_enrichment WHERE source_id = ?', sourceId)
    return row ? { state: row.state as 'queued' | 'running' | 'done' | 'failed', step: row.step as string | null,
      done: row.done as number | null, total: row.total as number | null, error: row.error as string | null } : null
  }
  function enqueue(sourceId: string, front = false) {
    const source = database.get('SELECT type, state FROM sources WHERE id = ?', sourceId)
    if (!source || source.type !== 'pdf' || source.state !== 'ready') throw new Error('Enrichment requires a Ready PDF Source')
    if (state(sourceId)?.state === 'running') return
    const index = queue.indexOf(sourceId)
    if (index >= 0) queue.splice(index, 1)
    if (front) queue.unshift(sourceId); else queue.push(sourceId)
    const previous = state(sourceId)
    const resume = previous?.step === 'figures' && previous.state !== 'done'
    database.run(`INSERT INTO source_enrichment (source_id, state, updated) VALUES (?, 'queued', ?)
      ON CONFLICT(source_id) DO UPDATE SET sidecar_saved = CASE WHEN state = 'done' THEN 0 ELSE sidecar_saved END,
      state = 'queued', step = ?, done = ?, total = ?, error = NULL, updated = excluded.updated`,
    sourceId, new Date().toISOString(), resume ? 'figures' : null, resume ? previous.done : null, resume ? previous.total : null)
    changed(sourceId)
    schedule()
  }
  async function drain() {
    while (started && queue.length) {
      if (!deps.jobs.isIdle() || !deps.scheduler.isIdle()) { idleSince = undefined; return 1000 }
      idleSince ??= Date.now()
      const remainingDelay = idleDelay - (Date.now() - idleSince)
      if (remainingDelay > 0) return remainingDelay
      const sourceId = queue.shift()!
      const source = database.get('SELECT stored_path FROM sources WHERE id = ?', sourceId)
      if (!source) continue
      const outDir = mkdtempSync(join(tmpdir(), 'citadex-enrichment-'))
      const controller = new AbortController()
      const copiedImages: string[] = []
      let saved = false
      active = controller
      database.run("UPDATE source_enrichment SET state = 'running', updated = ? WHERE source_id = ?", new Date().toISOString(), sourceId)
      changed(sourceId)
      const beginStep = (step: string, figureId?: string) => { activity = { sourceId, step, figureId }; trace('started') }
      try {
        if (database.get('SELECT sidecar_saved FROM source_enrichment WHERE source_id = ?', sourceId)?.sidecar_saved !== 1) {
          beginStep('pdf')
          const result = await deps.enrichPdf(String(source.stored_path), outDir, { signal: controller.signal, onProgress: progress => {
            // The sidecar's done marker must not overwrite its final progress before it is pushed.
            if (controller.signal.aborted || progress.step === 'done') return
            if (activity?.step !== `pdf:${progress.step}`) beginStep(`pdf:${progress.step}`)
            database.run('UPDATE source_enrichment SET step = ?, done = ?, total = ?, updated = ? WHERE source_id = ?', progress.step, progress.done ?? null, progress.total ?? null, new Date().toISOString(), sourceId)
            changed(sourceId)
          } })
          controller.signal.throwIfAborted()
          active = undefined
          const figureDir = join(deps.storageRoot, 'Library', sourceId, 'figures')
          mkdirSync(figureDir, { recursive: true })
          const figures = result.figures.map(figure => {
            const id = randomUUID()
            const path = join(figureDir, `${id}.png`)
            copyFileSync(join(outDir, figure.image), path)
            copiedImages.push(path)
            return { ...figure, id, path }
          })
          const oldImages = database.all('SELECT image_path FROM source_figures WHERE source_id = ?', sourceId)
          database.transaction(() => {
            database.run("DELETE FROM passages WHERE source_id = ? AND kind IN ('equation', 'table-row', 'code', 'figure-caption', 'figure-description')", sourceId)
            database.run('DELETE FROM source_figures WHERE source_id = ?', sourceId)
            for (const equation of result.equations) {
              const latex = equation.latex.replace(/\s*&[\s&]*\(\s*\d+\s*\)[\s&\d]*$/, '').trimEnd()
              database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind) VALUES (?, ?, 'page', ?, ?, 'equation')",
                randomUUID(), sourceId, equation.page, `Equation (page ${equation.page}): ${latex}\n${equation.text}`)
            }
            for (const row of result.tableRows) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind) VALUES (?, ?, 'page', ?, ?, 'table-row')",
              randomUUID(), sourceId, row.page, `Table ${row.table}, row ${row.row}: ${row.text}`)
            for (const listing of result.codeListings ?? []) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, code_language, line_numbers) VALUES (?, ?, 'page', ?, ?, 'code', ?, ?)",
              randomUUID(), sourceId, listing.page, listing.text, listing.language, JSON.stringify(listing.lineNumbers))
            figures.forEach((figure, index) => {
              database.run('INSERT INTO source_figures (id, source_id, sort_order, page, bbox, caption, image_path) VALUES (?, ?, ?, ?, ?, ?, ?)',
                figure.id, sourceId, index, figure.page, JSON.stringify(figure.bbox), figure.caption, figure.path)
              if (figure.caption.trim()) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES (?, ?, 'page', ?, ?, 'figure-caption', ?)",
                randomUUID(), sourceId, figure.page, `Figure (page ${figure.page}): ${figure.caption}`, figure.id)
            })
            if (figures.length) database.run("UPDATE source_enrichment SET step = 'figures', done = 0, total = ? WHERE source_id = ?", figures.length, sourceId)
            database.run('UPDATE source_enrichment SET sidecar_saved = 1 WHERE source_id = ?', sourceId)
          })
          saved = true
          for (const row of oldImages) {
            const path = resolve(String(row.image_path))
            if (dirname(path) === resolve(figureDir)) rmSync(path, { force: true })
          }
        }
        const figures = database.all('SELECT * FROM source_figures WHERE source_id = ? ORDER BY sort_order', sourceId)
        let done = figures.filter(figure => figure.description != null).length
        if (figures.length) {
          database.run("UPDATE source_enrichment SET step = 'figures', done = ?, total = ? WHERE source_id = ?", done, figures.length, sourceId)
          changed(sourceId)
        }
        for (const figure of figures.filter(figure => figure.description == null)) {
          if (!started || !deps.jobs.isIdle() || !deps.scheduler.isIdle()) controller.abort()
          controller.signal.throwIfAborted()
          active = controller
          beginStep('figure-description', String(figure.id))
          submitting = true
          const request = deps.scheduler.run({ engine: deps.engine, label: 'Figure description', execute: engine => engine.chat({
            messages: [{ role: 'user', content: [
              { type: 'text', text: `This is a figure from page ${figure.page} of a research paper. Its caption: "${figure.caption || '(no caption)'}". Describe in at most 3 short factual sentences what the figure shows (type of chart or diagram, labelled parts, axes, visible values). Do not interpret beyond what is visible.` },
              { type: 'image_url', image_url: { url: `data:image/png;base64,${readFileSync(String(figure.image_path)).toString('base64')}` } },
            ] }], temperature: 0.2, max_tokens: 220,
          }, { signal: controller.signal }) })
          submitting = false
          // Wait for the scheduler's lane cleanup before checking for other work.
          const response = await request.finally(() => {})
          controller.signal.throwIfAborted()
          const description = response.responseText.trim()
          if (!description || response.finishReason === 'length') throw new Error('Figure description is empty or truncated')
          database.transaction(() => {
            database.run('UPDATE source_figures SET description = ? WHERE id = ?', description, String(figure.id))
            database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES (?, ?, 'page', ?, ?, 'figure-description', ?)",
              randomUUID(), sourceId, Number(figure.page), `Figure (page ${figure.page}), described: ${description}`, String(figure.id))
            database.run('UPDATE source_enrichment SET done = ?, updated = ? WHERE source_id = ?', ++done, new Date().toISOString(), sourceId)
          })
          changed(sourceId)
        }
        active = undefined
        beginStep('indexing')
        await deps.retriever.indexSource(sourceId)
        await pendingPush.get(sourceId)?.flushed
        database.run("UPDATE source_enrichment SET state = 'done', step = 'done', updated = ? WHERE source_id = ?", new Date().toISOString(), sourceId)
      } catch (error) {
        if (controller.signal.aborted) {
          queue.unshift(sourceId)
          database.run("UPDATE source_enrichment SET state = 'queued', error = NULL, updated = ? WHERE source_id = ?", new Date().toISOString(), sourceId)
          trace('requeued')
          return 0
        } else database.run("UPDATE source_enrichment SET state = 'failed', error = ?, updated = ? WHERE source_id = ?", error instanceof Error ? error.message : String(error), new Date().toISOString(), sourceId)
      } finally {
        trace('finished')
        activity = undefined
        if (!saved) for (const path of copiedImages) rmSync(path, { force: true })
        changed(sourceId)
        active = undefined
        rmSync(outDir, { recursive: true, force: true })
      }
    }
  }
  function schedule() {
    if (!started || worker || timer) return
    worker = Promise.resolve().then(async () => {
      const delay = await drain()
      if (started && queue.length) timer = setTimeout(() => { timer = undefined; schedule() }, delay ?? 0)
    }).finally(() => { worker = undefined })
  }
  return {
    yieldToForeground,
    enqueue: (sourceId: string) => enqueue(sourceId),
    enrichNow: (sourceId: string) => enqueue(sourceId, true),
    state,
    start() {
      if (started) return
      started = true
      database.run("UPDATE source_enrichment SET state = 'queued', updated = ? WHERE state = 'running'", new Date().toISOString())
      for (const row of database.all("SELECT source_id FROM source_enrichment WHERE state = 'queued' ORDER BY updated, rowid")) {
        const sourceId = String(row.source_id)
        if (!queue.includes(sourceId)) queue.push(sourceId)
      }
      idleSince = undefined
      unsubscribe = [deps.jobs.onBusy(yieldToForeground), deps.scheduler.onBusy(() => { if (!submitting) yieldToForeground() })]
      schedule()
    },
    async stop() {
      started = false
      clearTimeout(timer)
      timer = undefined
      active?.abort()
      unsubscribe.forEach(off => off())
      unsubscribe = []
      for (const pending of pendingPush.values()) { clearTimeout(pending.timer); pending.resolve() }
      await worker
      for (const pending of pendingPush.values()) clearTimeout(pending.timer)
      pendingPush.clear()
    },
  }
}

export type Enrichment = ReturnType<typeof createEnrichment>
