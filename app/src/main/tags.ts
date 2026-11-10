import { randomUUID } from 'node:crypto'
import type { AppDatabase } from './database'
import type { TagKind, TagWithUsage, Tags } from '../shared/citadex'

export function createTags(database: AppDatabase, createId: () => string = randomUUID, now: () => Date = () => new Date()): Tags {
  function list(kind: TagKind): TagWithUsage[] {
    const count = kind === 'source'
      ? '(SELECT COUNT(*) FROM source_tags WHERE tag_id = tags.id)'
      : '(SELECT COUNT(*) FROM notebook_tags WHERE tag_id = tags.id)'
    return database.all(`SELECT id, name, ${count} AS usage_count FROM tags WHERE kind = ? ORDER BY lower(name), name`, kind)
      .map(row => ({ id: row.id as string, name: row.name as string, usageCount: Number(row.usage_count) }))
  }

  function usage(id: string): number {
    const tag = database.get('SELECT kind FROM tags WHERE id = ?', id)
    if (!tag) return 0
    const table = tag.kind === 'source' ? 'source_tags' : 'notebook_tags'
    return Number(database.get(`SELECT COUNT(*) AS count FROM ${table} WHERE tag_id = ?`, id)?.count ?? 0)
  }

  function requireTag(kind: TagKind, tagId: string): void {
    if (!database.get('SELECT id FROM tags WHERE id = ? AND kind = ?', tagId, kind)) throw new Error(`Tag must be a ${kind} tag`)
  }

  function assign(kind: TagKind, itemId: string, tagIds: string[], itemColumn: 'source_id' | 'notebook_id', table: 'source_tags' | 'notebook_tags'): void {
    for (const tagId of tagIds) {
      requireTag(kind, tagId)
    }
    database.transaction(() => {
      database.run(`DELETE FROM ${table} WHERE ${itemColumn} = ?`, itemId)
      for (const tagId of new Set(tagIds)) database.run(`INSERT INTO ${table} (${itemColumn}, tag_id) VALUES (?, ?)`, itemId, tagId)
    })
  }

  return {
    list,
    create(kind, name) {
      const normalized = name.trim()
      if (!normalized) throw new Error('Tag name cannot be empty')
      const existing = database.get('SELECT id, name FROM tags WHERE kind = ? AND lower(name) = lower(?)', kind, normalized)
      if (existing) return { id: existing.id as string, name: existing.name as string }
      const tag = { id: createId(), name: normalized }
      database.run('INSERT INTO tags (id, kind, name, created) VALUES (?, ?, ?, ?)', tag.id, kind, tag.name, now().toISOString())
      return tag
    },
    rename(id, name) {
      const normalized = name.trim()
      if (!normalized) throw new Error('Tag name cannot be empty')
      const tag = database.get('SELECT kind FROM tags WHERE id = ?', id)
      if (!tag) throw new Error('Tag not found')
      if (database.get('SELECT id FROM tags WHERE kind = ? AND lower(name) = lower(?) AND id <> ?', tag.kind as string, normalized, id)) {
        throw new Error('A tag with that name already exists')
      }
      database.run('UPDATE tags SET name = ? WHERE id = ?', normalized, id)
      return { id, name: normalized }
    },
    delete(id) { database.run('DELETE FROM tags WHERE id = ?', id) },
    usage,
    sourceTags(sourceId) {
      return database.all('SELECT tags.id, tags.name FROM tags JOIN source_tags ON source_tags.tag_id = tags.id WHERE source_tags.source_id = ? ORDER BY lower(tags.name), tags.name', sourceId)
        .map(row => ({ id: row.id as string, name: row.name as string }))
    },
    notebookTags(notebookId) {
      return database.all('SELECT tags.id, tags.name FROM tags JOIN notebook_tags ON notebook_tags.tag_id = tags.id WHERE notebook_tags.notebook_id = ? ORDER BY lower(tags.name), tags.name', notebookId)
        .map(row => ({ id: row.id as string, name: row.name as string }))
    },
    setSourceTags(sourceId, tagIds) { assign('source', sourceId, tagIds, 'source_id', 'source_tags') },
    addTagToSources(tagId, sourceIds) {
      requireTag('source', tagId)
      database.transaction(() => {
        for (const sourceId of new Set(sourceIds)) {
          if (!database.get('SELECT id FROM sources WHERE id = ?', sourceId)) throw new Error('Source not found')
          database.run('INSERT OR IGNORE INTO source_tags (source_id, tag_id) VALUES (?, ?)', sourceId, tagId)
        }
      })
    },
    removeTagFromSources(tagId, sourceIds) {
      requireTag('source', tagId)
      database.transaction(() => {
        for (const sourceId of new Set(sourceIds)) {
          if (!database.get('SELECT id FROM sources WHERE id = ?', sourceId)) throw new Error('Source not found')
          database.run('DELETE FROM source_tags WHERE source_id = ? AND tag_id = ?', sourceId, tagId)
        }
      })
    },
    setNotebookTags(notebookId, tagIds) { assign('notebook', notebookId, tagIds, 'notebook_id', 'notebook_tags') },
  }
}
