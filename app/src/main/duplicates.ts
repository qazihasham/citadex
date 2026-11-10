import type { AppDatabase } from './database'
import { createBibliography } from './bibliography'
import type { DuplicatePair, DuplicateSource } from '../shared/citadex'
import { trashLibrarySource } from './source-trash'

export function normalizedTitle(title: string): string {
  return title.replace(/-\s*\r?\n\s*/g, '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/\p{P}/gu, '').replace(/\s+/g, ' ').trim()
}

export function createDuplicates(database: AppDatabase) {
  const bibliography = createBibliography(database)
  const sources = () => database.all(`SELECT id, created, type,
    COALESCE(NULLIF(trim(user_title), ''), NULLIF(trim(ai_title), ''), NULLIF(trim(parser_title), ''), NULLIF(trim(property_title), ''), title) AS title
    FROM sources WHERE notebook_only = 0
    AND NOT EXISTS (SELECT 1 FROM trash_items WHERE id = sources.id AND kind = 'Source')`)
  function comparison(id: string): DuplicateSource {
    const source = sources().find(row => row.id === id)
    if (!source) throw new Error('Library Source not found')
    return {
      id, title: source.title as string, added: source.created as string,
      details: bibliography.details(id, source.type === 'pdf' ? '' : 'other'),
      notebooks: database.all(`SELECT n.title FROM notebooks n JOIN notebook_sources ns ON ns.notebook_id = n.id
        WHERE ns.source_id = ? AND n.deleted_at IS NULL ORDER BY lower(n.title), n.id`, id).map(row => row.title as string),
    }
  }
  return {
    check(sourceId: string): void {
      const candidates = sources()
      const source = candidates.find(row => row.id === sourceId)
      if (!source) return
      const fields = bibliography.details(sourceId).fields
      const doi = fields.doi.toLowerCase()
      const title = normalizedTitle(source.title as string)
      const family = fields.authors[0]?.family
      for (const other of candidates) {
        if (other.id === sourceId || other.created === source.created) continue
        const otherFields = bibliography.details(other.id as string).fields
        const doiMatch = doi && otherFields.doi.toLowerCase() === doi
        const titleMatch = title && title === normalizedTitle(other.title as string) && family
          && family === otherFields.authors[0]?.family && fields.year && fields.year === otherFields.year
        if (!doiMatch && !titleMatch) continue
        const [newer, older] = (source.created as string) > (other.created as string) ? [source, other] : [other, source]
        database.run('INSERT OR IGNORE INTO duplicate_pairs (newer_id, older_id) VALUES (?, ?)', newer.id as string, older.id as string)
      }
    },
    forSource(sourceId: string): DuplicatePair | null {
      const active = new Set(sources().map(row => row.id))
      const pair = database.all('SELECT older_id FROM duplicate_pairs WHERE newer_id = ? AND decision IS NULL ORDER BY older_id', sourceId)
        .find(row => active.has(sourceId) && active.has(row.older_id))
      return pair ? { newer: comparison(sourceId), older: comparison(pair.older_id as string) } : null
    },
    keepBoth(newerId: string, olderId: string): void {
      if (!database.get('SELECT 1 FROM duplicate_pairs WHERE newer_id = ? AND older_id = ?', newerId, olderId)) throw new Error('Possible duplicate pair not found')
      database.run("UPDATE duplicate_pairs SET decision = 'keep-both' WHERE newer_id = ? AND older_id = ?", newerId, olderId)
    },
    replace(newerId: string, olderId: string): void {
      database.transaction(() => {
        if (!database.get('SELECT 1 FROM duplicate_pairs WHERE newer_id = ? AND older_id = ? AND decision IS NULL', newerId, olderId)) throw new Error('Open Possible duplicate pair not found')
        comparison(newerId)
        const older = comparison(olderId)
        database.run(`INSERT OR IGNORE INTO notebook_sources (notebook_id, source_id)
          SELECT notebook_id, ? FROM notebook_sources WHERE source_id = ?`, newerId, olderId)
        database.run(`INSERT OR IGNORE INTO chat_sources (chat_id, source_id)
          SELECT chat_id, ? FROM chat_sources WHERE source_id = ?`, newerId, olderId)
        database.run(`INSERT OR IGNORE INTO studio_source_exclusions (notebook_id, source_id)
          SELECT notebook_id, ? FROM studio_source_exclusions WHERE source_id = ?`, newerId, olderId)
        trashLibrarySource(database, { id: olderId, title: older.title, notebookOnly: false }, new Date().toISOString())
        database.run('DELETE FROM duplicate_pairs WHERE newer_id = ? AND older_id = ?', newerId, olderId)
      })
    },
  }
}
