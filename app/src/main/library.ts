import { createHash, randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { AppDatabase } from './database'
import type { DoclingResult, ParsedPassage } from './docling'
import type { LibraryListOptions, LibrarySource, Note, SourceStateChange, SourceEnrichment, SourceFigure } from '../shared/citadex'
import type { Retriever } from './retrieval'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaChatResponse, LlamaServer } from './llama-server'
import { createWorkspace } from './workspace'
import { createBibliography, pdfMetadataReader } from './bibliography'
import type { BibliographicDetails, BibliographicFieldsPartial, BibliographicType, PdfMetadataReader } from './bibliography'
import { createDuplicates, normalizedTitle } from './duplicates'
import { initSync, parse } from '@retorquere/bibtex-parser'
import { trashLibrarySource } from './source-trash'
import type { Enrichment } from './enrichment'

initSync({ module: readFileSync(new URL(import.meta.resolve('@retorquere/bibtex-parser/bibtex_parser_bg.wasm'))) })

export type SourceState = 'queued' | 'reading' | 'indexing' | 'ready' | 'failed'
export interface Source {
  enrichment?: SourceEnrichment | null
  id: string; sha256: string; originalFilename: string; storedPath: string; type: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'note'
  yourNote: boolean
  pageCount?: number
  notebookOnly: boolean; fileSize: number; modifiedTime: number; changedOnDisk: boolean; missingOnDisk: boolean
  userTitle: string | null
  aiTitle: string | null; parserTitle: string | null; propertyTitle: string | null; title: string; state: SourceState; error: string | null; created: string
}
export interface LibrarySearchSource extends Source { tags: string[] }
export interface SourceImportOutcome {
  outcome: 'added' | 'duplicate' | 'skipped' | 'failed'; source?: Source; reason?: string; message?: string
}
export interface LibraryParser {
  readBatch(items: { id: string; path: string; filename: string }[], onResult: (id: string, result: DoclingResult) => void): Promise<void>
}
export class NotebookOnlySourceError extends Error {
  readonly code = 'notebook-only'
  constructor() { super('Notebook-only Sources must be added to the Library first'); this.name = 'NotebookOnlySourceError' }
}
export interface Library {
  enrichNow(sourceId: string): void
  figures(sourceId: string): SourceFigure[]
  snapshotNote(note: Note): Promise<Source>
  import(notebookId: string, filePaths: string[], options?: { notebookOnly?: boolean }): Promise<SourceImportOutcome[]>
  intake(notebookId: string, filePaths: string[], options?: { notebookOnly?: boolean }): Promise<SourceImportOutcome[]>
  listNotebookSources(notebookId: string): (Source & { possibleDuplicate: boolean })[]
  listLibrary(options: LibraryListOptions): LibrarySource[]
  rename(sourceId: string, title: string): Source
  searchLibrary(notebookId: string, query: string): LibrarySearchSource[]
  recentLibrarySources(notebookId: string, limit: number): LibrarySearchSource[]
  addToNotebook(notebookId: string, sourceId: string): Source
  copyToNotebooks(sourceId: string, notebookIds: string[]): { sourceId: string; added: string[] }
  copyManyToNotebooks(sourceIds: string[], notebookIds: string[]): void
  moveToNotebook(sourceId: string, fromNotebookId: string, toNotebookId: string): { sourceId: string; orphaned: boolean }
  addToLibraryAndCopy(sourceId: string, notebookIds: string[]): { sourceId: string; added: string[] }
  addToLibraryAndMove(sourceId: string, fromNotebookId: string, toNotebookId: string): { sourceId: string; orphaned: boolean }
  deleteFromLibrary(sourceId: string): void
  sourceUsage(sourceId: string): { notebooks: { id: string; title: string }[] }
  usageOfMany(sourceIds: string[]): { sourceCount: number; notebooks: { id: string; title: string }[] }
  deleteManyFromLibrary(sourceIds: string[]): void
  removeFromNotebook(notebookId: string, sourceId: string): { orphaned: boolean }
  retry(sourceId: string): Promise<Source>
  reread(sourceId: string): Promise<Source>
  locate(sourceId: string, filePath: string, allowChanged?: boolean): Source
  addToLibrary(sourceId: string): Source
  viewerSource(sourceId: string): SourceViewerData
  details(sourceId: string): BibliographicDetails
  setDetails(sourceId: string, partial: BibliographicFieldsPartial): BibliographicDetails
  exportBibtex(sourceIds: string[]): string
  importBibtex(filePath: string): Promise<BibtexImportReport>
  fillFromPdfMetadata(sourceId: string): Promise<BibliographicDetails>
  sourceMediaPath(sourceId: string): string | null
  figureMediaPath?(figureId: string): string | null
  backfill(): Promise<void>
  recover(): Promise<void>
  backfillBibliographicDetails(): Promise<void>
}
export interface BibtexImportReport { matched: number; imported: number; skipped: { key: string; title: string; reason: string }[] }
export type SourceViewerData =
  | { kind: 'pdf'; title: string; fileName: string; url: string }
  | { kind: 'text'; title: string; fileName: string; blocks: { location: string; text: string }[] }
  | { kind: 'missing'; title: string; fileName: string; message: string }
export interface LibraryOptions {
  enrichment?: Enrichment
  storageRoot: string
  workspace: { recordActivity(notebookId: string): unknown; selectNewSourceInAllChats(notebookId: string, sourceId: string): void }
  parser: LibraryParser
  retriever?: Pick<Retriever, 'indexSource'>
  createId?: () => string
  now?: () => Date
  onStateChange?: (source: SourceStateChange) => void
  titler?: { scheduler: Pick<EngineScheduler, 'run'>; engine: Engine & Pick<LlamaServer, 'chat'> }
  pdfMetadataReader?: PdfMetadataReader
}

const supported = new Set(['.pdf', '.docx', '.pptx', '.xlsx'])

export function mapSource(row: Record<string, unknown>): Source {
  const originalFilename = row.original_filename as string
  const parserTitle = row.parser_title as string | null
  const propertyTitle = row.property_title as string | null
  const userTitle = row.user_title as string | null
  const aiTitle = row.ai_title as string | null
  const storedPath = row.stored_path as string
  const notebookOnly = row.notebook_only === 1
  const changedOnDisk = false
  return { enrichment: null, id: row.id as string, sha256: row.sha256 as string, originalFilename, storedPath, type: row.type as Source['type'], yourNote: row.note_id != null, ...(Number(row.page_count) > 0 ? { pageCount: Number(row.page_count) } : {}), notebookOnly, fileSize: Number(row.file_size ?? 0), modifiedTime: Number(row.modified_time ?? 0), changedOnDisk, missingOnDisk: false, userTitle, aiTitle, parserTitle, propertyTitle, title: userTitle?.trim() || aiTitle?.trim() || parserTitle?.trim() || propertyTitle?.trim() || basename(originalFilename, extname(originalFilename)), state: row.state as SourceState, error: row.error as string | null, created: row.created as string }
}

