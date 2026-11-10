import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createLibrary } from './library'
import { createWorkspace } from './workspace'
import { createTags } from './tags'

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
    sourceCount: 0,
    tags: [],
  })
  expect(workspace.list()).toEqual([notebook])
})

test('lists Notebook tag names A–Z, including Recent Notebooks and untagged Notebooks', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `notebook-${++nextId}`, () => currentTime)
  const tagged = workspace.create('Research notes')
  workspace.create('Untagged notes')
  const tags = createTags(database)
  const research = tags.create('notebook', 'Research')
  const industry = tags.create('notebook', 'industry')
  tags.create('source', 'Unrelated')
  tags.setNotebookTags(tagged.id, [research.id, industry.id])

  expect(workspace.list().map(item => ({ id: item.id, tags: item.tags }))).toEqual([
    { id: 'notebook-1', tags: ['industry', 'Research'] },
    { id: 'notebook-2', tags: [] },
  ])
  expect(workspace.recentNotebooks().map(item => item.tags)).toEqual([['industry', 'Research'], []])
})

test('returns each Notebook source count from the Workspace', () => {
  const notebook = workspace.create('Cognitive science')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source-1', 'hash-1', 'one.pdf', 'one.pdf', 'pdf', 'One', 'ready', 'now')")
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source-2', 'hash-2', 'two.pdf', 'two.pdf', 'pdf', 'Two', 'ready', 'now')")
  database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('notebook-1', 'source-1')")
  database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('notebook-1', 'source-2')")

  expect(workspace.list()[0].sourceCount).toBe(2)
  expect(workspace.recentNotebooks()[0].sourceCount).toBe(2)
  expect(workspace.open(notebook.id).sourceCount).toBe(2)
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

test('moves a Notebook to Trash, restores it, deletes forever, empties Trash and purges after 30 days', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `notebook-${++nextId}`, () => currentTime)
  const first = workspace.create('First')
  const second = workspace.create('Second')
  const old = workspace.create('Old')
  currentTime = new Date('2026-03-19T12:00:00.000Z')
  workspace.deleteNotebook(first.id)
  expect(workspace.list()).toEqual([second, old])
  expect(workspace.trash()).toMatchObject([{ id: first.id, title: first.title, deletedAt: currentTime.toISOString(), kind: 'Notebook' }])
  expect(workspace.restoreTrashItem(first.id)).toEqual(first)
  expect(workspace.trash()).toEqual([])

  workspace.deleteNotebook(second.id)
  workspace.deleteForever(second.id)
  expect(workspace.trash()).toEqual([])
  expect(database.get('SELECT id FROM notebooks WHERE id = ?', second.id)).toBeUndefined()

  workspace.deleteNotebook(first.id)
  workspace.deleteNotebook(old.id)
  workspace.emptyTrash()
  expect(workspace.trash()).toEqual([])
  expect(database.all('SELECT id FROM notebooks WHERE deleted_at IS NULL')).toEqual([])
  expect(database.all('SELECT id FROM notebooks WHERE deleted_at IS NOT NULL')).toEqual([])
})

test('purges Notebooks after 30 days using the injected clock', () => {
  workspace = createWorkspace(database, () => 'expiring', () => currentTime)
  const notebook = workspace.create('Expiring')
  workspace.deleteNotebook(notebook.id)
  currentTime = new Date('2026-04-17T11:59:59.999Z')
  expect(workspace.purgeExpired()).toBe(0)
  currentTime = new Date('2026-04-17T12:00:00.000Z')
  expect(workspace.purgeExpired()).toBe(1)
  expect(workspace.trash()).toEqual([])
  expect(database.get('SELECT id FROM notebooks WHERE id = ?', notebook.id)).toBeUndefined()
})

test('restoring a child Trash item restores its trashed parent Notebook', () => {
  const notebook = workspace.create('Parent Notebook')
  workspace.deleteNotebook(notebook.id)
  database.run('INSERT INTO trash_items (id, kind, title, deleted_at, parent_notebook_id) VALUES (?, ?, ?, ?, ?)', 'stub-child', 'Chat', 'Research chat', currentTime.toISOString(), notebook.id)

  expect(workspace.trash().map(item => item.kind).sort()).toEqual(['Chat', 'Notebook'])
  expect(workspace.restoreTrashItem('stub-child')).toEqual(notebook)
  expect(workspace.list()).toEqual([notebook])
  expect(workspace.trash()).toEqual([])
})

