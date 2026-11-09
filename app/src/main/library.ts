import { createHash, randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { AppDatabase } from './database'
import type { DoclingResult, ParsedPassage } from './docling'
import type { SourceStateChange } from '../shared/citadex'
import type { Retriever } from './retrieval'

export type SourceState = 'queued' | 'reading' | 'indexing' | 'ready' | 'failed'
export interface Source {
  id: string; sha256: string; originalFilename: string; storedPath: string; type: 'pdf' | 'docx' | 'pptx' | 'xlsx'
  userTitle: string | null
  parserTitle: string | null; propertyTitle: string | null; title: string; state: SourceState; error: string | null; created: string
}
export interface SourceImportOutcome {
  outcome: 'added' | 'duplicate' | 'skipped' | 'failed'; source?: Source; reason?: string; message?: string
}
export interface LibraryParser {
  readBatch(items: { id: string; path: string; filename: string }[], onResult: (id: string, result: DoclingResult) => void): Promise<void>
}
export interface Library {
  import(notebookId: string, filePaths: string[]): Promise<SourceImportOutcome[]>
  intake(notebookId: string, filePaths: string[]): Promise<SourceImportOutcome[]>
  listNotebookSources(notebookId: string): Source[]
  rename(sourceId: string, title: string): Source
  searchLibrary(notebookId: string, query: string): Source[]
  addToNotebook(notebookId: string, sourceId: string): Source
  removeFromNotebook(notebookId: string, sourceId: string): void
  retry(sourceId: string): Promise<Source>
  viewerSource(sourceId: string): SourceViewerData
  sourceMediaPath(sourceId: string): string | null
  backfill(): Promise<void>
}
export type SourceViewerData =
  | { kind: 'pdf'; title: string; fileName: string; url: string }
  | { kind: 'text'; title: string; fileName: string; blocks: { location: string; text: string }[] }
  | { kind: 'missing'; title: string; fileName: string; message: string }
export interface LibraryOptions {
  storageRoot: string
  workspace: { recordActivity(notebookId: string): unknown; selectNewSourceInAllChats(notebookId: string, sourceId: string): void }
  parser: LibraryParser
  retriever?: Pick<Retriever, 'indexSource'>
  createId?: () => string
  now?: () => Date
  onStateChange?: (source: SourceStateChange) => void
}

const supported = new Set(['.pdf', '.docx', '.pptx', '.xlsx'])

function mapSource(row: Record<string, unknown>): Source {
  const originalFilename = row.original_filename as string
  const parserTitle = row.parser_title as string | null
  const propertyTitle = row.property_title as string | null
  const userTitle = row.user_title as string | null
  return { id: row.id as string, sha256: row.sha256 as string, originalFilename, storedPath: row.stored_path as string, type: row.type as Source['type'], userTitle, parserTitle, propertyTitle, title: userTitle?.trim() || parserTitle?.trim() || propertyTitle?.trim() || basename(originalFilename, extname(originalFilename)), state: row.state as SourceState, error: row.error as string | null, created: row.created as string }
}

export function createLibrary(database: AppDatabase, options: LibraryOptions): Library {
  const createId = options.createId ?? randomUUID
  const now = options.now ?? (() => new Date())
  const select = 'SELECT id, sha256, original_filename, stored_path, type, parser_title, property_title, user_title, title, state, error, created FROM sources'
  function get(id: string): Source {
    const row = database.get(`${select} WHERE id = ?`, id)
    if (!row) throw new Error('Source not found')
    return mapSource(row)
  }
  function changeState(id: string, state: SourceState, error: string | null = null): Source {
    database.run('UPDATE sources SET state = ?, error = ? WHERE id = ?', state, error, id)
    const source = get(id)
    emitStateChange(source)
    return source
  }
  function emitStateChange(source: Source): void {
    const notebookIds = database.all('SELECT notebook_id FROM notebook_sources WHERE source_id = ? ORDER BY notebook_id', source.id).map(row => row.notebook_id as string)
    options.onStateChange?.({ ...source, notebookIds })
  }
  function savePassages(sourceId: string, result: DoclingResult): Source {
    const prior = get(sourceId)
    const title = result.parserTitle?.trim() || result.propertyTitle?.trim() || basename(prior.originalFilename, extname(prior.originalFilename))
    database.transaction(() => {
      database.run('DELETE FROM passages WHERE source_id = ?', sourceId)
      database.run('UPDATE sources SET parser_title = ?, property_title = ?, title = ? WHERE id = ?', result.parserTitle, result.propertyTitle, title, sourceId)
      for (const passage of result.passages) insertPassage(sourceId, passage)
    })
    return get(sourceId)
  }
  function insertPassage(sourceId: string, passage: ParsedPassage): void {
    database.run('INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, ?, ?, ?)', createId(), sourceId, passage.locationType, passage.locationNumber, passage.text)
  }
  function viewerSource(sourceId: string): SourceViewerData {
    const source = get(sourceId)
    if (!existsSync(source.storedPath)) return { kind: 'missing', title: source.title, fileName: source.originalFilename, message: `Can't find ${source.originalFilename} at ${source.storedPath}` }
    if (source.type === 'pdf') return { kind: 'pdf', title: source.title, fileName: source.originalFilename, url: `citadex-media://sources/${source.id}` }
    const blocks = database.all('SELECT location_type, location_number, text FROM passages WHERE source_id = ? ORDER BY rowid', source.id).map(row => {
      const type = row.location_type as string
      const number = row.location_number as number
      const location = type === 'document' ? '' : `${type === 'page' ? 'Page' : type === 'slide' ? 'Slide' : 'Sheet'} ${number}`
      return { location, text: row.text as string }
    })
    return { kind: 'text', title: source.title, fileName: source.originalFilename, blocks }
  }
  async function read(sources: Source[]): Promise<void> {
    if (sources.length === 0) return
    const results = new Set<string>()
    for (const source of sources) changeState(source.id, 'reading')
    try {
      await options.parser.readBatch(sources.map(source => ({ id: source.id, path: source.storedPath, filename: source.originalFilename })), (id, result) => {
        if (!sources.some(source => source.id === id)) throw new Error('Parser returned an unknown Source')
        savePassages(id, result)
        results.add(id)
      })
      for (const source of sources) {
        if (!results.has(source.id)) { changeState(source.id, 'failed', 'Docling did not return a result for this Source'); continue }
        if (!options.retriever) { changeState(source.id, 'ready'); continue }
        try {
          changeState(source.id, 'indexing')
          await options.retriever.indexSource(source.id)
          changeState(source.id, 'ready')
        } catch (error) {
          changeState(source.id, 'failed', error instanceof Error ? error.message : String(error))
        }
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      for (const source of sources) if (!results.has(source.id)) changeState(source.id, 'failed', reason)
    }
  }
  function link(notebookId: string, sourceId: string): void {
    const existed = database.get('SELECT 1 AS linked FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)
    database.run('INSERT OR IGNORE INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebookId, sourceId)
    if (!existed) {
      options.workspace.recordActivity(notebookId)
      options.workspace.selectNewSourceInAllChats(notebookId, sourceId)
    }
  }
  function intake(notebookId: string, filePaths: string[]): { outcomes: SourceImportOutcome[]; reading: Promise<void> } {
      const outcomes: SourceImportOutcome[] = []
      const pending: Source[] = []
      for (const filePath of filePaths) {
        const extension = extname(filePath).toLocaleLowerCase()
        if (!supported.has(extension)) { outcomes.push({ outcome: 'skipped', reason: 'Not a supported file type' }); continue }
        const filename = basename(filePath)
        try {
          const bytes = readFileSync(filePath)
          const sha256 = createHash('sha256').update(bytes).digest('hex')
          const duplicate = database.get(`${select} WHERE sha256 = ?`, sha256)
          if (duplicate) {
            const source = mapSource(duplicate)
            link(notebookId, source.id)
            emitStateChange(source)
            outcomes.push({ outcome: 'duplicate', source, message: 'Already in your Library · added to this Notebook' })
            continue
          }
          const id = createId()
          const storedPath = join(options.storageRoot, 'Library', id, filename)
          mkdirSync(join(options.storageRoot, 'Library', id), { recursive: true })
          copyFileSync(filePath, storedPath)
          const source: Source = { id, sha256, originalFilename: filename, storedPath, type: extension.slice(1) as Source['type'], userTitle: null, parserTitle: null, propertyTitle: null, title: basename(filename, extension), state: 'queued', error: null, created: now().toISOString() }
          database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, parser_title, property_title, title, state, error, created) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, NULL, ?)', source.id, source.sha256, source.originalFilename, source.storedPath, source.type, source.title, source.state, source.created)
          link(notebookId, source.id)
          emitStateChange(source)
          pending.push(source)
          outcomes.push({ outcome: 'added', source })
        } catch (error) {
          outcomes.push({ outcome: 'failed', reason: error instanceof Error ? error.message : String(error) })
        }
      }
      return { outcomes, reading: read(pending) }
  }
  return {
    async intake(notebookId, filePaths) {
      return intake(notebookId, filePaths).outcomes
    },
    async import(notebookId, filePaths) {
      const { outcomes, reading } = intake(notebookId, filePaths)
      await reading
      for (const outcome of outcomes) if (outcome.source) {
        outcome.source = get(outcome.source.id)
        if (outcome.outcome === 'added' && outcome.source.state === 'failed') {
          outcome.outcome = 'failed'
          outcome.reason = outcome.source.error ?? 'Reading failed'
        }
      }
      return outcomes
    },
    listNotebookSources(notebookId) {
      return database.all(`${select} JOIN notebook_sources ON notebook_sources.source_id = sources.id WHERE notebook_sources.notebook_id = ? ORDER BY sources.created, sources.id`, notebookId).map(mapSource)
    },
    rename(sourceId, title) {
      const source = get(sourceId)
      const normalizedTitle = title.trim()
      database.run('UPDATE sources SET user_title = ? WHERE id = ?', normalizedTitle || null, sourceId)
      for (const row of database.all('SELECT ns.notebook_id FROM notebook_sources ns JOIN notebooks n ON n.id = ns.notebook_id WHERE ns.source_id = ? AND n.deleted_at IS NULL', sourceId)) options.workspace.recordActivity(row.notebook_id as string)
      return get(source.id)
    },
    searchLibrary(notebookId, query) {
      const term = query.trim().replace(/[\\%_]/g, character => `\\${character}`)
      if (!term) return []
      const titleExpression = "COALESCE(NULLIF(trim(sources.user_title), ''), NULLIF(trim(sources.parser_title), ''), NULLIF(trim(sources.property_title), ''), sources.title)"
      return database.all(`${select} WHERE NOT EXISTS (
        SELECT 1 FROM notebook_sources linked WHERE linked.notebook_id = ? AND linked.source_id = sources.id
      ) AND (lower(${titleExpression}) LIKE lower(?) ESCAPE '\\' OR lower(${titleExpression}) LIKE lower(?) ESCAPE '\\')
      /* CIT-72 Notebook-only Source filter hook: add sources.notebook_only = 0 when its migration lands. */
      ORDER BY sources.created, sources.id`, notebookId, `${term}%`, `% ${term}%`).map(mapSource)
    },
    addToNotebook(notebookId, sourceId) {
      link(notebookId, sourceId)
      return get(sourceId)
    },
    removeFromNotebook(notebookId, sourceId) {
      database.transaction(() => {
        database.run('DELETE FROM chat_sources WHERE source_id = ? AND chat_id IN (SELECT id FROM chats WHERE notebook_id = ?)', sourceId, notebookId)
        database.run('DELETE FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)
      })
    },
    async retry(sourceId) {
      const source = get(sourceId)
      await read([source])
      return get(sourceId)
    },
    viewerSource,
    sourceMediaPath(sourceId) {
      const source = get(sourceId)
      return source.type === 'pdf' ? source.storedPath : null
    },
    async backfill() {
      if (!options.retriever) return
      const sources = database.all(`SELECT DISTINCT s.id FROM sources s JOIN passages p ON p.source_id = s.id
        WHERE s.state = 'ready' AND NOT EXISTS (SELECT 1 FROM passage_vectors v WHERE v.passage_id = p.id)
        ORDER BY s.created, s.id`).map(row => get(row.id as string))
      for (const source of sources) {
        try {
          changeState(source.id, 'indexing')
          await options.retriever.indexSource(source.id)
          changeState(source.id, 'ready')
        } catch (error) {
          changeState(source.id, 'failed', error instanceof Error ? error.message : String(error))
        }
      }
    },
  }
}
