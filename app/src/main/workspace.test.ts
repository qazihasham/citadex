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
