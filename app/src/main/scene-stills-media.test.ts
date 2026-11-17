import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { resolveStillsFigureFiles } from './scene-stills-media'
import { jobStageDirectoryName } from './job-stage-paths'
import type { Deck } from '../shared/deck'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })

function setup() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-stills-media-'))
  const databasePath = join(directory, 'test.db')
  const database = openDatabase(databasePath)
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  database.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source', 'hash', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
  const imagePath = join(directory, 'Library', 'source', 'figure with spaces.png')
  mkdirSync(join(directory, 'Library', 'source'), { recursive: true })
  writeFileSync(imagePath, Buffer.alloc(1024 * 1024))
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('figure-1', 'source', 2, 'Figure 1.', ?)", imagePath)
  const deck: Deck = { id: 'deck', title: 'Findings', theme: { tokens: {} }, style: {}, slides: [{ layout: 'Text and picture', title: 'Findings', bullets: [], citations: [], notes: '',
    picture: { kind: 'source-figure', src: 'citadex-media://figures/figure-1', alt: 'Study figure', credit: 'Figure 1 · Okafor & Lind', reason: 'Shows the trial design.' } }] }
  return { directory, database, databasePath, imagePath, deck }
}

test('resolves stills figure URLs through the catalogue to file URLs without embedding image bytes', () => {
  const { databasePath, imagePath, deck } = setup()
  const original = JSON.stringify(deck)
  const files = resolveStillsFigureFiles(databasePath, deck)
  expect(files).toEqual({ 'citadex-media://figures/figure-1': pathToFileURL(imagePath).href })
  expect(JSON.stringify(files).length).toBeLessThan(512)
  expect(JSON.stringify(deck)).toBe(original)
})

test('resolves Illustration stills from the Job piece stage directory', () => {
  const { directory, databasePath } = setup()
  const jobId = '5c60b26c-40a8-4c9f-b83f-6cd17ffd7693'
  const stageDirectory = jobStageDirectoryName(4, 'illustrations')
  expect(stageDirectory).toBe('05-illustrations')
  const imagePath = join(directory, 'Jobs', jobId, stageDirectory, 'illustration-1-1.png')
  mkdirSync(join(directory, 'Jobs', jobId, stageDirectory), { recursive: true })
  writeFileSync(imagePath, 'png')
  const url = `citadex-media://illustrations/${jobId}/illustration-1-1.png`
  const deck: Deck = { id: jobId, title: 'Findings', theme: { tokens: {} }, style: {}, slides: [{ layout: 'Full picture', title: '', bullets: [], citations: [], notes: '', picture: { kind: 'illustration', src: url, alt: 'A paper bridge' } }] }
  expect(resolveStillsFigureFiles(databasePath, deck)).toEqual({ [url]: pathToFileURL(imagePath).href })
})

test.each(['outside', 'missing', 'traversal'] as const)('rejects %s stills figures with the app protocol’s Library boundary', scenario => {
  const { directory, database, databasePath, deck } = setup()
  if (scenario === 'outside') {
    const outside = join(directory, 'outside.png')
    writeFileSync(outside, 'private')
    database.run("UPDATE source_figures SET image_path = ? WHERE id = 'figure-1'", outside)
  } else deck.slides[0].picture!.src = scenario === 'missing' ? 'citadex-media://figures/unknown' : 'citadex-media://figures/../figure-1'
  expect(() => resolveStillsFigureFiles(databasePath, deck)).toThrow('Cannot resolve Source figure for stills')
})

test('does not open a database for a deck without Source figures', () => {
  const { deck } = setup()
  delete deck.slides[0].picture
  expect(resolveStillsFigureFiles('not-a-database.db', deck)).toEqual({})
})

test('resolves Source page images of a Slides to video deck to file URLs without a catalogue lookup', () => {
  const { directory, databasePath, deck } = setup()
  const pageImage = join(directory, 'Jobs', 'job', 'pages', 'page 001.png')
  mkdirSync(join(directory, 'Jobs', 'job', 'pages'), { recursive: true })
  writeFileSync(pageImage, 'png')
  const pages: Deck = { ...deck, slides: [{ layout: 'SourcePage', title: 'Study · page 1', pageNumber: 1, image: pageImage, width: 10, height: 10, spans: [], imageOnly: true, bullets: [], citations: [], notes: '' }] }
  expect(resolveStillsFigureFiles(databasePath, pages)).toEqual({ [pageImage]: pathToFileURL(pageImage).href })
  const missing: Deck = { ...pages, slides: [{ ...pages.slides[0], image: join(directory, 'gone.png') } as Deck['slides'][number]] }
  expect(() => resolveStillsFigureFiles(databasePath, missing)).toThrow('Cannot resolve Source page image')
})

test('resolves Illustrations an Artifact saved as plain files, beside Source figures, without opening the Job folder', () => {
  const { directory, databasePath, imagePath, deck } = setup()
  const saved = join(directory, 'Artifacts', 'video', 'illustrations', 'illustration-0123456789abcdef.png')
  mkdirSync(join(directory, 'Artifacts', 'video', 'illustrations'), { recursive: true })
  writeFileSync(saved, 'png')
  const picture = { kind: 'illustration' as const, src: saved, alt: 'A paper bridge' }
  const mixed: Deck = { ...deck, slides: [...deck.slides, { layout: 'Picture grid', title: 'Grid', bullets: [], citations: [], notes: '', pictures: [{ picture, label: 'Bridge' }] } as Deck['slides'][number]] }
  expect(resolveStillsFigureFiles(databasePath, mixed)).toEqual({ 'citadex-media://figures/figure-1': pathToFileURL(imagePath).href, [saved]: pathToFileURL(saved).href })
  // Without a Source figure no database is opened.
  expect(resolveStillsFigureFiles('not-a-database.db', { ...deck, slides: [{ ...deck.slides[0], picture }] })).toEqual({ [saved]: pathToFileURL(saved).href })
  const missing = { ...picture, src: join(directory, 'gone.png') }
  expect(() => resolveStillsFigureFiles(databasePath, { ...deck, slides: [{ ...deck.slides[0], picture: missing }] })).toThrow('Cannot resolve Illustration for stills')
})
