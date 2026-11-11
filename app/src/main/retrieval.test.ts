import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createRetriever } from './retrieval'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

test('retrieves scoped passages by reciprocal rank fusion of text and vector matches', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('n1', 'Notebook', 'now', 'now')")
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('elsewhere', 'Elsewhere', 'now', 'now')")
    for (const [id, text] of [['s1', 'quantum optics result'], ['s2', 'quantum optics methods'], ['s3', 'quantum optics result'], ['s4', 'quantum optics result']]) {
      database.run('INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, id, `${id}.pdf`, `${id}.pdf`, 'pdf', id, 'ready', 'now')
      database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', id === 's3' ? 'elsewhere' : 'n1', id)
      database.run('INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, ?, ?, ?)', `${id}-p1`, id, 'page', id === 's2' ? 2 : 1, text)
    }
    const vector = (index: number) => Array.from({ length: 768 }, (_, i) => i === index ? 1 : 0)
    const retriever = createRetriever(database, {
      embed: async (texts, kind) => texts.map(text => vector(kind === 'query' ? 0 : text.includes('methods') ? 1 : 0)),
    })
    await retriever.indexSource('s1')
    await retriever.indexSource('s2')
    await retriever.indexSource('s3')
    await retriever.indexSource('s4')

    const results = await retriever.retrieve({ notebookId: 'n1', sourceIds: ['s1', 's2', 's3'], query: 'quantum optics result', limit: 5 })

    expect(results.map(({ sourceId }) => sourceId)).toEqual(['s1', 's2'])
    expect(results[0]).toMatchObject({ sourceId: 's1', location: { type: 'page', number: 1 }, text: 'quantum optics result' })
  } finally { database.close() }
})

test('retrieves the nearest scoped passages when the Library has more than 4,096 vectors', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-large-library-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('n1', 'Notebook', 'now', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('selected', 'selected', 'selected.pdf', 'selected.pdf', 'pdf', 'selected', 'ready', 'now')")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('n1', 'selected')")

    const vectors = [
      ['nearest', 0.1, 'Nearest vector result'],
      ['middle', 0.5, 'Middle vector result'],
      ['furthest', 1, 'Furthest vector result'],
    ] as const
    for (const [id, distance, text] of vectors) {
      database.run('INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, ?, ?, ?)', id, 'selected', 'page', 1, text)
      database.run('INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)', JSON.stringify(Array.from({ length: 768 }, (_, index) => index === 0 ? distance : 0)), id, 'selected')
    }

    // Keep most vectors outside the selected Source to verify the library size does not constrain retrieval.
    const fillerVector = JSON.stringify(Array(768).fill(10))
    database.transaction(() => {
      for (let index = 0; index < 4_094; index++) {
        database.run('INSERT INTO passage_vectors (embedding, passage_id, source_id) VALUES (?, ?, ?)', fillerVector, `filler-${index}`, 'other')
      }
    })

    const retriever = createRetriever(database, { embed: async texts => texts.map(() => Array(768).fill(0)) })
    const results = await retriever.retrieve({ notebookId: 'n1', sourceIds: ['selected'], query: '?', limit: 3 })

    expect(results.map(({ text }) => text)).toEqual([
      'Nearest vector result',
      'Middle vector result',
      'Furthest vector result',
    ])
  } finally { database.close() }
})

test('unselected Sources are excluded even when they are linked to the Notebook and match both searches', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-scope-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('n1', 'Notebook', 'now', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('selected', 'selected', 'selected.pdf', 'selected.pdf', 'pdf', 'selected', 'ready', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('not-selected', 'not-selected', 'not-selected.pdf', 'not-selected.pdf', 'pdf', 'not-selected', 'ready', 'now')")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('n1', 'selected')")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('n1', 'not-selected')")
    for (const id of ['selected', 'not-selected']) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, 'page', 1, 'exact search match')", `${id}-p`, id)
    const retriever = createRetriever(database, { embed: async texts => texts.map(() => Array(768).fill(0)) })
    await retriever.indexSource('selected')
    await retriever.indexSource('not-selected')

    const results = await retriever.retrieve({ notebookId: 'n1', sourceIds: ['selected'], query: 'exact search match', limit: 5 })

    expect(results.map(({ sourceId }) => sourceId)).toEqual(['selected'])
  } finally { database.close() }
})

