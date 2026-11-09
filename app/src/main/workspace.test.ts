import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createWorkspace } from './workspace'

let directory: string
let database: AppDatabase
let workspace: ReturnType<typeof createWorkspace>
let currentTime: Date

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-workspace-'))
  database = openDatabase(join(directory, 'citadex.db'))
  currentTime = new Date('2026-03-18T12:00:00.000Z')
  workspace = createWorkspace(database, () => 'notebook-1', () => currentTime)
})

afterEach(() => {
  database.close()
  rmSync(directory, { recursive: true })
})

test('creates and lists a Notebook with empty Project and activity timestamps', () => {
  const notebook = workspace.create('Cognitive science')

  expect(notebook).toEqual({
    id: 'notebook-1',
    title: 'Cognitive science',
    projectId: null,
    created: '2026-03-18T12:00:00.000Z',
    lastOpened: null,
    lastActivity: '2026-03-18T12:00:00.000Z',
  })
  expect(workspace.list()).toEqual([notebook])
})

test('renaming records activity, while opening records only last opened', () => {
  workspace.create('Draft')
  currentTime = new Date('2026-03-19T12:00:00.000Z')
  const renamed = workspace.rename('notebook-1', 'Final draft')
  expect(renamed.title).toBe('Final draft')
  expect(renamed.lastActivity).toBe('2026-03-19T12:00:00.000Z')

  currentTime = new Date('2026-03-20T12:00:00.000Z')
  const opened = workspace.open('notebook-1')
  expect(opened.lastOpened).toBe('2026-03-20T12:00:00.000Z')
  expect(opened.lastActivity).toBe(renamed.lastActivity)
})

test('lists the six Notebooks with the latest activity first', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `notebook-${++nextId}`, () => currentTime)
  const notebooks = Array.from({ length: 8 }, (_, index) => {
    currentTime = new Date(`2026-03-${String(18 + index).padStart(2, '0')}T12:00:00.000Z`)
    return workspace.create(`Notebook ${index + 1}`)
  })

  expect(workspace.recentNotebooks()).toEqual(notebooks.slice(2).reverse())

  currentTime = new Date('2026-04-01T12:00:00.000Z')
  workspace.open(notebooks[0].id)
  expect(workspace.recentNotebooks()).toEqual(notebooks.slice(2).reverse())
})

test('moving a Notebook to a Project records activity', () => {
  const notebook = workspace.create('Draft')
  const project = workspace.createProject('Research')
  currentTime = new Date('2026-03-19T12:00:00.000Z')

  expect(workspace.moveToProject(notebook.id, project.id).lastActivity).toBe('2026-03-19T12:00:00.000Z')
})

test('projects choose the next unused colour and can move Notebooks in and out', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `entity-${++nextId}`, () => currentTime)
  const projects = workspace.listProjects()
  expect(projects).toHaveLength(0)
  const first = workspace.createProject('Reading')
  expect(first.color).toBe('project-ruby')
  const notebook = workspace.create('Draft')
  expect(workspace.moveToProject(notebook.id, first.id).projectId).toBe(first.id)
  expect(workspace.moveToProject(notebook.id, null).projectId).toBeNull()
  expect(workspace.createProject('Writing').color).toBe('project-copper')
})

test.each(['delete-notebooks', 'ungroup'] as const)('deleting a Project supports %s', (choice) => {
  const project = workspace.createProject('Research')
  const notebook = workspace.create('Draft')
  workspace.moveToProject(notebook.id, project.id)
  workspace.deleteProject(project.id, choice)
  expect(workspace.listProjects()).toEqual([])
  expect(workspace.list()).toEqual(choice === 'ungroup' ? [expect.objectContaining({ id: notebook.id, projectId: null })] : [])
})