test('Chats keep independent Source selection and a newly added Source is selected in every Chat', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `chat-${++nextId}`, () => currentTime)
  const notebook = workspace.create('Research')
  const first = workspace.createChat(notebook.id)
  const second = workspace.createChat(notebook.id)
  for (const [id, sha256] of [['source-a', 'workspace-one'], ['source-b', 'workspace-two']]) database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, sha256, `${id}.pdf`, `${id}.pdf`, 'pdf', id, 'ready', currentTime.toISOString())
  workspace.setChatSourceSelection(first.id, ['source-a'])
  workspace.selectNewSourceInAllChats(notebook.id, 'source-b')

  expect(workspace.chatSourceSelection(first.id)).toEqual(['source-a', 'source-b'])
  expect(workspace.chatSourceSelection(second.id)).toEqual(['source-b'])
})

test('a new Chat selects every Ready Source in its Notebook and excludes other Sources', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `entity-${++nextId}`, () => currentTime)
  const notebook = workspace.create('Golden set')
  const otherNotebook = workspace.create('Other Notebook')
  for (const [id, state, notebookId] of [
    ['golden-a', 'ready', notebook.id],
    ['golden-b', 'ready', notebook.id],
    ['golden-c', 'ready', notebook.id],
    ['queued', 'queued', notebook.id],
    ['reading', 'reading', notebook.id],
    ['indexing', 'indexing', notebook.id],
    ['failed', 'failed', notebook.id],
    ['other', 'ready', otherNotebook.id],
  ]) {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, id, `${id}.pdf`, `${id}.pdf`, 'pdf', id, state, currentTime.toISOString())
    database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebookId, id)
  }

  const first = workspace.createChat(notebook.id)
  expect(workspace.chatSourceSelection(first.id)).toEqual(['golden-a', 'golden-b', 'golden-c'])
  workspace.setChatSourceSelection(first.id, ['golden-a'])
  const second = workspace.createChat(notebook.id)
  expect(workspace.chatSourceSelection(second.id)).toEqual(['golden-a', 'golden-b', 'golden-c'])
  expect(workspace.chatSourceSelection(first.id)).toEqual(['golden-a'])
})

test('a new Notebook Studio selection includes every Source in id order', () => {
  const notebook = workspace.create('Studio research')
  for (const id of ['source-z', 'source-a']) {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, id, `${id}.pdf`, `${id}.pdf`, 'pdf', id, 'ready', currentTime.toISOString())
    database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, id)
  }

  expect(workspace.studioSourceSelection(notebook.id)).toEqual(['source-a', 'source-z'])
})

test('Studio unticked Sources persist across reopening and newly added Sources start ticked', () => {
  const notebook = workspace.create('Studio research')
  for (const id of ['source-a', 'source-b']) {
    database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, id, `${id}.pdf`, `${id}.pdf`, 'pdf', id, 'ready', currentTime.toISOString())
    database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, id)
  }
  workspace.setStudioSourceSelection(notebook.id, ['source-a'])

  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  workspace = createWorkspace(database, () => 'notebook-1', () => currentTime)
  expect(workspace.studioSourceSelection(notebook.id)).toEqual(['source-a'])

  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source-c', 'source-c', 'source-c.pdf', 'source-c.pdf', 'pdf', 'source-c', 'ready', 'now')")
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'source-c')
  expect(workspace.studioSourceSelection(notebook.id)).toEqual(['source-a', 'source-c'])
})

test('Studio Source selection rejects an unknown Notebook', () => {
  expect(() => workspace.studioSourceSelection('missing')).toThrow('Notebook not found')
  expect(() => workspace.setStudioSourceSelection('missing', [])).toThrow('Notebook not found')
})

test('removing and re-adding a Source clears its Studio exclusion', () => {
  const notebook = workspace.create('Studio research')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source-a', 'source-a', 'source-a.pdf', 'source-a.pdf', 'pdf', 'Source A', 'ready', 'now')")
  database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, 'source-a')
  workspace.setStudioSourceSelection(notebook.id, [])
  const library = createLibrary(database, {
    storageRoot: join(directory, 'storage'), workspace,
    parser: { readBatch: async () => {} },
  })

  library.removeFromNotebook(notebook.id, 'source-a')
  library.addToNotebook(notebook.id, 'source-a')

  expect(workspace.studioSourceSelection(notebook.id)).toEqual(['source-a'])
})