test('empty selection never retrieves passages', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-empty-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    const retriever = createRetriever(database, { embed: async () => [Array(768).fill(0)] })
    await expect(retriever.retrieve({ notebookId: 'n1', sourceIds: [], query: 'anything', limit: 5 })).resolves.toEqual([])
  } finally { database.close() }
})

test('Notebook-only passages can only be retrieved in their own Notebook', async () => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-notebook-only-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('owner', 'Owner', 'now', 'now')")
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('other', 'Other', 'now', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created, notebook_only) VALUES ('private', 'private-hash', 'private.pdf', 'private.pdf', 'pdf', 'private', 'ready', 'now', 1)")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('owner', 'private')")
    database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('private-passage', 'private', 'page', 1, 'private result')")
    const retriever = createRetriever(database, { embed: async texts => texts.map(() => Array(768).fill(0)) })

    await expect(retriever.retrieve({ notebookId: 'owner', sourceIds: ['private'], query: 'private result', limit: 5 })).resolves.toMatchObject([{ sourceId: 'private', text: 'private result' }])
    await expect(retriever.retrieve({ notebookId: 'other', sourceIds: ['private'], query: 'private result', limit: 5 })).resolves.toEqual([])
  } finally { database.close() }
})

test.each([
  'How accurate was the classifier?',
  'What is the "classifier" result?',
  'What are the results of 1D-CNN?',
  'classifier: accuracy',
  'How accurate was the classifier (results)?',
  'classifier* accuracy',
  'classifier AND OR NOT NEAR',
  'NEAR(classifier accuracy)',
  'unmatchedterm classifier',
  'résultats 研究?',
  'a I b classifier',
])('retrieves lexical matches for a natural question without interpreting FTS syntax: %s', async query => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-question-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('n1', 'Notebook', 'now', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('selected', 'selected', 'selected.pdf', 'selected.pdf', 'pdf', 'selected', 'ready', 'now')")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('n1', 'selected')")
    const text = 'classifier 1D CNN résultats 研究'
    database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('evidence', 'selected', 'page', 1, ?)", text)
    database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('stop-words', 'selected', 'page', 2, 'the how was what is are of and or not a i b')")
    // Leave vectors unindexed so only the FTS leg can find the evidence.
    const retriever = createRetriever(database, { embed: async () => [Array(768).fill(0)] })

    const results = await retriever.retrieve({ notebookId: 'n1', sourceIds: ['selected'], query, limit: 5 })

    expect(results).toEqual([{ sourceId: 'selected', location: { type: 'page', number: 1 }, text }])
  } finally { database.close() }
})

test.each([
  '? " : (-) *',
  'THE and OR not how was',
  'a I b 7 𐐀',
])('uses vectors alone when no searchable word tokens remain: %s', async query => {
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-vector-only-'))
  directories.push(root)
  const database = openDatabase(join(root, 'citadex.db'))
  try {
    database.run("INSERT INTO notebooks (id, title, created, last_activity) VALUES ('n1', 'Notebook', 'now', 'now')")
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('selected', 'selected', 'selected.pdf', 'selected.pdf', 'pdf', 'selected', 'ready', 'now')")
    database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES ('n1', 'selected')")
    database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('stop-words', 'selected', 'page', 1, 'the and or not how was a i b 7 𐐀')")
    database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('evidence', 'selected', 'page', 2, 'Vector evidence')")
    const retriever = createRetriever(database, {
      embed: async (texts, kind) => {
        if (kind === 'query') expect(texts).toEqual([query])
        return texts.map(text => Array.from({ length: 768 }, (_, i) => i === (kind === 'query' || text === 'Vector evidence' ? 1 : 0) ? 1 : 0))
      },
    })
    await retriever.indexSource('selected')

    const results = await retriever.retrieve({ notebookId: 'n1', sourceIds: ['selected'], query, limit: 1 })

    expect(results).toEqual([{ sourceId: 'selected', location: { type: 'page', number: 2 }, text: 'Vector evidence' }])
  } finally { database.close() }
})
