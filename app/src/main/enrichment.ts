import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { AppDatabase } from './database'
import type { enrichPdf } from './docling'
import type { EngineScheduler } from './engine-scheduler'
import type { Jobs } from './jobs'
import type { Retriever } from './retrieval'

interface EnrichmentDeps {
  database: AppDatabase
  storageRoot: string
  jobs: Pick<Jobs, 'isIdle' | 'onBusy'>
  scheduler: EngineScheduler
  retriever: Pick<Retriever, 'indexSource'>
  enrichPdf: typeof enrichPdf
  idleDelayMs?: number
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
  function yieldToForeground() { idleSince = undefined; active?.abort() }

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
    database.run(`INSERT INTO source_enrichment (source_id, state, updated) VALUES (?, 'queued', ?)
      ON CONFLICT(source_id) DO UPDATE SET state = 'queued', step = NULL, done = NULL, total = NULL, error = NULL, updated = excluded.updated`, sourceId, new Date().toISOString())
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
      try {
        const result = await deps.enrichPdf(String(source.stored_path), outDir, { signal: controller.signal, onProgress: progress => {
          // The sidecar's done marker must not overwrite its final progress before it is pushed.
          if (controller.signal.aborted || progress.step === 'done') return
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
          database.run("DELETE FROM passages WHERE source_id = ? AND kind IN ('equation', 'table-row')", sourceId)
          database.run('DELETE FROM source_figures WHERE source_id = ?', sourceId)
          for (const equation of result.equations) {
            const latex = equation.latex.replace(/\s*&[\s&]*\(\s*\d+\s*\)[\s&\d]*$/, '').trimEnd()
            database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind) VALUES (?, ?, 'page', ?, ?, 'equation')",
              randomUUID(), sourceId, equation.page, `Equation (page ${equation.page}): ${latex}\n${equation.text}`)
          }
          for (const row of result.tableRows) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind) VALUES (?, ?, 'page', ?, ?, 'table-row')",
            randomUUID(), sourceId, row.page, `Table ${row.table}, row ${row.row}: ${row.text}`)
          figures.forEach((figure, index) => database.run('INSERT INTO source_figures (id, source_id, sort_order, page, bbox, caption, image_path) VALUES (?, ?, ?, ?, ?, ?, ?)',
            figure.id, sourceId, index, figure.page, JSON.stringify(figure.bbox), figure.caption, figure.path))
        })
        saved = true
        for (const row of oldImages) {
          const path = resolve(String(row.image_path))
          if (dirname(path) === resolve(figureDir)) rmSync(path, { force: true })
        }
        await deps.retriever.indexSource(sourceId)
        await pendingPush.get(sourceId)?.flushed
        database.run("UPDATE source_enrichment SET state = 'done', step = 'done', updated = ? WHERE source_id = ?", new Date().toISOString(), sourceId)
      } catch (error) {
        if (controller.signal.aborted) {
          queue.unshift(sourceId)
          database.run("UPDATE source_enrichment SET state = 'queued', step = NULL, done = NULL, total = NULL, error = NULL, updated = ? WHERE source_id = ?", new Date().toISOString(), sourceId)
        } else database.run("UPDATE source_enrichment SET state = 'failed', error = ?, updated = ? WHERE source_id = ?", error instanceof Error ? error.message : String(error), new Date().toISOString(), sourceId)
      } finally {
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
    enqueue: (sourceId: string) => enqueue(sourceId),
    enrichNow: (sourceId: string) => enqueue(sourceId, true),
    state,
    start() {
      if (started) return
      started = true
      database.run("UPDATE source_enrichment SET state = 'queued', step = NULL, done = NULL, total = NULL, updated = ? WHERE state = 'running'", new Date().toISOString())
      for (const row of database.all("SELECT source_id FROM source_enrichment WHERE state = 'queued' ORDER BY updated, rowid")) {
        const sourceId = String(row.source_id)
        if (!queue.includes(sourceId)) queue.push(sourceId)
      }
      idleSince = undefined
      unsubscribe = [deps.jobs.onBusy(yieldToForeground), deps.scheduler.onBusy(yieldToForeground)]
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