export function createLibrary(database: AppDatabase, options: LibraryOptions): Library {
  const createId = options.createId ?? randomUUID
  const now = options.now ?? (() => new Date())
  const diskStates = new Map<string, Pick<Source, 'changedOnDisk' | 'missingOnDisk'>>()
  const bibliography = createBibliography(database)
  const duplicates = createDuplicates(database)
  const metadataReader = options.pdfMetadataReader ?? pdfMetadataReader
  const select = `SELECT id, sha256, original_filename, stored_path, type, ai_title, parser_title, property_title, user_title, title, state, error, created, notebook_only, file_size, modified_time, note_id, (SELECT MAX(location_number) FROM passages WHERE passages.source_id = sources.id AND passages.location_type IN ('page', 'slide')) AS page_count FROM sources`
  function get(id: string): Source {
    const row = database.get(`${select} WHERE id = ?`, id)
    if (!row) throw new Error('Source not found')
    return { ...mapSource(row), ...diskStates.get(id), enrichment: enrichmentState(id) }
  }
  function sourceTagNames(sourceId: string): string[] {
    return database.all('SELECT tags.name FROM tags JOIN source_tags ON source_tags.tag_id = tags.id WHERE source_tags.source_id = ? ORDER BY lower(tags.name), tags.name', sourceId)
      .map(row => row.name as string)
  }
  function enrichmentState(sourceId: string): SourceEnrichment | null {
    const row = database.get('SELECT state, step, done, total FROM source_enrichment WHERE source_id = ?', sourceId)
    return row ? { state: row.state as SourceEnrichment['state'], step: row.step as string | null, done: row.done as number | null, total: row.total as number | null } : null
  }
  function checkDisk(source: Source): Source {
    if (!source.notebookOnly) return source
    let changedOnDisk = false
    let missingOnDisk = false
    try {
      const stats = statSync(source.storedPath)
      if (!stats.isFile()) missingOnDisk = true
      else if (stats.size !== source.fileSize || stats.mtimeMs !== source.modifiedTime) {
        changedOnDisk = createHash('sha256').update(readFileSync(source.storedPath)).digest('hex') !== source.sha256
        if (!changedOnDisk) {
          database.run('UPDATE sources SET file_size = ?, modified_time = ? WHERE id = ?', stats.size, stats.mtimeMs, source.id)
          source = { ...source, fileSize: stats.size, modifiedTime: stats.mtimeMs }
        }
      }
    } catch { missingOnDisk = true }
    diskStates.set(source.id, { changedOnDisk, missingOnDisk })
    return { ...source, changedOnDisk, missingOnDisk }
  }
  function changeState(id: string, state: SourceState, error: string | null = null): Source {
    database.run('UPDATE sources SET state = ?, error = ? WHERE id = ?', state, error, id)
    if (state === 'ready') {
      duplicates.check(id)
      if (get(id).type === 'pdf' && database.get("SELECT value FROM settings WHERE key = 'enrichment.auto'")?.value === '1') options.enrichment?.enqueue(id)
    }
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
    const title = prior.userTitle?.trim() || result.parserTitle?.trim() || result.propertyTitle?.trim() || basename(prior.originalFilename, extname(prior.originalFilename))
    const splitPassage = (passage: ParsedPassage): ParsedPassage[] => {
      const pieces: ParsedPassage[] = []
      let remaining = passage.text
      while (remaining.length > 3000) {
        const limit = 3000
        const lineBreak = remaining.lastIndexOf('\n', limit - 1)
        let boundary = lineBreak >= 0 ? lineBreak + 1 : 0
        if (boundary === 0) {
          const sentenceEnds = [...remaining.slice(0, limit).matchAll(/[.!?]["')\]]*\s+/g)]
          boundary = sentenceEnds.at(-1)?.index !== undefined
            ? sentenceEnds.at(-1)!.index! + sentenceEnds.at(-1)![0].length
            : 0
        }
        if (boundary === 0) {
          const space = remaining.lastIndexOf(' ', limit - 1)
          boundary = space >= 0 ? space + 1 : limit
        }
        pieces.push({ ...passage, text: remaining.slice(0, boundary) })
        remaining = remaining.slice(boundary)
      }
      if (remaining.length > 0 || pieces.length === 0) pieces.push({ ...passage, text: remaining })
      return pieces
    }
    database.transaction(() => {
      database.run('DELETE FROM passages WHERE source_id = ?', sourceId)
      database.run('UPDATE sources SET ai_title = NULL, parser_title = ?, property_title = ?, title = ? WHERE id = ?', result.parserTitle, result.propertyTitle, title, sourceId)
      for (const passage of result.passages) for (const piece of splitPassage(passage)) insertPassage(sourceId, piece)
    })
    return get(sourceId)
  }
  function titleText(source: Source): string {
    const locationTypes = source.type === 'docx' ? ['document'] : ['page', 'slide', 'sheet']
    const passages = database.all(`SELECT text FROM passages WHERE source_id = ? AND location_type IN (${locationTypes.map(() => '?').join(', ')}) AND (${source.type === 'docx' ? '1 = 1' : 'location_number IN (1, 2)'}) ORDER BY location_number, rowid`, source.id, ...locationTypes)
    return passages.map(row => row.text as string).join('\n').slice(0, 6000)
  }
  function normalizedTitleText(value: string): string {
    return value.replace(/-\r?\n\s*/g, '').replace(/\s+/g, ' ').trim()
  }
  function details(sourceId: string): BibliographicDetails {
    const source = get(sourceId)
    return bibliography.details(sourceId, source.type === 'pdf' ? '' : 'other')
  }
  function setDetails(sourceId: string, partial: BibliographicFieldsPartial): BibliographicDetails {
    const source = get(sourceId)
    const result = bibliography.setDetails(sourceId, partial, source.type === 'pdf' ? '' : 'other')
    duplicates.check(sourceId)
    return result
  }
  async function fillFromPdfMetadata(sourceId: string): Promise<BibliographicDetails> {
    const source = get(sourceId)
    if (source.type !== 'pdf') return details(sourceId)
    const parsed = await metadataReader(new Uint8Array(readFileSync(source.storedPath)))
    const text = normalizedTitleText([titleText(source), ...parsed.pageTexts].join('\n'))
    const evidenceText = text.replace(/10\.\d{4,9}\/[^ ]+/gi, '')
    const candidate = (value: string | undefined): string => (value ?? '').trim()
    const findPrinted = (value: string | undefined): string => {
      const normalized = normalizedTitleText(candidate(value))
      return normalized && evidenceText.toLocaleLowerCase().includes(normalized.toLocaleLowerCase()) ? normalized : ''
    }
    const authors = (parsed.metadata?.creator ?? parsed.info?.Author ?? '').split(/\s*;\s*|\s+and\s+/i).flatMap(author => {
      const commaParts = author.split(',').map(part => part.trim())
      const commaSeparatedAuthors = commaParts.length >= 3 || commaParts.every(part => part.split(/\s+/).length >= 2)
      const names = commaSeparatedAuthors ? commaParts : [author]
      return names.map(name => {
        const parts = name.includes(',') ? name.split(',').map(part => part.trim()) : name.trim().split(/\s+/)
        const family = parts[0] && name.includes(',') ? parts[0] : parts.pop() ?? ''
        const given = name.includes(',') ? parts.slice(1).join(' ') : parts.join(' ')
        return { given, family }
      })
    }).filter(author => author.family && evidenceText.toLocaleLowerCase().includes(author.family.toLocaleLowerCase()))
    const rawYear = candidate(parsed.metadata?.coverDate || parsed.metadata?.createDate).match(/\b\d{4}\b/)?.[0]
    const rawDoi = text.match(/10\.\d{4,9}\/[^ ]+/i)?.[0]?.replace(/["<>].*$/, '') ?? ''
    const doi = rawDoi.replace(/[.,;)]+$/, '')
    const start = findPrinted(parsed.metadata?.startingPage)
    const end = findPrinted(parsed.metadata?.endingPage)
    const pages = findPrinted(start && end ? `${start}-${end}` : start || end)
    const partial = {
      authors: authors.length ? authors : undefined,
      year: rawYear && evidenceText.includes(rawYear) ? rawYear : undefined,
      venue: findPrinted(parsed.metadata?.publicationName) || undefined,
      volume: findPrinted(parsed.metadata?.volume) || undefined,
      issue: findPrinted(parsed.metadata?.number) || undefined,
      pages: pages || undefined,
      doi: doi && text.toLocaleLowerCase().includes(doi.toLocaleLowerCase()) ? doi : undefined,
    }
    const result = bibliography.fill(sourceId, partial, 'pdf')
    duplicates.check(sourceId)
    return result
  }
  async function suggestTitles(sources: Source[]): Promise<void> {
    const titler = options.titler
    if (!titler || sources.length === 0) return
    try { await titler.scheduler.run({
      engine: titler.engine,
      execute: async engine => {
        for (const prior of sources) {
          try {
            const text = titleText(prior).slice(0, 6000)
            const response: LlamaChatResponse = await engine.chat({
              messages: [
                { role: 'system', content: 'Copy the document title exactly as printed in the supplied text. Do not include article-type or section labels printed near the title (Review, Perspective, Article, Original Research, Research Article, Editorial, Commentary, Brief Report, Open Access), or journal names. If no title is clearly printed there, return null.' },
                { role: 'user', content: text },
              ],
              temperature: 0,
              max_tokens: 128,
              response_format: { type: 'json_schema', json_schema: { name: 'source_title', strict: true, schema: { type: 'object', additionalProperties: false, required: ['title'], properties: { title: { type: ['string', 'null'] } } } } },
            })
            const proposal = response.json && typeof response.json === 'object' && 'title' in response.json && typeof response.json.title === 'string' ? response.json.title : null
            let acceptedProposal = typeof proposal === 'string' ? proposal.trim() : ''
            const normalizedProposal = normalizedTitleText(acceptedProposal)
            const normalizedInput = normalizedTitleText(text)
            if (normalizedProposal && normalizedInput.includes(normalizedProposal)) {
              const strippedProposal = acceptedProposal.replace(/^(?:Review|Perspective|Article|Original\s+Research|Research\s+Article|Editorial|Commentary|Brief\s+Report|Open\s+Access)\s+/i, '').trim()
              if (strippedProposal && normalizedInput.includes(normalizedTitleText(strippedProposal))) acceptedProposal = strippedProposal
              const source = get(prior.id)
              const title = source.userTitle?.trim() || acceptedProposal || source.parserTitle?.trim() || source.propertyTitle?.trim() || basename(source.originalFilename, extname(source.originalFilename))
              database.run('UPDATE sources SET ai_title = ?, title = ? WHERE id = ?', acceptedProposal, title, source.id)
              emitStateChange(get(source.id))
            }
          } catch { /* Title suggestions never affect reading or Source state. */ }
          if (prior.type === 'pdf') {
            try {
              const text = titleText(prior).slice(0, 6000)
              const response: LlamaChatResponse = await engine.chat({
                messages: [
                  { role: 'system', content: 'Copy each value exactly as printed in the supplied text: authors, publication year, journal or conference name, volume, issue and page range. Return null for anything not clearly printed.' },
                  { role: 'user', content: text },
                ],
                temperature: 0,
                max_tokens: 384,
                response_format: { type: 'json_schema', json_schema: { name: 'bibliographic_details', strict: true, schema: {
                  type: 'object', additionalProperties: false,
                  required: ['authors', 'year', 'venue', 'volume', 'issue', 'pages'],
                  properties: {
                    authors: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['family', 'given'], properties: { family: { type: 'string' }, given: { type: ['string', 'null'] } } } },
                    year: { type: ['string', 'null'] }, venue: { type: ['string', 'null'] }, volume: { type: ['string', 'null'] }, issue: { type: ['string', 'null'] }, pages: { type: ['string', 'null'] },
                  },
                } } },
              })
              const proposal = response.json && typeof response.json === 'object' ? response.json as Record<string, unknown> : {}
              const pageTexts = ([1, 2] as const).map(page => {
                const passages = database.all("SELECT text FROM passages WHERE source_id = ? AND location_type = 'page' AND location_number = ? ORDER BY rowid", prior.id, page)
                return normalizedTitleText(passages.map(row => row.text as string).join('\n'))
              })
              const pageFor = (value: string, evidencePages = pageTexts): 1 | 2 | undefined => {
                const normalized = normalizedTitleText(value).toLocaleLowerCase()
                if (!normalized) return undefined
                const index = evidencePages.findIndex(page => page.toLocaleLowerCase().includes(normalized))
                return index < 0 ? undefined : (index + 1) as 1 | 2
              }
              const partials: Partial<Record<1 | 2, BibliographicFieldsPartial>> = {}
              const add = (page: 1 | 2, field: keyof BibliographicFieldsPartial, value: BibliographicFieldsPartial[keyof BibliographicFieldsPartial]) => {
                const partial = partials[page] ??= {}
                ;(partial as Record<string, unknown>)[field] = value
              }
              if (Array.isArray(proposal.authors)) {
                const authors = proposal.authors.flatMap(candidate => {
                  if (!candidate || typeof candidate !== 'object') return []
                  const author = candidate as Record<string, unknown>
                  if (typeof author.family !== 'string' || !author.family.trim()) return []
                  const family = author.family.trim()
                  const given = typeof author.given === 'string' ? author.given.trim() : ''
                  const page = pageFor(family)
                  if (!page || (given && pageFor(given) !== page)) return []
                  return [{ page, value: { family, given } }]
                })
                if (authors.length) add(Math.min(...authors.map(author => author.page)) as 1 | 2, 'authors', authors.map(author => author.value))
              }
              const source = get(prior.id)
              const sourceTitle = normalizedTitleText(source.aiTitle?.trim() || source.title).toLocaleLowerCase()
              const venuePageTexts = pageTexts.map(page => sourceTitle ? page.toLocaleLowerCase().split(sourceTitle).join(' ') : page)
              for (const field of ['year', 'venue', 'volume', 'issue', 'pages'] as const) {
                const value = proposal[field]
                if (typeof value !== 'string' || !value.trim()) continue
                const candidate = value.trim()
                if (field === 'year' && !/^\d{4}$/.test(candidate)) continue
                if (field === 'pages' && !/^[A-Za-z]?\d+(\s*[-–]\s*[A-Za-z]?\d+)?$/.test(candidate)) continue
                if (field === 'venue' && sourceTitle.includes(normalizedTitleText(candidate).toLocaleLowerCase())) continue
                const page = pageFor(candidate, field === 'venue' ? venuePageTexts : pageTexts)
                if (page) add(page, field, candidate)
              }
              for (const page of [1, 2] as const) {
                const partial = partials[page]
                if (partial) bibliography.fill(prior.id, partial, 'ai', '', page)
              }
              duplicates.check(prior.id)
            } catch { /* AI Bibliographic details never affect a Source's state. */ }
          }
        }
      },
    }) } catch { /* Scheduler failures leave every Source on its existing title fallback. */ }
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
    let readError: string | null = null
    try {
      await options.parser.readBatch(sources.map(source => ({ id: source.id, path: source.storedPath, filename: source.originalFilename })), (id, result) => {
        if (!sources.some(source => source.id === id)) throw new Error('Parser returned an unknown Source')
        savePassages(id, result)
        results.add(id)
      })
    } catch (error) {
      readError = error instanceof Error ? error.message : String(error)
    }
    for (const source of sources) {
      if (!results.has(source.id)) { changeState(source.id, 'failed', readError ?? 'Docling did not return a result for this Source'); continue }
      if (source.notebookOnly) {
        const stats = statSync(source.storedPath)
        const sha256 = createHash('sha256').update(readFileSync(source.storedPath)).digest('hex')
        database.run('UPDATE sources SET sha256 = ?, file_size = ?, modified_time = ? WHERE id = ?', sha256, stats.size, stats.mtimeMs, source.id)
        diskStates.delete(source.id)
      }
      if (!options.retriever) { changeState(source.id, 'ready'); continue }
      try {
        changeState(source.id, 'indexing')
        await options.retriever.indexSource(source.id)
        changeState(source.id, 'ready')
      } catch (error) {
        changeState(source.id, 'failed', error instanceof Error ? error.message : String(error))
      }
    }
    const readySources = sources.filter(source => get(source.id).state === 'ready')
    for (const source of readySources) if (source.type === 'pdf') {
      try { await fillFromPdfMetadata(source.id) } catch { /* PDF metadata never blocks a Ready Source. */ }
    }
    await suggestTitles(readySources)
  }
  function link(notebookId: string, sourceId: string): void {
    if (database.get("SELECT id FROM trash_items WHERE id = ? AND kind = 'Source'", sourceId)) throw new Error('Source is in Trash; restore it before adding it to a Notebook')
    if (database.get('SELECT id FROM sources WHERE id = ? AND notebook_only = 1', sourceId)
      && (database.get('SELECT 1 FROM notebook_sources WHERE source_id = ? AND notebook_id <> ?', sourceId, notebookId)
        || database.get('SELECT id FROM trash_items WHERE id = ?', sourceId))) {
      throw new Error('Notebook-only Sources cannot be used in another Notebook')
    }
    const existed = database.get('SELECT 1 AS linked FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)
    database.run('INSERT OR IGNORE INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebookId, sourceId)
    if (!existed) {
      options.workspace.recordActivity(notebookId)
      options.workspace.selectNewSourceInAllChats(notebookId, sourceId)
    }
  }
  function copyToNotebooks(sourceId: string, notebookIds: string[]): { sourceId: string; added: string[] } {
    const source = get(sourceId)
    if (source.notebookOnly) throw new NotebookOnlySourceError()
    const added: string[] = []
    for (const notebookId of new Set(notebookIds)) {
      if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', notebookId)) continue
      const existed = database.get('SELECT 1 FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)
      link(notebookId, sourceId)
      if (!existed) added.push(notebookId)
    }
    return { sourceId, added }
  }
  function copyManyToNotebooks(sourceIds: string[], notebookIds: string[]): void {
    database.transaction(() => {
      for (const sourceId of new Set(sourceIds)) copyToNotebooks(sourceId, notebookIds)
    })
  }
  function deleteFromLibrary(sourceId: string): void {
    trashLibrarySource(database, get(sourceId), now().toISOString())
  }
  function removeFromNotebook(notebookId: string, sourceId: string, transactional = true): { orphaned: boolean } {
    const source = get(sourceId)
    const remove = () => {
      database.run('DELETE FROM chat_sources WHERE source_id = ? AND chat_id IN (SELECT id FROM chats WHERE notebook_id = ?)', sourceId, notebookId)
      database.run('DELETE FROM studio_source_exclusions WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)
      database.run('DELETE FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', notebookId, sourceId)
      if (source.notebookOnly) {
        database.run('INSERT OR REPLACE INTO trash_items (id, kind, title, deleted_at, parent_notebook_id) SELECT id, \'Source\', title, ?, ? FROM sources WHERE id = ?', now().toISOString(), notebookId, sourceId)
      }
      const linked = database.get(`SELECT 1 FROM notebook_sources ns JOIN notebooks n ON n.id = ns.notebook_id
        WHERE ns.source_id = ? AND n.deleted_at IS NULL`, sourceId)
      return { orphaned: !source.notebookOnly && !linked }
    }
    return transactional ? database.transaction(remove) : remove()
  }
  function addToLibrary(sourceId: string, transactional = true): Source {
    const source = get(sourceId)
    if (!source.notebookOnly) return source
    const duplicate = database.get(`${select} WHERE sha256 = ? AND notebook_only = 0`, source.sha256)
    if (duplicate) {
      const merge = () => {
        database.run('INSERT OR IGNORE INTO notebook_sources (notebook_id, source_id) SELECT notebook_id, ? FROM notebook_sources WHERE source_id = ?', duplicate.id as string, sourceId)
        database.run('INSERT OR IGNORE INTO chat_sources (chat_id, source_id) SELECT chat_id, ? FROM chat_sources WHERE source_id = ?', duplicate.id as string, sourceId)
        database.run('UPDATE answer_citations SET source_id = ? WHERE source_id = ?', duplicate.id as string, sourceId)
        database.run('DELETE FROM notebook_sources WHERE source_id = ?', sourceId)
        database.run('DELETE FROM chat_sources WHERE source_id = ?', sourceId)
        database.run('DELETE FROM passage_vectors WHERE source_id = ?', sourceId)
        database.run('DELETE FROM sources WHERE id = ?', sourceId)
        database.run('DELETE FROM trash_items WHERE id = ?', sourceId)
      }
      if (transactional) database.transaction(merge); else merge()
      diskStates.delete(sourceId)
      return get(duplicate.id as string)
    }
    const storedPath = join(options.storageRoot, 'Library', source.id, source.originalFilename)
    mkdirSync(join(options.storageRoot, 'Library', source.id), { recursive: true })
    copyFileSync(source.storedPath, storedPath)
    const promote = () => {
      database.run('UPDATE sources SET stored_path = ?, notebook_only = 0 WHERE id = ?', storedPath, sourceId)
      database.run('DELETE FROM trash_items WHERE id = ?', sourceId)
    }
    if (transactional) database.transaction(promote); else promote()
    diskStates.delete(sourceId)
    return get(sourceId)
  }
  function intake(notebookId: string, filePaths: string[], intakeOptions?: { notebookOnly?: boolean }): { outcomes: SourceImportOutcome[]; reading: Promise<void> } {
      const outcomes: SourceImportOutcome[] = []
      const pending: Source[] = []
      for (const filePath of filePaths) {
        const extension = extname(filePath).toLocaleLowerCase()
        if (!supported.has(extension)) { outcomes.push({ outcome: 'skipped', reason: 'Not a supported file type' }); continue }
        const filename = basename(filePath)
        try {
          const bytes = readFileSync(filePath)
          const sha256 = createHash('sha256').update(bytes).digest('hex')
          const duplicate = database.get(`${select} WHERE sha256 = ? AND notebook_only = 0`, sha256)
          if (duplicate) {
            const source = mapSource(duplicate)
            const trashed = database.get("SELECT id FROM trash_items WHERE id = ? AND kind = 'Source'", source.id)
            if (trashed) createWorkspace(database).restoreTrashItem(source.id)
            if (notebookId) link(notebookId, source.id)
            emitStateChange(source)
            outcomes.push({ outcome: 'duplicate', source, message: 'Already in your Library · added to this Notebook' })
            continue
          }
          const id = createId()
          const notebookOnly = Boolean((intakeOptions as { notebookOnly?: boolean } | undefined)?.notebookOnly)
          const stats = statSync(filePath)
          const storedPath = notebookOnly ? filePath : join(options.storageRoot, 'Library', id, filename)
          if (!notebookOnly) {
            mkdirSync(join(options.storageRoot, 'Library', id), { recursive: true })
            copyFileSync(filePath, storedPath)
          }
          const source: Source = { yourNote: false, id, sha256, originalFilename: filename, storedPath, type: extension.slice(1) as Source['type'], notebookOnly, fileSize: stats.size, modifiedTime: stats.mtimeMs, changedOnDisk: false, missingOnDisk: false, userTitle: null, aiTitle: null, parserTitle: null, propertyTitle: null, title: basename(filename, extension), state: 'queued', error: null, created: now().toISOString() }
          database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, parser_title, property_title, title, state, error, created, notebook_only, file_size, modified_time) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, NULL, ?, ?, ?, ?)', source.id, source.sha256, source.originalFilename, source.storedPath, source.type, source.title, source.state, source.created, notebookOnly ? 1 : 0, stats.size, stats.mtimeMs)
          bibliography.details(source.id, source.type === 'pdf' ? '' : 'other')
          if (notebookId) link(notebookId, source.id)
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
    enrichNow(sourceId) {
      get(sourceId)
      if (!options.enrichment) throw new Error('Enrichment is unavailable')
      options.enrichment.enrichNow(sourceId)
    },
    figures(sourceId) {
      get(sourceId)
      return database.all('SELECT * FROM source_figures WHERE source_id = ? ORDER BY sort_order', sourceId).map(row => ({
        id: String(row.id), sourceId, sortOrder: Number(row.sort_order), page: Number(row.page), bbox: JSON.parse(String(row.bbox)) as number[],
        caption: String(row.caption), description: row.description as string | null, imagePath: String(row.image_path), src: `citadex-media://figures/${String(row.id)}`,
      }))
    },
    async snapshotNote(note) {
      const existing = database.get('SELECT id FROM sources WHERE note_id = ?', note.id)
      const id = existing?.id as string | undefined ?? createId()
      const storedPath = existing ? get(id).storedPath : join(options.storageRoot, 'Library', id, 'note.md')
      const references = new Map<string, { number: number; text: string }>()
      const markdown = note.markdown.replace(/\[\[cite:([^\]]+)\]\]/g, (_marker, citationId: string) => {
        let reference = references.get(citationId)
        if (!reference) {
          const citation = database.get('SELECT source_title, location_number, quote FROM note_citations WHERE id = ? AND note_id = ?', citationId, note.id)
          if (!citation) throw new Error('Note citation not found')
          reference = { number: references.size + 1, text: `${citation.source_title as string}, p. ${citation.location_number as number}: “${citation.quote as string}”` }
          references.set(citationId, reference)
        }
        return `[${reference.number}]`
      })
      const text = references.size ? `${markdown.trimEnd()}\n\n## References\n\n${[...references.values()].map(reference => `[${reference.number}] ${reference.text}`).join('\n')}` : markdown
      mkdirSync(join(options.storageRoot, 'Library', id), { recursive: true })
      writeFileSync(storedPath, text, 'utf8')
      const stats = statSync(storedPath)
      const sha256 = createHash('sha256').update(text).digest('hex')
      database.transaction(() => {
        if (!existing) database.run(`INSERT INTO sources
          (id, sha256, original_filename, stored_path, type, title, parser_title, state, created, note_id)
          VALUES (?, ?, 'note.md', ?, 'note', ?, ?, 'indexing', ?, ?)`, id, sha256, storedPath, note.title, note.title, now().toISOString(), note.id)
        database.run('UPDATE sources SET sha256 = ?, title = ?, parser_title = ?, file_size = ?, modified_time = ? WHERE id = ?', sha256, note.title, note.title, stats.size, stats.mtimeMs, id)
        database.run('DELETE FROM passages WHERE source_id = ?', id)
        let pending = ''
        const flush = () => {
          if (pending) insertPassage(id, { locationType: 'document', locationNumber: 1, text: pending })
          pending = ''
        }
        for (const paragraph of text.split(/\r?\n\s*\r?\n/).map(value => value.trim()).filter(Boolean)) {
          const words = paragraph.split(/\s+/)
          if (words.length > 250) {
            flush()
            for (let offset = 0; offset < words.length; offset += 250) {
              pending = words.slice(offset, offset + 250).join(' ')
              if (offset + 250 < words.length) flush()
            }
          } else {
            if (pending && pending.split(/\s+/).length + words.length > 250) flush()
            pending = pending ? `${pending}\n\n${paragraph}` : paragraph
          }
        }
        flush()
      })
      try {
        changeState(id, 'indexing')
        await options.retriever?.indexSource(id)
        changeState(id, 'ready')
      } catch (error) {
        changeState(id, 'failed', error instanceof Error ? error.message : String(error))
        throw error
      }
      if (!existing) link(note.notebookId, id)
      return get(id)
    },
    async intake(notebookId, filePaths, intakeOptions) {
      return intake(notebookId, filePaths, intakeOptions).outcomes
    },
    async import(notebookId, filePaths, intakeOptions) {
      const { outcomes, reading } = intake(notebookId, filePaths, intakeOptions)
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
      return database.all(`${select} JOIN notebook_sources ON notebook_sources.source_id = sources.id WHERE notebook_sources.notebook_id = ? ORDER BY sources.created, sources.id`, notebookId).map(mapSource).map(checkDisk)
        .map(source => ({ ...source, enrichment: enrichmentState(source.id), possibleDuplicate: duplicates.forSource(source.id) !== null }))
    },
    listLibrary(listOptions) {
      const titleExpression = "COALESCE(NULLIF(trim(sources.user_title), ''), NULLIF(trim(sources.ai_title), ''), NULLIF(trim(sources.parser_title), ''), NULLIF(trim(sources.property_title), ''), sources.title)"
      const filters = ['sources.notebook_only = 0', "NOT EXISTS (SELECT 1 FROM trash_items WHERE id = sources.id AND kind = 'Source')"]
      const parameters: (string | number | null)[] = []
      const term = listOptions.query?.trim().replace(/[\\%_]/g, character => `\\${character}`) ?? ''
      if (term) {
        filters.push(`(lower(${titleExpression}) LIKE lower(?) ESCAPE '\\' OR lower(${titleExpression}) LIKE lower(?) ESCAPE '\\'
          OR EXISTS (SELECT 1 FROM source_tags st JOIN tags t ON t.id = st.tag_id WHERE st.source_id = sources.id
            AND (lower(t.name) LIKE lower(?) ESCAPE '\\' OR lower(t.name) LIKE lower(?) ESCAPE '\\'))
          OR EXISTS (SELECT 1 FROM source_details sd WHERE sd.source_id = sources.id AND lower(sd.data) LIKE lower(?) ESCAPE '\\'))`)
        parameters.push(`${term}%`, `% ${term}%`, `${term}%`, `% ${term}%`, `%${term}%`)
      }
      if (listOptions.tagId) {
        filters.push('EXISTS (SELECT 1 FROM source_tags st WHERE st.source_id = sources.id AND st.tag_id = ?)')
        parameters.push(listOptions.tagId)
      }
      if (listOptions.inNoNotebook) filters.push('NOT EXISTS (SELECT 1 FROM notebook_sources linked JOIN notebooks n ON n.id = linked.notebook_id WHERE linked.source_id = sources.id AND n.deleted_at IS NULL)')
      const order = listOptions.sort === 'title'
        ? 'lower(display_title) ASC, sources.id ASC'
        : 'sources.created DESC, sources.id DESC'
      return database.all(`SELECT sources.*, ${titleExpression} AS display_title,
        (SELECT COUNT(*) FROM notebook_sources linked JOIN notebooks n ON n.id = linked.notebook_id
          WHERE linked.source_id = sources.id AND n.deleted_at IS NULL) AS notebook_count
        FROM sources WHERE ${filters.join(' AND ')} ORDER BY ${order}`,
      ...parameters).map(row => {
        const sourceDetails = bibliography.details(row.id as string)
        const authorFamilies = sourceDetails.fields.authors.map(author => author.family)
        const authorsShort = authorFamilies.length === 1 ? authorFamilies[0] : authorFamilies.length === 2 ? `${authorFamilies[0]} and ${authorFamilies[1]}` : authorFamilies.length > 2 ? `${authorFamilies[0]}, ${authorFamilies[1]} et al.` : ''
        return {
        ...mapSource(row), enrichment: enrichmentState(String(row.id)), possibleDuplicate: duplicates.forSource(row.id as string) !== null, title: row.display_title as string, notebookCount: Number(row.notebook_count), authorsShort, year: sourceDetails.fields.year,
        tags: database.all('SELECT tags.name FROM tags JOIN source_tags ON source_tags.tag_id = tags.id WHERE source_tags.source_id = ? ORDER BY lower(tags.name), tags.name', row.id as string).map(tag => tag.name as string),
      }})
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
      const titleExpression = "COALESCE(NULLIF(trim(sources.user_title), ''), NULLIF(trim(sources.ai_title), ''), NULLIF(trim(sources.parser_title), ''), NULLIF(trim(sources.property_title), ''), sources.title)"
      return database.all(`${select} WHERE sources.notebook_only = 0
        AND NOT EXISTS (SELECT 1 FROM trash_items WHERE id = sources.id AND kind = 'Source') AND NOT EXISTS (
        SELECT 1 FROM notebook_sources linked WHERE linked.notebook_id = ? AND linked.source_id = sources.id
      ) AND (lower(${titleExpression}) LIKE lower(?) ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM source_details sd WHERE sd.source_id = sources.id AND lower(sd.data) LIKE lower(?) ESCAPE '\\')
        OR EXISTS (SELECT 1 FROM source_tags st JOIN tags t ON t.id = st.tag_id WHERE st.source_id = sources.id AND lower(t.name) LIKE lower(?) ESCAPE '\\'))
      ORDER BY sources.created DESC, sources.id DESC`, notebookId, `%${term}%`, `%${term}%`, `%${term}%`).map(row => ({ ...mapSource(row), tags: sourceTagNames(String(row.id)) }))
    },
    recentLibrarySources(notebookId, limit) {
      const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0
      return database.all(`${select} WHERE sources.notebook_only = 0
        AND NOT EXISTS (SELECT 1 FROM trash_items WHERE id = sources.id AND kind = 'Source')
        AND NOT EXISTS (SELECT 1 FROM notebook_sources linked WHERE linked.notebook_id = ? AND linked.source_id = sources.id)
        ORDER BY sources.created DESC, sources.id DESC LIMIT ?`, notebookId, safeLimit)
        .map(row => ({ ...mapSource(row), tags: sourceTagNames(String(row.id)) }))
    },
    addToNotebook(notebookId, sourceId) {
      link(notebookId, sourceId)
      return get(sourceId)
    },
    copyToNotebooks,
    copyManyToNotebooks,
    moveToNotebook(sourceId, fromNotebookId, toNotebookId) {
      const source = get(sourceId)
      if (source.notebookOnly) throw new NotebookOnlySourceError()
      if (fromNotebookId === toNotebookId) return { sourceId, orphaned: false }
      link(toNotebookId, sourceId)
      const result = removeFromNotebook(fromNotebookId, sourceId)
      return { sourceId, orphaned: result.orphaned }
    },
    addToLibraryAndCopy(sourceId, notebookIds) {
      return database.transaction(() => {
        const source = addToLibrary(sourceId, false)
        return copyToNotebooks(source.id, notebookIds)
      })
    },
    addToLibraryAndMove(sourceId, fromNotebookId, toNotebookId) {
      return database.transaction(() => {
        const source = addToLibrary(sourceId, false)
        if (fromNotebookId === toNotebookId) return { sourceId: source.id, orphaned: false }
        link(toNotebookId, source.id)
        const result = removeFromNotebook(fromNotebookId, source.id, false)
        return { sourceId: source.id, orphaned: result.orphaned }
      })
    },
    sourceUsage(sourceId) {
      get(sourceId)
      return { notebooks: database.all(`SELECT n.id, n.title FROM notebooks n JOIN notebook_sources ns ON ns.notebook_id = n.id
        WHERE ns.source_id = ? AND n.deleted_at IS NULL ORDER BY lower(n.title), n.id`, sourceId)
        .map(row => ({ id: row.id as string, title: row.title as string })) }
    },
    usageOfMany(sourceIds) {
      const uniqueSourceIds = [...new Set(sourceIds)]
      for (const sourceId of uniqueSourceIds) get(sourceId)
      if (!uniqueSourceIds.length) return { sourceCount: 0, notebooks: [] }
      const placeholders = uniqueSourceIds.map(() => '?').join(', ')
      return {
        sourceCount: uniqueSourceIds.length,
        notebooks: database.all(`SELECT DISTINCT n.id, n.title FROM notebooks n JOIN notebook_sources ns ON ns.notebook_id = n.id
          WHERE ns.source_id IN (${placeholders}) AND n.deleted_at IS NULL ORDER BY lower(n.title), n.id`, ...uniqueSourceIds)
          .map(row => ({ id: row.id as string, title: row.title as string })),
      }
    },
    deleteFromLibrary(sourceId) {
      database.transaction(() => deleteFromLibrary(sourceId))
    },
    deleteManyFromLibrary(sourceIds) {
      database.transaction(() => {
        for (const sourceId of new Set(sourceIds)) deleteFromLibrary(sourceId)
      })
    },
    removeFromNotebook(notebookId, sourceId) {
      return removeFromNotebook(notebookId, sourceId)
    },
    async retry(sourceId) {
      const source = get(sourceId)
      await read([source])
      return get(sourceId)
    },
    async reread(sourceId) {
      const source = get(sourceId)
      if (!source.notebookOnly) throw new Error('Re-read is only available for Notebook-only Sources')
      if (!existsSync(source.storedPath)) throw new Error(`Can't find ${source.originalFilename} at ${source.storedPath}`)
      await read([source])
      return get(sourceId)
    },
    locate(sourceId, filePath, allowChanged = false) {
      const source = get(sourceId)
      if (!source.notebookOnly) throw new Error('Locate file is only available for Notebook-only Sources')
      const bytes = readFileSync(filePath)
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      if (sha256 !== source.sha256 && !allowChanged) throw new Error('The selected file has changed. Re-read this Source to use it.')
      const stats = statSync(filePath)
      database.run('UPDATE sources SET sha256 = ?, stored_path = ?, original_filename = ?, file_size = ?, modified_time = ? WHERE id = ?', sha256, filePath, basename(filePath), stats.size, stats.mtimeMs, sourceId)
      diskStates.delete(sourceId)
      return get(sourceId)
    },
    addToLibrary(sourceId) { return addToLibrary(sourceId) },
    viewerSource,
    details,
    setDetails,
    exportBibtex: sourceIds => bibliography.exportBibtex(sourceIds),
    async importBibtex(filePath) {
      const { entries, errors } = parse(readFileSync(filePath, 'utf8'), { caseProtection: 'strict' })
      if (errors.length) throw new Error(`Could not parse BibTeX: ${errors[0].error}`)
      const report: BibtexImportReport = { matched: 0, imported: 0, skipped: [] }
      const librarySources = () => database.all(`SELECT id, title, ai_title, parser_title, property_title, user_title, type
        FROM sources WHERE notebook_only = 0 AND NOT EXISTS (SELECT 1 FROM trash_items WHERE id = sources.id AND kind = 'Source')`)
      const fieldText = (value: unknown): string => typeof value === 'string' ? value : ''
      const titleFor = (fields: Record<string, unknown>) => fieldText(fields.title)
      const partialFor = (entry: (typeof entries)[number], sourceId: string): BibliographicFieldsPartial => {
        const fields = entry.fields as Record<string, unknown>
        const authorValues = Array.isArray(fields.author) ? fields.author : []
        const authors = authorValues.map(value => {
          if (!value || typeof value !== 'object') return { given: '', family: '' }
          const author = value as { firstName?: string; lastName?: string; name?: string }
          return { given: author.firstName ?? '', family: author.lastName ?? author.name ?? '' }
        }).filter(author => author.given || author.family)
        const typeMap: Record<string, BibliographicType> = { article: 'article', inproceedings: 'conference paper', conference: 'conference paper', book: 'book', incollection: 'chapter', inbook: 'chapter', phdthesis: 'thesis', mastersthesis: 'thesis', thesis: 'thesis', techreport: 'report', report: 'report', misc: 'other', online: 'other' }
        const partial: BibliographicFieldsPartial = {
          type: typeMap[entry.type.toLowerCase()] ?? 'other', authors,
          year: fieldText(fields.year), venue: fieldText(fields.journal) || fieldText(fields.booktitle) || fieldText(fields.publisher) || fieldText(fields.institution),
          volume: fieldText(fields.volume), issue: fieldText(fields.number) || fieldText(fields.issue), pages: fieldText(fields.pages), doi: fieldText(fields.doi), url: fieldText(fields.url),
        }
        const existing = bibliography.details(sourceId)
        if (!existing.fields.citationKey && entry.key && !database.all('SELECT data FROM source_details WHERE source_id <> ?', sourceId)
          .some(row => ((JSON.parse(row.data as string) as BibliographicDetails).fields.citationKey ?? '').toLocaleLowerCase() === entry.key.toLocaleLowerCase())) partial.citationKey = entry.key
        return partial
      }
      for (const entry of entries) {
        const fields = entry.fields as Record<string, unknown>
        const title = titleFor(fields)
        const citationKey = entry.key.toLocaleLowerCase()
        const candidates = librarySources()
        const citationKeyMatch = candidates.find(row => bibliography.details(row.id as string).fields.citationKey.toLocaleLowerCase() === citationKey)
        const doi = fieldText(fields.doi).toLocaleLowerCase()
        const doiMatch = !citationKeyMatch && doi ? candidates.find(row => bibliography.details(row.id as string).fields.doi.toLocaleLowerCase() === doi) : undefined
        const year = fieldText(fields.year)
        const normalized = normalizedTitle(title)
        const titleMatch = citationKeyMatch || doiMatch ? undefined : candidates.find(row => {
          const sourceTitle = (row.user_title as string | null)?.trim() || (row.ai_title as string | null)?.trim()
            || (row.parser_title as string | null)?.trim() || (row.property_title as string | null)?.trim() || row.title as string
          const details = bibliography.details(row.id as string)
          return normalized && normalizedTitle(sourceTitle) === normalized && year && details.fields.year === year
        })
        const matched = citationKeyMatch ?? doiMatch ?? titleMatch
        if (matched) {
          const sourceId = matched.id as string
          const before = bibliography.details(sourceId)
          bibliography.fill(sourceId, partialFor(entry, sourceId), 'bibtex', matched.type === 'pdf' ? '' : 'other')
          if (JSON.stringify(before) !== JSON.stringify(bibliography.details(sourceId))) duplicates.check(sourceId)
          report.matched++
          continue
        }
        const fileField = fieldText(fields.file)
        const pdfPath = fileField.split(';').map(value => {
          const escapedDrive = value.match(/[A-Za-z](?:\\:|:)[\\/][^;]*?\.pdf/i)?.[0]
          if (escapedDrive) return escapedDrive.replace(/\\:/g, ':').replace(/\\\\/g, '\\')
          const pdf = value.match(/(?:^|:)([^:;]*\.pdf)(?::[^:;]*)?$/i)?.[1]
          return pdf?.trim()
        }).find(Boolean)
        if (!pdfPath) {
          report.skipped.push({ key: entry.key, title, reason: 'No file and no matching Source' })
          continue
        }
        if (!existsSync(pdfPath)) {
          report.skipped.push({ key: entry.key, title, reason: `File not found: ${pdfPath}` })
          continue
        }
        const { outcomes, reading } = intake('', [pdfPath])
        await reading
        const outcome = outcomes[0]
        if (!outcome?.source) {
          report.skipped.push({ key: entry.key, title, reason: outcome?.reason ?? `File not found: ${pdfPath}` })
          continue
        }
        const sourceId = outcome.source.id
        outcome.source = get(sourceId)
        const before = bibliography.details(sourceId)
        bibliography.fill(sourceId, partialFor(entry, sourceId), 'bibtex', outcome.source.type === 'pdf' ? '' : 'other')
        if (JSON.stringify(before) !== JSON.stringify(bibliography.details(sourceId))) duplicates.check(sourceId)
        report.imported++
      }
      return report
    },
    fillFromPdfMetadata,
    sourceMediaPath(sourceId) {
      const source = get(sourceId)
      return source.type === 'pdf' ? source.storedPath : null
    },
    figureMediaPath(figureId) {
      const row = database.get('SELECT image_path FROM source_figures WHERE id = ?', figureId)
      return row ? String(row.image_path) : null
    },
    async backfill() {
      if (!options.retriever) return
      // passage_vectors.passage_id is an unindexed vec0 auxiliary column: NOT IN reads it once; a correlated NOT EXISTS scans it per passage.
      const sources = database.all(`SELECT DISTINCT s.id FROM sources s JOIN passages p ON p.source_id = s.id
        WHERE s.state = 'ready' AND p.id NOT IN (SELECT passage_id FROM passage_vectors)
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
    async recover() {
      const interrupted = database.all("SELECT id, state FROM sources WHERE state IN ('reading', 'indexing') ORDER BY created, id")
      const reading = interrupted.filter(row => row.state === 'reading').map(row => get(row.id as string))
      const indexing = interrupted.filter(row => row.state === 'indexing').map(row => get(row.id as string))
      await read(reading)
      for (const source of indexing) {
        try {
          if (options.retriever) {
            changeState(source.id, 'indexing')
            await options.retriever.indexSource(source.id)
          }
          changeState(source.id, 'ready')
        } catch (error) {
          changeState(source.id, 'failed', error instanceof Error ? error.message : String(error))
        }
      }
    },
    async backfillBibliographicDetails() {
      if (database.get('SELECT value FROM settings WHERE key = ?', 'bibliography.backfilledAt')) return
      const sources = database.all("SELECT id FROM sources WHERE state = 'ready' AND type = 'pdf' ORDER BY created, id")
      for (const row of sources) {
        try {
          const sourceId = row.id as string
          if (Object.keys(details(sourceId).origins).length > 0) continue
          await fillFromPdfMetadata(sourceId)
        } catch { /* One unreadable PDF must not stop the remaining Sources. */ }
      }
      database.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING', 'bibliography.backfilledAt', new Date().toISOString())
    },
  }
}
