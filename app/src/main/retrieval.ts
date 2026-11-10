import type { AppDatabase } from './database'

export interface Embedder {
  embed(texts: string[], kind: 'query' | 'document'): Promise<number[][]>
}

export interface RetrievalRequest {
  notebookId: string
  sourceIds: string[]
  query: string
  limit: number
}

export interface RetrievedPassage {
  kind?: 'text' | 'equation' | 'table-row' | 'figure-caption' | 'figure-description'
  figureId?: string
  sourceId: string
  location: { type: 'page' | 'slide' | 'sheet' | 'document'; number: number }
  text: string
}

export interface Retriever {
  indexSource(sourceId: string): Promise<void>
  retrieve(request: RetrievalRequest): Promise<RetrievedPassage[]>
}

interface PassageRow extends Record<string, unknown> {
  id: string
  source_id: string
  location_type: RetrievedPassage['location']['type']
  location_number: number
  text: string
  kind: RetrievedPassage['kind']
  figure_id: string | null
}

const stopWords = new Set(`a an and are as at be been being but by can could did do does for from had has have
  how if in into is it its may more most no nor not of on or our should so than that the their them there
  these they this those to too was were what when where which who whom why will with would you your`.split(/\s+/))

function buildFtsQuery(question: string): string {
  return (question.match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(token => [...token].length > 1 && !stopWords.has(token.toLowerCase()))
    .map(token => `"${token.replaceAll('"', '""')}"`)
    .join(' OR ')
}

export function createRetriever(database: AppDatabase, embedder: Embedder): Retriever {
  async function indexSource(sourceId: string): Promise<void> {
    const passages = database.all('SELECT id, text FROM passages WHERE source_id = ? ORDER BY rowid', sourceId)
    const oldIds = database.all('SELECT rowid FROM passage_vectors WHERE source_id = ?', sourceId)
    database.transaction(() => {
      for (const row of oldIds) database.run('DELETE FROM passage_vectors WHERE rowid = ?', row.rowid as number)
    })
    if (!passages.length) return
    const vectors = await embedder.embed(passages.map(row => row.text as string), 'document')
    if (vectors.length !== passages.length || vectors.some(vector => vector.length !== 768 || vector.some(value => !Number.isFinite(value)))) {
      throw new Error('Embedding returned invalid vectors for passages')
    }
    database.transaction(() => {
      passages.forEach((passage, index) => database.run(
        'INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)',
        JSON.stringify(vectors[index]), passage.id as string, sourceId,
      ))
    })
  }

  async function retrieve(request: RetrievalRequest): Promise<RetrievedPassage[]> {
    if (!Number.isInteger(request.limit) || request.limit <= 0 || request.sourceIds.length === 0 || !request.query.trim()) return []
    const selected = [...new Set(request.sourceIds)]
    const marks = selected.map(() => '?').join(', ')
    const scope = `p.source_id IN (${marks}) AND EXISTS (SELECT 1 FROM notebook_sources ns WHERE ns.notebook_id = ? AND ns.source_id = p.source_id)`
    const params = [...selected, request.notebookId]
    const lexicalQuery = buildFtsQuery(request.query)
    const lexical = lexicalQuery ? database.all(`SELECT p.id, p.source_id, p.location_type, p.location_number, p.text, p.kind, p.figure_id, bm25(passages_fts) AS score
      FROM passages_fts JOIN passages p ON p.rowid = passages_fts.rowid
      WHERE passages_fts MATCH ? AND ${scope} ORDER BY score`, lexicalQuery, ...params) as (PassageRow & { score: number })[] : []

    const queryVector = (await embedder.embed([request.query], 'query'))[0]
    if (!queryVector || queryVector.length !== 768 || queryVector.some(value => !Number.isFinite(value))) throw new Error('Embedding returned an invalid query vector')
    const count = (database.get('SELECT COUNT(*) AS count FROM passage_vectors')?.count as number | undefined) ?? 0
    const vectorRows = count ? database.all(`SELECT v.passage_id, v.distance FROM passage_vectors v
      WHERE v.embedding MATCH ? AND k = ? ORDER BY v.distance`, JSON.stringify(queryVector), count) : []
    const vectors = vectorRows.flatMap(row => {
      const passage = database.get(`SELECT p.id, p.source_id, p.location_type, p.location_number, p.text, p.kind, p.figure_id FROM passages p
        WHERE p.id = ? AND ${scope}`, row.passage_id as string, ...params) as PassageRow | undefined
      return passage ? [passage] : []
    })

    const scores = new Map<string, { passage: PassageRow; score: number }>()
    const contribute = (rows: PassageRow[]) => rows.forEach((passage, index) => {
      const entry = scores.get(passage.id) ?? { passage, score: 0 }
      entry.score += 1 / (60 + index + 1)
      scores.set(passage.id, entry)
    })
    contribute(lexical)
    contribute(vectors)
    return [...scores.values()].sort((a, b) => b.score - a.score || a.passage.id.localeCompare(b.passage.id))
      .slice(0, request.limit).map(({ passage }) => ({ sourceId: passage.source_id, location: { type: passage.location_type, number: passage.location_number }, text: passage.text,
        ...(passage.kind !== 'text' ? { kind: passage.kind } : {}), ...(passage.figure_id != null ? { figureId: passage.figure_id } : {}) }))
  }

  return { indexSource, retrieve }
}
