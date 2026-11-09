import type { AppDatabase } from './database'
import type { Notebook, Project, ProjectColor, ProjectDeleteChoice, Workspace } from '../shared/citadex'

const projectColors: ProjectColor[] = ['project-ruby', 'project-copper', 'project-bronze', 'project-moss', 'project-pine', 'project-ocean', 'project-violet', 'project-plum', 'project-wine', 'project-cocoa']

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
  function getProject(id: string): Project {
    const row = database.get('SELECT id, name, color, created FROM projects WHERE id = ?', id)
    if (!row) throw new Error('Project not found')
    return { id: row.id as string, name: row.name as string, color: row.color as ProjectColor, created: row.created as string }
  }
  function get(id: string): Notebook {
    const row = database.get('SELECT id, title, project_id, created, last_opened, last_activity FROM notebooks WHERE id = ?', id)
    if (!row) throw new Error('Notebook not found')
    return mapNotebook(row)
  }
  function recordActivity(id: string): Notebook {
    if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', id)) throw new Error('Notebook not found')
    database.run('UPDATE notebooks SET last_activity = ? WHERE id = ?', now().toISOString(), id)
    return get(id)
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
      return database.all('SELECT id, title, project_id, created, last_opened, last_activity FROM notebooks WHERE deleted_at IS NULL ORDER BY created DESC, id')
        .map(mapNotebook)
    },
    recentNotebooks(): Notebook[] {
      return database.all('SELECT id, title, project_id, created, last_opened, last_activity FROM notebooks WHERE deleted_at IS NULL ORDER BY last_activity DESC, id LIMIT 6')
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
  }
}
