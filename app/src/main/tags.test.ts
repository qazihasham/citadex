import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createTags } from './tags'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

function withDatabase(run: (database: ReturnType<typeof openDatabase>) => void) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-tags-'))
  directories.push(directory)
  const database = openDatabase(join(directory, 'citadex.db'))
  try { run(database) } finally { database.close() }
}

test('creates trimmed tags and deduplicates names without mixing vocabularies', () => {
  withDatabase(database => {
    let nextId = 0
    const tags = createTags(database, () => `tag-${++nextId}`)

    const sourceTag = tags.create('source', '  HCI  ')

    expect(sourceTag).toMatchObject({ id: 'tag-1', name: 'HCI' })
    expect(tags.create('source', 'hci')).toEqual(sourceTag)
    expect(tags.create('notebook', 'HCI').id).not.toBe(sourceTag.id)
    expect(tags.list('source')).toEqual([{ id: 'tag-1', name: 'HCI', usageCount: 0 }])
    expect(() => tags.create('source', '  ')).toThrow('Tag name cannot be empty')
  })
})

test('renames tags, replaces assignments, counts usage, rejects the other vocabulary and deletes assignments', () => {
  withDatabase(database => {
    let nextId = 0
    const tags = createTags(database, () => `tag-${++nextId}`, () => new Date('2026-01-01T00:00:00.000Z'))
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('notebook', 'Research', 'now', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created, notebook_only) VALUES ('source', 'hash', 'paper.pdf', 'paper.pdf', 'pdf', 'Paper', 'ready', 'now', 1)")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('notebook', 'source')")
    const topic = tags.create('source', 'Topic')
    const another = tags.create('source', 'Another')
    const notebookTag = tags.create('notebook', 'Research')

    expect(tags.rename(topic.id, ' Renamed ')).toEqual({ id: topic.id, name: 'Renamed' })
    expect(() => tags.rename(another.id, 'renamed')).toThrow('A tag with that name already exists')
    tags.setSourceTags('source', [topic.id, another.id])
    tags.setSourceTags('source', [topic.id])
    tags.setNotebookTags('notebook', [notebookTag.id])
    expect(tags.sourceTags('source')).toEqual([{ id: topic.id, name: 'Renamed' }])
    expect(tags.notebookTags('notebook')).toEqual([{ id: notebookTag.id, name: 'Research' }])
    expect(tags.usage(topic.id)).toBe(1)
    expect(tags.list('source')).toMatchObject([{ id: another.id, usageCount: 0 }, { id: topic.id, usageCount: 1 }])
    expect(() => tags.setSourceTags('source', [notebookTag.id])).toThrow('Tag must be a source tag')
    expect(() => tags.setNotebookTags('notebook', [topic.id])).toThrow('Tag must be a notebook tag')
    expect(tags.sourceTags('source')).toEqual([{ id: topic.id, name: 'Renamed' }])
    tags.delete(topic.id)
    expect(tags.sourceTags('source')).toEqual([])
    expect(tags.usage(topic.id)).toBe(0)
  })
})

test('adds and removes one Source tag across Sources as an all-or-nothing operation', () => {
  withDatabase(database => {
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('first', 'hash-1', 'first.pdf', 'first.pdf', 'pdf', 'First', 'ready', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('second', 'hash-2', 'second.pdf', 'second.pdf', 'pdf', 'Second', 'ready', 'now')")
    const tags = createTags(database)
    const tag = tags.create('source', 'Methods')

    tags.addTagToSources(tag.id, ['first', 'second', 'first'])
    tags.addTagToSources(tag.id, ['first', 'second'])
    expect(tags.sourceTags('first')).toEqual([tag])
    expect(tags.sourceTags('second')).toEqual([tag])
    expect(tags.usage(tag.id)).toBe(2)
    tags.removeTagFromSources(tag.id, ['first', 'second'])
    expect(tags.sourceTags('first')).toEqual([])
    expect(tags.sourceTags('second')).toEqual([])

    expect(() => tags.addTagToSources(tag.id, ['first', 'missing'])).toThrow()
    expect(tags.sourceTags('first')).toEqual([])
    tags.addTagToSources(tag.id, ['first'])
    expect(() => tags.removeTagFromSources(tag.id, ['first', 'missing'])).toThrow()
    expect(tags.sourceTags('first')).toEqual([tag])
  })
})
