import type { AppDatabase } from './database'

// The caller owns the transaction, so Replace can transfer links and trash atomically.
export function trashLibrarySource(database: AppDatabase, source: { id: string; title: string; notebookOnly: boolean }, deletedAt: string): void {
  const sourceId = source.id
  if (source.notebookOnly) throw new Error('Delete from Library is only available for Library Sources')
  if (database.get('SELECT id FROM trash_items WHERE id = ?', sourceId)) throw new Error('Source is already in Trash')
  for (const row of database.all('SELECT notebook_id FROM notebook_sources WHERE source_id = ? ORDER BY notebook_id', sourceId)) {
    const notebookId = row.notebook_id as string
    const chatIds = database.all(`SELECT cs.chat_id FROM chat_sources cs JOIN chats c ON c.id = cs.chat_id
      WHERE cs.source_id = ? AND c.notebook_id = ? ORDER BY cs.chat_id`, sourceId, notebookId).map(chat => chat.chat_id as string)
    const excluded = database.get('SELECT 1 FROM studio_source_exclusions WHERE source_id = ? AND notebook_id = ?', sourceId, notebookId)
    database.run('INSERT INTO trashed_source_links (source_id, notebook_id, chat_ids, studio_excluded) VALUES (?, ?, ?, ?)', sourceId, notebookId, JSON.stringify(chatIds), excluded ? 1 : 0)
  }
  database.run('DELETE FROM notebook_sources WHERE source_id = ?', sourceId)
  database.run('DELETE FROM chat_sources WHERE source_id = ?', sourceId)
  database.run('DELETE FROM studio_source_exclusions WHERE source_id = ?', sourceId)
  database.run("INSERT INTO trash_items (id, kind, title, deleted_at, parent_notebook_id) VALUES (?, 'Source', ?, ?, NULL)", sourceId, source.title, deletedAt)
}
