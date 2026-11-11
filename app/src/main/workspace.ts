import type { AppDatabase } from './database'
import { rmSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { createSettings } from './settings'
import { artifactDirectory } from './artifacts'
import { mapSource, type Library } from './library'
import type { Chat, Note, NoteCitation, Notebook, Project, ProjectColor, ProjectDeleteChoice, TrashItem, Workspace } from '../shared/citadex'

const projectColors: ProjectColor[] = ['project-ruby', 'project-copper', 'project-bronze', 'project-moss', 'project-pine', 'project-ocean', 'project-violet', 'project-plum', 'project-wine', 'project-cocoa']

function mapNotebook(row: Record<string, unknown>): Notebook {
  return {
    id: row.id as string,
    title: row.title as string,
    projectId: row.project_id as string | null,
    created: row.created as string,
    lastOpened: row.last_opened as string | null,
    lastActivity: row.last_activity as string,
    sourceCount: row.source_count as number,
    tags: JSON.parse(row.tags as string) as string[],
  }
}

function mapChat(row: Record<string, unknown>): Chat {
  return { id: row.id as string, notebookId: row.notebook_id as string, title: row.title as string, created: row.created as string, lastActivity: row.last_activity as string }
}

function noteTitle(row: Record<string, unknown>): string {
  if (typeof row.title === 'string' && row.title.length > 0) return row.title
  const heading = (row.markdown as string).match(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/m)?.[1]?.trim()
  return heading || 'Untitled note'
}

function mapNote(row: Record<string, unknown>): Note {
  return {
    id: row.id as string,
    notebookId: row.notebook_id as string,
    title: noteTitle(row),
    customTitle: typeof row.title === 'string' && row.title.length > 0,
    markdown: row.markdown as string,
    created: row.created as string,
    updated: row.updated as string,
  }
}

export function createWorkspace(
  database: AppDatabase,
  createId: () => string = () => globalThis.crypto.randomUUID(),
  now: () => Date = () => new Date(),
  library?: () => Pick<Library, 'snapshotNote'>,
): Workspace {
  function noteSource(noteId: string) {
    const row = database.get('SELECT * FROM sources WHERE note_id = ?', noteId)
    return row ? mapSource(row) : null
  }
  async function updateNoteSource(noteId: string) {
    const row = database.get('SELECT * FROM notes WHERE id = ? AND deleted_at IS NULL', noteId)
    if (!row) throw new Error('Note not found')
    if (!library) throw new Error('Library is not configured')
    return library().snapshotNote(mapNote(row))
  }
  function deleteSource(id: string): void {
    const source = database.get('SELECT notebook_only, stored_path FROM sources WHERE id = ?', id)
    if (!source) return
    if (source.notebook_only === 0) {
      const storageRoot = resolve(createSettings(database).get('storage.root') ?? 'D:/Citadex')
      const storedPath = resolve(source.stored_path as string)
      const pathWithinRoot = relative(storageRoot, storedPath)
      if (!pathWithinRoot || pathWithinRoot === '..' || pathWithinRoot.startsWith('..\\') || pathWithinRoot.startsWith('../') || isAbsolute(pathWithinRoot)) {
        throw new Error('Library copy is outside the storage root')
      }
      rmSync(storedPath, { force: true })
    }
    database.run('DELETE FROM passage_vectors WHERE source_id = ?', id)
    database.run('DELETE FROM sources WHERE id = ?', id)
  }
  function deleteArtifact(id: string): void {
    const directory = artifactDirectory(createSettings(database).get('storage.root') ?? 'D:/Citadex', id)
    rmSync(directory, { recursive: true, force: true })
    database.run('DELETE FROM artifacts WHERE id = ?', id)
  }
  function cleanOrphanNotebookOnlySources(): void {
    const ids = database.all(`SELECT id FROM sources WHERE notebook_only = 1 AND NOT EXISTS
      (SELECT 1 FROM notebook_sources WHERE source_id = sources.id)`).map(row => row.id as string)
    for (const id of ids) deleteSource(id)
  }
  function getProject(id: string): Project {
    const row = database.get('SELECT id, name, color, created FROM projects WHERE id = ?', id)
    if (!row) throw new Error('Project not found')
    return { id: row.id as string, name: row.name as string, color: row.color as ProjectColor, created: row.created as string }
  }
  function get(id: string): Notebook {
    const row = database.get('SELECT id, title, project_id, created, last_opened, last_activity, (SELECT COUNT(*) FROM notebook_sources WHERE notebook_id = notebooks.id) AS source_count, (SELECT json_group_array(tags.name ORDER BY lower(tags.name), tags.name) FROM tags JOIN notebook_tags ON notebook_tags.tag_id = tags.id WHERE notebook_tags.notebook_id = notebooks.id) AS tags FROM notebooks WHERE id = ?', id)
    if (!row) throw new Error('Notebook not found')
    return mapNotebook(row)
  }
  function recordActivity(id: string): Notebook {
    if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', id)) throw new Error('Notebook not found')
    database.run('UPDATE notebooks SET last_activity = ? WHERE id = ?', now().toISOString(), id)
    return get(id)
  }
  function answerMarkdown(messageId: string): { notebookId: string; title: string; markdown: string; citations: { id: string; sourceId: string; sourceTitle: string; locationType: string; locationNumber: number; passageText: string; quote: string; yourNote?: boolean; figureId?: string }[] } {
    const answer = database.get(`SELECT m.chat_id, c.notebook_id, m.rowid AS message_order
      FROM chat_messages m JOIN chats c ON c.id = m.chat_id WHERE m.id = ? AND m.role = 'assistant'`, messageId)
    if (!answer) throw new Error('Answer not found')
    const question = database.get(`SELECT text FROM chat_messages WHERE chat_id = ? AND role = 'user' AND rowid < ? ORDER BY rowid DESC LIMIT 1`, answer.chat_id as string, answer.message_order as number)
    if (!question) throw new Error('Question not found')
    const citations: ReturnType<typeof answerMarkdown>['citations'] = []
    const paragraphs = database.all('SELECT id, kind, text FROM answer_units WHERE message_id = ? ORDER BY sort_order', messageId).map(unit => {
      let paragraph = unit.text as string
      if (unit.kind === 'factual') {
        const unitCitations = database.all('SELECT source_id, source_title, location_type, location_number, passage_text, quote, your_note, figure_id FROM answer_citations WHERE unit_id = ? ORDER BY sort_order', unit.id as string)
        for (const citation of unitCitations) {
          const id = createId()
          citations.push({ id, sourceId: citation.source_id as string, sourceTitle: citation.source_title as string, locationType: citation.location_type as string, locationNumber: citation.location_number as number, passageText: citation.passage_text as string, quote: citation.quote as string, yourNote: citation.your_note === 1,
            ...(citation.figure_id != null ? { figureId: citation.figure_id as string } : {}) })
          paragraph += ` [[cite:${id}]]`
        }
      }
      return paragraph
    })
    return { notebookId: answer.notebook_id as string, title: question.text as string, markdown: `## ${question.text as string}\n\n${paragraphs.join('\n\n')}`, citations }
  }
  function insertNoteCitations(noteId: string, citations: ReturnType<typeof answerMarkdown>['citations']): void {
    for (const citation of citations) database.run(`INSERT INTO note_citations
      (id, note_id, source_id, source_title, location_type, location_number, passage_text, quote, your_note, figure_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, citation.id, noteId, citation.sourceId, citation.sourceTitle, citation.locationType, citation.locationNumber, citation.passageText, citation.quote, citation.yourNote ? 1 : 0, citation.figureId ?? null)
  }

  return {
    noteSource,
    async turnNoteIntoSource(noteId) {
      return noteSource(noteId) ?? updateNoteSource(noteId)
    },
    updateNoteSource,
    create(title: string): Notebook {
      const normalizedTitle = title.trim()
      if (!normalizedTitle) throw new Error('Enter a Notebook title')
      const timestamp = now().toISOString()
      const id = createId()
      database.run('INSERT INTO notebooks (id, title, project_id, created, last_opened, last_activity) VALUES (?, ?, NULL, ?, NULL, ?)', id, normalizedTitle, timestamp, timestamp)
      return get(id)
    },
    list(): Notebook[] {
      return database.all('SELECT id, title, project_id, created, last_opened, last_activity, (SELECT COUNT(*) FROM notebook_sources WHERE notebook_id = notebooks.id) AS source_count, (SELECT json_group_array(tags.name ORDER BY lower(tags.name), tags.name) FROM tags JOIN notebook_tags ON notebook_tags.tag_id = tags.id WHERE notebook_tags.notebook_id = notebooks.id) AS tags FROM notebooks WHERE deleted_at IS NULL ORDER BY created DESC, id')
        .map(mapNotebook)
    },
    recentNotebooks(): Notebook[] {
      return database.all('SELECT id, title, project_id, created, last_opened, last_activity, (SELECT COUNT(*) FROM notebook_sources WHERE notebook_id = notebooks.id) AS source_count, (SELECT json_group_array(tags.name ORDER BY lower(tags.name), tags.name) FROM tags JOIN notebook_tags ON notebook_tags.tag_id = tags.id WHERE notebook_tags.notebook_id = notebooks.id) AS tags FROM notebooks WHERE deleted_at IS NULL ORDER BY last_activity DESC, id LIMIT 6')
        .map(mapNotebook)
    },
    recordActivity,
    rename(id: string, title: string): Notebook {
      const normalizedTitle = title.trim()
      if (!normalizedTitle) throw new Error('Enter a Notebook title')
      const result = database.get('SELECT id FROM notebooks WHERE id = ?', id)
      if (!result) throw new Error('Notebook not found')
      database.run('UPDATE notebooks SET title = ? WHERE id = ?', normalizedTitle, id)
      return recordActivity(id)
    },
    open(id: string): Notebook {
      const result = database.get('SELECT id FROM notebooks WHERE id = ?', id)
      if (!result) throw new Error('Notebook not found')
      database.run('UPDATE notebooks SET last_opened = ? WHERE id = ?', now().toISOString(), id)
      return get(id)
    },
    listProjects(): Project[] {
      return database.all('SELECT id, name, color, created FROM projects ORDER BY created, id').map(row => ({ id: row.id as string, name: row.name as string, color: row.color as ProjectColor, created: row.created as string }))
    },
    createProject(name: string, color?: ProjectColor): Project {
      const normalizedName = name.trim()
      if (!normalizedName) throw new Error('Enter a Project name')
      const used = database.all('SELECT color FROM projects').map(row => row.color)
      const counts = projectColors.map(hue => used.filter(value => value === hue).length)
      const selected = color ?? projectColors.find(hue => !used.includes(hue)) ?? projectColors[counts.indexOf(Math.min(...counts))]
      if (!projectColors.includes(selected)) throw new Error('Choose a Project colour')
      const id = createId()
      database.run('INSERT INTO projects (id, name, color, created) VALUES (?, ?, ?, ?)', id, normalizedName, selected, now().toISOString())
      return getProject(id)
    },
    renameProject(id: string, name: string): Project {
      const normalizedName = name.trim()
      if (!normalizedName) throw new Error('Enter a Project name')
      if (!database.get('SELECT id FROM projects WHERE id = ?', id)) throw new Error('Project not found')
      database.run('UPDATE projects SET name = ? WHERE id = ?', normalizedName, id)
      return getProject(id)
    },
    changeProjectColor(id: string, color: ProjectColor): Project {
      if (!projectColors.includes(color)) throw new Error('Choose a Project colour')
      if (!database.get('SELECT id FROM projects WHERE id = ?', id)) throw new Error('Project not found')
      database.run('UPDATE projects SET color = ? WHERE id = ?', color, id)
      return getProject(id)
    },
    moveToProject(notebookId: string, projectId: string | null): Notebook {
      if (projectId !== null && !database.get('SELECT id FROM projects WHERE id = ?', projectId)) throw new Error('Project not found')
      if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', notebookId)) throw new Error('Notebook not found')
      database.run('UPDATE notebooks SET project_id = ? WHERE id = ?', projectId, notebookId)
      return recordActivity(notebookId)
    },
    deleteProject(id: string, choice: ProjectDeleteChoice): void {
      if (choice !== 'delete-notebooks' && choice !== 'ungroup') throw new Error('Choose what to do with the Notebooks')
      if (!database.get('SELECT id FROM projects WHERE id = ?', id)) throw new Error('Project not found')
      if (choice === 'delete-notebooks') database.run('UPDATE notebooks SET deleted_at = ? WHERE project_id = ? AND deleted_at IS NULL', now().toISOString(), id)
      else database.run('UPDATE notebooks SET project_id = NULL WHERE project_id = ?', id)
      database.run('DELETE FROM projects WHERE id = ?', id)
    },
    deleteNotebook(id: string): void {
      if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', id)) throw new Error('Notebook not found')
      database.run('UPDATE notebooks SET deleted_at = ? WHERE id = ?', now().toISOString(), id)
    },
    trash(): TrashItem[] {
      const rows = database.all(`SELECT id, 'Notebook' AS kind, title, deleted_at, NULL AS parent_notebook_id FROM notebooks WHERE deleted_at IS NOT NULL
        UNION ALL SELECT id, 'Chat' AS kind, title, deleted_at, notebook_id AS parent_notebook_id FROM chats WHERE deleted_at IS NOT NULL
        UNION ALL SELECT id, 'Note' AS kind, CASE WHEN title IS NOT NULL AND title != '' THEN title ELSE markdown END AS title, deleted_at, notebook_id AS parent_notebook_id FROM notes WHERE deleted_at IS NOT NULL
        UNION ALL SELECT id, 'Podcast' AS kind, title, deleted_at, notebook_id AS parent_notebook_id FROM artifacts WHERE deleted_at IS NOT NULL
        UNION ALL SELECT id, kind, title, deleted_at, parent_notebook_id FROM trash_items
        ORDER BY deleted_at DESC, id`)
      return rows.map(row => {
        const deletedAt = row.deleted_at as string
        const title = row.kind === 'Note' ? noteTitle(database.get('SELECT title, markdown FROM notes WHERE id = ?', row.id as string)!) : row.title as string
        return { id: row.id as string, kind: row.kind as string, title, deletedAt, expiresAt: new Date(new Date(deletedAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(), parentNotebookId: row.parent_notebook_id as string | null }
      })
    },
    restoreTrashItem(id: string): Notebook | null {
      if (database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NOT NULL', id)) {
        database.run('UPDATE notebooks SET deleted_at = NULL WHERE id = ?', id)
        return get(id)
      }
      const chat = database.get('SELECT notebook_id FROM chats WHERE id = ? AND deleted_at IS NOT NULL', id)
      if (chat) {
        const parentNotebookId = chat.notebook_id as string
        database.run('UPDATE chats SET deleted_at = NULL WHERE id = ?', id)
        if (database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NOT NULL', parentNotebookId)) database.run('UPDATE notebooks SET deleted_at = NULL WHERE id = ?', parentNotebookId)
        return get(parentNotebookId)
      }
      const note = database.get('SELECT notebook_id FROM notes WHERE id = ? AND deleted_at IS NOT NULL', id)
      if (note) {
        const parentNotebookId = note.notebook_id as string
        database.run('UPDATE notes SET deleted_at = NULL WHERE id = ?', id)
        if (database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NOT NULL', parentNotebookId)) database.run('UPDATE notebooks SET deleted_at = NULL WHERE id = ?', parentNotebookId)
        return get(parentNotebookId)
      }
      const artifact = database.get('SELECT notebook_id FROM artifacts WHERE id = ? AND deleted_at IS NOT NULL', id)
      if (artifact) {
        const parentNotebookId = artifact.notebook_id as string
        database.run('UPDATE artifacts SET deleted_at = NULL WHERE id = ?', id)
        database.run('UPDATE notebooks SET deleted_at = NULL WHERE id = ?', parentNotebookId)
        return get(parentNotebookId)
      }
      const child = database.get('SELECT parent_notebook_id FROM trash_items WHERE id = ?', id)
      if (!child) throw new Error('Trash item not found')
      const parentNotebookId = child.parent_notebook_id as string | null
      if (database.get('SELECT id FROM sources WHERE id = ? AND notebook_only = 0', id)) {
        return database.transaction(() => {
          const links = database.all(`SELECT l.* FROM trashed_source_links l JOIN notebooks n ON n.id = l.notebook_id
            WHERE l.source_id = ? AND n.deleted_at IS NULL ORDER BY l.notebook_id`, id)
          for (const link of links) {
            const notebookId = link.notebook_id as string
            database.run('INSERT OR IGNORE INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebookId, id)
            for (const chatId of JSON.parse(link.chat_ids as string) as string[]) {
              database.run(`INSERT OR IGNORE INTO chat_sources (chat_id, source_id)
                SELECT id, ? FROM chats WHERE id = ? AND notebook_id = ?`, id, chatId, notebookId)
            }
            if (link.studio_excluded === 1) database.run('INSERT OR IGNORE INTO studio_source_exclusions (notebook_id, source_id) VALUES (?, ?)', notebookId, id)
          }
          database.run('DELETE FROM trashed_source_links WHERE source_id = ?', id)
          database.run('DELETE FROM trash_items WHERE id = ?', id)
          return links.length ? get(links[0].notebook_id as string) : null
        })
      }
      if (!parentNotebookId) throw new Error('Trash item has no parent Notebook')
      if (parentNotebookId && database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NOT NULL', parentNotebookId)) {
        database.run('UPDATE notebooks SET deleted_at = NULL WHERE id = ?', parentNotebookId)
      }
      const source = database.get('SELECT id FROM sources WHERE id = ? AND notebook_only = 1', id)
      database.run('DELETE FROM trash_items WHERE id = ?', id)
      if (source) {
        database.run('INSERT OR IGNORE INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', parentNotebookId, id)
        if (database.get("SELECT id FROM sources WHERE id = ? AND state = 'ready'", id)) database.run(`INSERT OR IGNORE INTO chat_sources (chat_id, source_id)
          SELECT id, ? FROM chats WHERE notebook_id = ? AND deleted_at IS NULL`, id, parentNotebookId)
      }
      return get(parentNotebookId)
    },
    deleteForever(id: string): void {
      if (database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NOT NULL', id)) {
        for (const row of database.all('SELECT id FROM artifacts WHERE notebook_id = ?', id)) deleteArtifact(String(row.id))
        database.run('DELETE FROM trash_items WHERE parent_notebook_id = ?', id)
        database.run('DELETE FROM notebooks WHERE id = ?', id)
        cleanOrphanNotebookOnlySources()
        return
      }
      if (database.get('SELECT id FROM chats WHERE id = ? AND deleted_at IS NOT NULL', id)) {
        database.run('DELETE FROM chats WHERE id = ?', id)
        return
      }
      if (database.get('SELECT id FROM notes WHERE id = ? AND deleted_at IS NOT NULL', id)) {
        database.run('DELETE FROM notes WHERE id = ?', id)
        return
      }
      if (database.get('SELECT id FROM artifacts WHERE id = ? AND deleted_at IS NOT NULL', id)) {
        deleteArtifact(id)
        return
      }
      const trashedSource = database.get("SELECT id FROM trash_items WHERE id = ? AND kind = 'Source'", id)
      if (!database.get('SELECT id FROM trash_items WHERE id = ?', id)) throw new Error('Trash item not found')
      database.transaction(() => {
        if (trashedSource) deleteSource(id)
        database.run('DELETE FROM trash_items WHERE id = ?', id)
      })
    },
    emptyTrash(): void {
      database.transaction(() => {
        for (const row of database.all(`SELECT id FROM artifacts WHERE deleted_at IS NOT NULL OR notebook_id IN
          (SELECT id FROM notebooks WHERE deleted_at IS NOT NULL)`)) deleteArtifact(String(row.id))
        database.run('DELETE FROM notebooks WHERE deleted_at IS NOT NULL')
        database.run('DELETE FROM chats WHERE deleted_at IS NOT NULL')
        database.run('DELETE FROM notes WHERE deleted_at IS NOT NULL')
        const trashedSources = database.all("SELECT id FROM trash_items WHERE kind = 'Source'").map(row => row.id as string)
        database.run('DELETE FROM trash_items')
        for (const sourceId of trashedSources) deleteSource(sourceId)
        cleanOrphanNotebookOnlySources()
      })
    },
    purgeExpired(): number {
      const cutoff = new Date(now().getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
      const count = (database.get('SELECT COUNT(*) AS count FROM notebooks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)?.count as number ?? 0)
        + (database.get('SELECT COUNT(*) AS count FROM artifacts WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)?.count as number ?? 0)
        + (database.get('SELECT COUNT(*) AS count FROM chats WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)?.count as number ?? 0)
        + (database.get('SELECT COUNT(*) AS count FROM notes WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)?.count as number ?? 0)
        + (database.get('SELECT COUNT(*) AS count FROM trash_items WHERE deleted_at <= ?', cutoff)?.count as number ?? 0)
      database.transaction(() => {
        const expiredNotebooks = database.all('SELECT id FROM notebooks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff).map(row => row.id as string)
        for (const row of database.all(`SELECT id FROM artifacts WHERE (deleted_at IS NOT NULL AND deleted_at <= ?) OR notebook_id IN
          (SELECT id FROM notebooks WHERE deleted_at IS NOT NULL AND deleted_at <= ?)`, cutoff, cutoff)) deleteArtifact(String(row.id))
        for (const notebookId of expiredNotebooks) database.run('DELETE FROM trash_items WHERE parent_notebook_id = ?', notebookId)
        database.run('DELETE FROM notebooks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)
        database.run('DELETE FROM chats WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)
        database.run('DELETE FROM notes WHERE deleted_at IS NOT NULL AND deleted_at <= ?', cutoff)
        const trashedSources = database.all("SELECT id FROM trash_items WHERE kind = 'Source' AND deleted_at <= ?", cutoff).map(row => row.id as string)
        database.run('DELETE FROM trash_items WHERE deleted_at <= ?', cutoff)
        for (const sourceId of trashedSources) deleteSource(sourceId)
        cleanOrphanNotebookOnlySources()
      })
      return count
    },
    listChats(notebookId: string): Chat[] {
      return database.all('SELECT id, notebook_id, title, created, last_activity FROM chats WHERE notebook_id = ? AND deleted_at IS NULL ORDER BY last_activity DESC, created DESC, rowid DESC', notebookId).map(mapChat)
    },
    createChat(notebookId: string): Chat {
      if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', notebookId)) throw new Error('Notebook not found')
      const timestamp = now().toISOString()
      const id = createId()
      database.transaction(() => {
        database.run('INSERT INTO chats (id, notebook_id, title, created, last_activity) VALUES (?, ?, ?, ?, ?)', id, notebookId, 'New chat', timestamp, timestamp)
        database.run(`INSERT INTO chat_sources (chat_id, source_id)
          SELECT ?, s.id FROM sources s JOIN notebook_sources ns ON ns.source_id = s.id
          WHERE ns.notebook_id = ? AND s.state = 'ready'`, id, notebookId)
      })
      recordActivity(notebookId)
      return mapChat(database.get('SELECT id, notebook_id, title, created, last_activity FROM chats WHERE id = ?', id)!)
    },
    renameChat(id: string, title: string): Chat {
      const normalized = title.trim()
      if (!normalized) throw new Error('Enter a Chat title')
      const row = database.get('SELECT notebook_id FROM chats WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Chat not found')
      const timestamp = now().toISOString()
      database.run('UPDATE chats SET title = ?, last_activity = ? WHERE id = ?', normalized, timestamp, id)
      recordActivity(row.notebook_id as string)
      return mapChat(database.get('SELECT id, notebook_id, title, created, last_activity FROM chats WHERE id = ?', id)!)
    },
    setFirstQuestion(id: string, question: string): Chat {
      const normalized = question.trim()
      if (!normalized) throw new Error('Enter a question')
      const row = database.get('SELECT title, notebook_id FROM chats WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Chat not found')
      if (row.title === 'New chat') {
        const prefix = normalized.slice(0, 60).trimEnd()
        const boundary = prefix.lastIndexOf(' ')
        const title = normalized.length <= 60 ? normalized : boundary > 0 ? prefix.slice(0, boundary) : prefix
        const timestamp = now().toISOString()
        database.run('UPDATE chats SET title = ?, last_activity = ? WHERE id = ?', title, timestamp, id)
        recordActivity(row.notebook_id as string)
        return mapChat(database.get('SELECT id, notebook_id, title, created, last_activity FROM chats WHERE id = ?', id)!)
      }
      return mapChat(database.get('SELECT id, notebook_id, title, created, last_activity FROM chats WHERE id = ?', id)!)
    },
    deleteChat(id: string): void {
      const row = database.get('SELECT notebook_id FROM chats WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Chat not found')
      database.run('UPDATE chats SET deleted_at = ? WHERE id = ?', now().toISOString(), id)
    },
    listNotes(notebookId: string): Note[] {
      return database.all('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE notebook_id = ? AND deleted_at IS NULL ORDER BY updated DESC, created DESC, rowid DESC', notebookId).map(mapNote)
    },
    createNote(notebookId: string): Note {
      if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', notebookId)) throw new Error('Notebook not found')
      const timestamp = now().toISOString()
      const id = createId()
      database.run("INSERT INTO notes (id, notebook_id, title, markdown, created, updated) VALUES (?, ?, NULL, '', ?, ?)", id, notebookId, timestamp, timestamp)
      recordActivity(notebookId)
      return mapNote(database.get('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE id = ?', id)!)
    },
    getNote(id: string): Note | null {
      const row = database.get('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE id = ?', id)
      return row ? mapNote(row) : null
    },
    saveNote(id: string, markdown: string): Note {
      const row = database.get('SELECT notebook_id FROM notes WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Note not found')
      const timestamp = now().toISOString()
      database.run('UPDATE notes SET markdown = ?, updated = ? WHERE id = ?', markdown, timestamp, id)
      recordActivity(row.notebook_id as string)
      return mapNote(database.get('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE id = ?', id)!)
    },
    renameNote(id: string, title: string): Note {
      const row = database.get('SELECT notebook_id FROM notes WHERE id = ? AND deleted_at IS NULL', id)
      if (!row) throw new Error('Note not found')
      const normalized = title.trim()
      const timestamp = now().toISOString()
      database.run('UPDATE notes SET title = ?, updated = ? WHERE id = ?', normalized || null, timestamp, id)
      recordActivity(row.notebook_id as string)
      return mapNote(database.get('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE id = ?', id)!)
    },
    saveAnswerToNewNote(messageId: string): Note {
      const answer = answerMarkdown(messageId)
      if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', answer.notebookId)) throw new Error('Notebook not found')
      const noteId = createId()
      const timestamp = now().toISOString()
      database.transaction(() => {
        database.run('INSERT INTO notes (id, notebook_id, title, markdown, created, updated) VALUES (?, ?, ?, ?, ?, ?)', noteId, answer.notebookId, answer.title.trim() || null, answer.markdown, timestamp, timestamp)
        insertNoteCitations(noteId, answer.citations)
        recordActivity(answer.notebookId)
      })
      return mapNote(database.get('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE id = ?', noteId)!)
    },
    appendAnswerToNote(messageId: string, noteId: string): Note {
      const answer = answerMarkdown(messageId)
      const note = database.get('SELECT notebook_id, markdown FROM notes WHERE id = ? AND deleted_at IS NULL', noteId)
      if (!note) throw new Error('Note not found')
      if (note.notebook_id !== answer.notebookId) throw new Error('Answer and Note must belong to the same Notebook')
      const timestamp = now().toISOString()
      database.transaction(() => {
        database.run('UPDATE notes SET markdown = ?, updated = ? WHERE id = ?', `${note.markdown as string}\n\n${answer.markdown}`, timestamp, noteId)
        insertNoteCitations(noteId, answer.citations)
        recordActivity(answer.notebookId)
      })
      return mapNote(database.get('SELECT id, notebook_id, title, markdown, created, updated FROM notes WHERE id = ?', noteId)!)
    },
    noteCitation(id: string): NoteCitation | null {
      const row = database.get('SELECT source_id, source_title, location_type, location_number, passage_text, quote, your_note, figure_id FROM note_citations WHERE id = ?', id)
      if (!row) return null
      return { sourceId: row.source_id as string, sourceTitle: row.source_title as string, ...(row.your_note === 1 ? { yourNote: true } : {}),
        ...(row.figure_id != null ? { figureId: row.figure_id as string } : {}),
        location: { type: row.location_type as NoteCitation['location']['type'], number: row.location_number as number },
        passage: { page: row.location_number as number, text: row.passage_text as string }, quote: row.quote as string }
    },
    deleteNote(id: string): void {
      if (!database.get('SELECT notebook_id FROM notes WHERE id = ? AND deleted_at IS NULL', id)) throw new Error('Note not found')
      database.run('UPDATE notes SET deleted_at = ? WHERE id = ?', now().toISOString(), id)
    },
    chatSourceSelection(chatId: string): string[] {
      if (!database.get('SELECT id FROM chats WHERE id = ?', chatId)) throw new Error('Chat not found')
      return database.all('SELECT source_id FROM chat_sources WHERE chat_id = ? ORDER BY source_id', chatId).map(row => row.source_id as string)
    },
    setChatSourceSelection(chatId: string, sourceIds: string[]): void {
      if (!database.get('SELECT id FROM chats WHERE id = ?', chatId)) throw new Error('Chat not found')
      database.transaction(() => {
        database.run('DELETE FROM chat_sources WHERE chat_id = ?', chatId)
        for (const sourceId of [...new Set(sourceIds)]) database.run('INSERT INTO chat_sources (chat_id, source_id) VALUES (?, ?)', chatId, sourceId)
      })
    },
    studioSourceSelection(notebookId: string): string[] {
      if (!database.get('SELECT id FROM notebooks WHERE id = ?', notebookId)) throw new Error('Notebook not found')
      return database.all(`SELECT ns.source_id FROM notebook_sources ns
        WHERE ns.notebook_id = ? AND NOT EXISTS (
          SELECT 1 FROM studio_source_exclusions e WHERE e.notebook_id = ns.notebook_id AND e.source_id = ns.source_id
        ) ORDER BY ns.source_id`, notebookId).map(row => row.source_id as string)
    },
    setStudioSourceSelection(notebookId: string, sourceIds: string[]): void {
      if (!database.get('SELECT id FROM notebooks WHERE id = ?', notebookId)) throw new Error('Notebook not found')
      const selected = new Set(sourceIds)
      database.transaction(() => {
        database.run('DELETE FROM studio_source_exclusions WHERE notebook_id = ?', notebookId)
        const sourceIdsInNotebook = database.all('SELECT source_id FROM notebook_sources WHERE notebook_id = ?', notebookId)
        for (const row of sourceIdsInNotebook) {
          const sourceId = row.source_id as string
          if (!selected.has(sourceId)) database.run('INSERT INTO studio_source_exclusions (notebook_id, source_id) VALUES (?, ?)', notebookId, sourceId)
        }
      })
    },
    selectNewSourceInAllChats(notebookId: string, sourceId: string): void {
      if (!database.get('SELECT id FROM notebooks WHERE id = ?', notebookId)) throw new Error('Notebook not found')
      database.run('INSERT OR IGNORE INTO chat_sources (chat_id, source_id) SELECT id, ? FROM chats WHERE notebook_id = ?', sourceId, notebookId)
    },
  }
}
