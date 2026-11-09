import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })
function temporaryDirectory() { const path = mkdtempSync(join(tmpdir(), 'citadex-library-')); directories.push(path); return path }

test('imports supported files unchanged, skips other types and deduplicates by content across Notebooks', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    let id = 0
    let activityCount = 0
    const workspace = createWorkspace(db, () => `n-${++id}`)
    const first = workspace.create('First')
    const second = workspace.create('Second')
    const chat = workspace.createChat(first.id)
    const storageRoot = join(root, 'storage')
    const library = createLibrary(db, {
      storageRoot,
      workspace: { recordActivity: notebookId => { activityCount++; workspace.recordActivity(notebookId) }, selectNewSourceInAllChats: workspace.selectNewSourceInAllChats },
      parser: { readBatch: async (items, onResult) => { for (const item of items) onResult(item.id, { parserTitle: 'Paper heading', propertyTitle: null, passages: [{ locationType: 'page', locationNumber: 1, text: 'Exact passage text' }] }) } },
      createId: () => `s-${++id}`,
    })
    const file = join(root, 'Original.PDF')
    const ignored = join(root, 'notes.txt')
    writeFileSync(file, 'unchanged bytes')
    writeFileSync(ignored, 'ignore')

    const imported = await library.import(first.id, [ignored, file])
    expect(imported[0]).toMatchObject({ outcome: 'skipped', reason: 'Not a supported file type' })
    expect(imported[1]).toMatchObject({ outcome: 'added', source: { title: 'Paper heading', state: 'ready' } })
    const storedPath = imported[1].source!.storedPath
    expect(storedPath).toBe(join(storageRoot, 'Library', imported[1].source!.id, 'Original.PDF'))
    expect(readFileSync(storedPath, 'utf8')).toBe('unchanged bytes')
    expect(workspace.chatSourceSelection(chat.id)).toEqual([imported[1].source!.id])
    expect(activityCount).toBe(1)
    expect(db.get('SELECT text FROM passages WHERE source_id = ?', imported[1].source!.id)).toEqual({ text: 'Exact passage text' })
    expect(db.get("SELECT text FROM passages_fts WHERE passages_fts MATCH 'Exact' ")).toEqual({ text: 'Exact passage text' })

    const duplicatePath = join(root, 'same-content.docx')
    writeFileSync(duplicatePath, 'unchanged bytes')
    const duplicate = await library.import(second.id, [duplicatePath])
    expect(duplicate[0]).toMatchObject({ outcome: 'duplicate', message: 'Already in your Library · added to this Notebook' })
    expect(library.listNotebookSources(second.id)).toHaveLength(1)
    expect(activityCount).toBe(2)
  } finally { db.close() }
})

test('records Reading then Failed with the parser reason and Retry returns the Source to Ready', async () => {
  const root = temporaryDirectory()
  const db = openDatabase(join(root, 'citadex.db'))
  try {
    const workspace = createWorkspace(db, () => 'notebook')
    const notebook = workspace.create('Research')
    const file = join(root, 'paper.pptx')
    writeFileSync(file, 'deck')
    const states: string[] = []
    let fail = true
    const library = createLibrary(db, {
      storageRoot: join(root, 'storage'), workspace,
      parser: { readBatch: async (items, onResult) => { states.push('parser-started'); for (const item of items) { if (fail) throw new Error('Docling failed'); onResult(item.id, { parserTitle: null, propertyTitle: null, passages: [] }) } } },
      createId: () => 'source', onStateChange: source => states.push(source.state),
    })
    const initial = await library.import(notebook.id, [file])
    expect(initial[0]).toMatchObject({ outcome: 'failed', source: { state: 'failed', error: 'Docling failed', title: 'paper' } })
    expect(states).toEqual(['queued', 'reading', 'parser-started', 'failed'])
    fail = false
    expect(await library.retry('source')).toMatchObject({ state: 'ready', title: 'paper', error: null })
  } finally { db.close() }
})