test('the first question names its Chat at a word boundary', () => {
  workspace = createWorkspace(database, () => 'chat-1', () => currentTime)
  const notebook = workspace.create('Research')
  const chat = workspace.createChat(notebook.id)
  const question = 'Explain the relationship between language, memory, and learning in the studied population with evidence'
  const updated = workspace.setFirstQuestion(chat.id, question)

  expect(updated.title).toBe('Explain the relationship between language, memory, and')
})

test('deleting a Chat sends it to Trash and restoring it restores its trashed Notebook', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `entity-${++nextId}`, () => currentTime)
  const notebook = workspace.create('Research')
  const chat = workspace.createChat(notebook.id)
  workspace.deleteChat(chat.id)
  workspace.deleteNotebook(notebook.id)

  expect(workspace.trash()).toMatchObject([{ id: notebook.id, kind: 'Notebook' }, { id: chat.id, kind: 'Chat', parentNotebookId: notebook.id }])
  expect(workspace.restoreTrashItem(chat.id)).toEqual(notebook)
  expect(workspace.list()).toEqual([notebook])
  expect(workspace.listChats(notebook.id)).toEqual([expect.objectContaining({ id: chat.id, title: 'New chat' })])
})

test('Notes preserve Markdown, follow the title rule, sort by update time and restore from Trash', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `note-${++nextId}`, () => currentTime)
  const notebook = workspace.create('Research')
  const note = workspace.createNote(notebook.id)
  expect(note).toMatchObject({ id: 'note-2', notebookId: notebook.id, title: 'Untitled note', customTitle: false, markdown: '' })

  const markdown = '#  First heading  \n\nText [[cite:abc]] and $x^2$\n'
  currentTime = new Date('2026-03-19T12:00:00.000Z')
  expect(workspace.saveNote(note.id, markdown)).toMatchObject({ markdown, title: 'First heading', customTitle: false })
  expect(workspace.getNote(note.id)?.markdown).toBe(markdown)
  expect(workspace.renameNote(note.id, '  My title  ')).toMatchObject({ title: 'My title', customTitle: true })
  expect(workspace.renameNote(note.id, '')).toMatchObject({ title: 'First heading', customTitle: false })
  const second = workspace.createNote(notebook.id)
  expect(workspace.listNotes(notebook.id).map(item => item.id)).toEqual([second.id, note.id])
  expect(workspace.getNote('missing')).toBeNull()

  workspace.deleteNote(note.id)
  expect(workspace.listNotes(notebook.id)).toEqual([second])
  expect(workspace.trash()).toMatchObject([{ id: note.id, kind: 'Note', title: 'First heading', parentNotebookId: notebook.id }])
  expect(workspace.restoreTrashItem(note.id)).toMatchObject({ id: notebook.id, title: notebook.title })
  expect(workspace.getNote(note.id)).toMatchObject({ markdown, title: 'First heading' })
})

test('Notes can be permanently deleted or purged after 30 days and cascade with their Notebook', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `item-${++nextId}`, () => currentTime)
  const notebook = workspace.create('Research')
  const deleted = workspace.createNote(notebook.id)
  workspace.deleteNote(deleted.id)
  workspace.deleteForever(deleted.id)
  expect(workspace.trash()).toEqual([])
  expect(workspace.getNote(deleted.id)).toBeNull()

  const expired = workspace.createNote(notebook.id)
  workspace.deleteNote(expired.id)
  currentTime = new Date('2026-04-17T11:59:59.999Z')
  expect(workspace.purgeExpired()).toBe(0)
  currentTime = new Date('2026-04-17T12:00:00.000Z')
  expect(workspace.purgeExpired()).toBe(1)
  expect(workspace.getNote(expired.id)).toBeNull()

  const child = workspace.createNote(notebook.id)
  workspace.deleteNote(child.id)
  workspace.deleteNotebook(notebook.id)
  expect(workspace.trash()).toMatchObject([{ id: notebook.id, kind: 'Notebook' }, { id: child.id, kind: 'Note', parentNotebookId: notebook.id }])
  workspace.deleteForever(notebook.id)
  expect(workspace.getNote(child.id)).toBeNull()
})

