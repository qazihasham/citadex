import type { AppDatabase } from './database'
import type { Notebook, Workspace } from '../shared/citadex'

function mapNotebook(row: Record<string, unknown>): Notebook {
  return {
    id: row.id as string,
    title: row.title as string,
    projectId: row.project_id as string | null,
    created: row.created as string,
    lastOpened: row.last_opened as string | null,
    lastActivity: row.last_activity as string,
  }
}

export function createWorkspace(
  database: AppDatabase,
  createId: () => string = () => globalThis.crypto.randomUUID(),
  now: () => Date = () => new Date(),
): Workspace {
  function get(id: string): Notebook {
    const row = database.get('SELECT id, title, project_id, created, last_opened, last_activity FROM notebooks WHERE id = ?', id)
    if (!row) throw new Error('Notebook not found')
    return mapNotebook(row)
  }

  return {
    create(title: string): Notebook {
      const normalizedTitle = title.trim()
      if (!normalizedTitle) throw new Error('Enter a Notebook title')
      const timestamp = now().toISOString()
      const id = createId()
      database.run('INSERT INTO notebooks (id, title, project_id, created, last_opened, last_activity) VALUES (?, ?, NULL, ?, NULL, ?)', id, normalizedTitle, timestamp, timestamp)
      return get(id)
    },
    list(): Notebook[] {
      return database.all('SELECT id, title, project_id, created, last_opened, last_activity FROM notebooks ORDER BY created DESC, id')
        .map(mapNotebook)
    },
    rename(id: string, title: string): Notebook {
      const normalizedTitle = title.trim()
      if (!normalizedTitle) throw new Error('Enter a Notebook title')
      const result = database.get('SELECT id FROM notebooks WHERE id = ?', id)
      if (!result) throw new Error('Notebook not found')
      database.run('UPDATE notebooks SET title = ?, last_activity = ? WHERE id = ?', normalizedTitle, now().toISOString(), id)
      return get(id)
    },
    open(id: string): Notebook {
      const result = database.get('SELECT id FROM notebooks WHERE id = ?', id)
      if (!result) throw new Error('Notebook not found')
      database.run('UPDATE notebooks SET last_opened = ? WHERE id = ?', now().toISOString(), id)
      return get(id)
    },
  }
}