test('saving an answer copies its citations into a Note that survives Chat deletion and database reopen', () => {
  let nextId = 0
  workspace = createWorkspace(database, () => `item-${++nextId}`, () => currentTime)
  const notebook = workspace.create('Research')
  const chat = workspace.createChat(notebook.id)
  database.run('INSERT INTO chat_messages (id, chat_id, role, text, created) VALUES (?, ?, ?, ?, ?)', 'question-1', chat.id, 'user', 'What is the finding?', currentTime.toISOString())
  database.run('INSERT INTO chat_messages (id, chat_id, role, text, created) VALUES (?, ?, ?, ?, ?)', 'answer-1', chat.id, 'assistant', 'ignored answer text', currentTime.toISOString())
  database.run('INSERT INTO answer_units (id, message_id, sort_order, kind, text) VALUES (?, ?, ?, ?, ?)', 'unit-1', 'answer-1', 0, 'factual', 'First fact.')
  database.run('INSERT INTO answer_units (id, message_id, sort_order, kind, text) VALUES (?, ?, ?, ?, ?)', 'unit-2', 'answer-1', 1, 'connective', 'Together,')
  database.run('INSERT INTO answer_units (id, message_id, sort_order, kind, text) VALUES (?, ?, ?, ?, ?)', 'unit-3', 'answer-1', 2, 'factual', 'second fact.')
  database.run('INSERT INTO answer_citations (unit_id, sort_order, source_id, source_title, location_type, location_number, passage_text, quote) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'unit-1', 0, 'source-a', 'Source A', 'page', 4, 'Passage A', 'quote A')
  database.run('INSERT INTO answer_citations (unit_id, sort_order, source_id, source_title, location_type, location_number, passage_text, quote) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'unit-3', 0, 'source-b', 'Source B', 'slide', 2, 'Passage B', 'quote B')

  const note = workspace.saveAnswerToNewNote('answer-1')
  expect(note).toMatchObject({ title: 'What is the finding?', customTitle: true })
  expect(note.markdown).toBe(`## What is the finding?\n\nFirst fact. [[cite:item-3]]\n\nTogether,\n\nsecond fact. [[cite:item-4]]`)
  const existing = workspace.createNote(notebook.id)
  workspace.saveNote(existing.id, 'Earlier writing')
  const appended = workspace.appendAnswerToNote('answer-1', existing.id)
  expect(appended.markdown).toBe(`Earlier writing\n\n## What is the finding?\n\nFirst fact. [[cite:item-7]]\n\nTogether,\n\nsecond fact. [[cite:item-8]]`)

  database.close()
  database = openDatabase(join(directory, 'citadex.db'))
  workspace = createWorkspace(database, () => `item-${++nextId}`, () => currentTime)
  const citations = [...`${note.markdown}\n${appended.markdown}`.matchAll(/\[\[cite:(item-\d+)\]\]/g)].map(match => match[1])
  expect(citations.map(id => workspace.noteCitation(id))).toEqual([
    { sourceId: 'source-a', sourceTitle: 'Source A', location: { type: 'page', number: 4 }, passage: { page: 4, text: 'Passage A' }, quote: 'quote A' },
    { sourceId: 'source-b', sourceTitle: 'Source B', location: { type: 'slide', number: 2 }, passage: { page: 2, text: 'Passage B' }, quote: 'quote B' },
    { sourceId: 'source-a', sourceTitle: 'Source A', location: { type: 'page', number: 4 }, passage: { page: 4, text: 'Passage A' }, quote: 'quote A' },
    { sourceId: 'source-b', sourceTitle: 'Source B', location: { type: 'slide', number: 2 }, passage: { page: 2, text: 'Passage B' }, quote: 'quote B' },
  ])
  workspace.deleteChat(chat.id)
  workspace.emptyTrash()
  expect(workspace.noteCitation(citations[0])).toEqual({ sourceId: 'source-a', sourceTitle: 'Source A', location: { type: 'page', number: 4 }, passage: { page: 4, text: 'Passage A' }, quote: 'quote A' })
  expect(workspace.noteCitation(citations[1])).toEqual({ sourceId: 'source-b', sourceTitle: 'Source B', location: { type: 'slide', number: 2 }, passage: { page: 2, text: 'Passage B' }, quote: 'quote B' })
})
