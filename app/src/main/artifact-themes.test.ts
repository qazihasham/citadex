import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createArtifactThemes } from './artifact-themes'

const stores: Array<{ database: ReturnType<typeof openDatabase>; directory: string }> = []
afterEach(() => { for (const { database, directory } of stores.splice(0)) { database.close(); rmSync(directory, { recursive: true, force: true }) } })
function createStore() {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-themes-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  stores.push({ database, directory })
  return { database, directory, store: createArtifactThemes(database) }
}

test('first start lists the built-in Artifact themes and defaults to Paper', () => {
  const { store } = createStore()
  expect(store.listThemes().map(theme => theme.id)).toEqual([
    'paper', 'vivid', 'bold', 'calm', 'whiteboard', 'cozy', 'academic', 'night',
  ])
  expect(store.getDefaultTheme().id).toBe('paper')
})

test('theme updates enforce contrast and restore the shipped values', () => {
  const { store } = createStore()
  expect(() => store.updateTheme('paper', { tokens: { 'at-ink': '#777777' } })).toThrow(/contrast/i)
  const updated = store.updateTheme('paper', { name: 'Paper Custom' })
  expect(updated.name).toBe('Paper Custom')
  expect(store.restoreTheme('paper').name).toBe('Paper')
})

test('restoring built-in Illustration colours saves the shipped palette and keeps other theme edits', () => {
  const { database, store } = createStore()
  store.updateTheme('paper', { illustrationPalette: 'custom colours', description: 'Keep this description' })

  const restored = store.restoreIllustrationPalette('paper')

  expect(restored.illustrationPalette).toBe('warm off-white paper background, dark navy-grey ink, clear blue and coral red accents, small touches of green and amber')
  expect(restored.description).toBe('Keep this description')
  expect(createArtifactThemes(database).getTheme('paper')).toEqual(restored)
})

test.each(['builtin', 'user'])('restoring a user theme uses its %s parent’s current Illustration colours', parentKind => {
  const { store } = createStore()
  const parentId = parentKind === 'builtin' ? 'night' : store.createTheme('night', 'Parent theme').id
  const copied = store.createTheme(parentId, 'Copied theme')
  store.updateTheme(parentId, { illustrationPalette: 'updated parent colours' })
  store.updateTheme(copied.id, { illustrationPalette: 'child colours', description: 'Keep child edits' })

  const restored = store.restoreIllustrationPalette(copied.id)

  expect(restored.illustrationPalette).toBe('updated parent colours')
  expect(restored.description).toBe('Keep child edits')
  expect(store.getTheme(copied.id)).toEqual(restored)
})

test('restoring Illustration colours follows deleted parents back to the surviving ancestor and built-in', () => {
  const { database, store } = createStore()
  const ancestor = store.createTheme('night', 'Ancestor theme')
  const parent = store.createTheme(ancestor.id, 'Parent theme')
  const child = store.createTheme(parent.id, 'Child theme')
  store.updateTheme(child.id, { illustrationPalette: 'child colours' })
  store.updateTheme(ancestor.id, { illustrationPalette: 'current ancestor colours' })
  store.deleteTheme(parent.id)

  const reopened = createArtifactThemes(database)
  expect(reopened.restoreIllustrationPalette(child.id).illustrationPalette).toBe('current ancestor colours')

  reopened.deleteTheme(ancestor.id)
  reopened.updateTheme('night', { illustrationPalette: 'current Night colours' })
  const restored = createArtifactThemes(database).restoreIllustrationPalette(child.id)
  expect(restored.illustrationPalette).toBe('current Night colours')
  expect(reopened.getTheme(child.id)).toEqual(restored)
})

test('creating themes copies an existing theme and theme names are unique', () => {
  const { store } = createStore()
  const theme = store.createTheme('paper', 'My Theme')
  expect(theme.tokens).toEqual(store.getTheme('paper')!.tokens)
  expect(theme.id).not.toBe('paper')
  expect(() => store.createTheme('paper', 'my theme')).toThrow(/unique/i)
})

test('theme default, style CRUD, fallback and snapshots preserve Artifact copies', () => {
  const { store } = createStore()
  store.setDefaultTheme('night')
  expect(store.getDefaultTheme().id).toBe('night')
  const style = store.createStyle('vector', 'My Style')
  store.updateTheme('paper', { defaultIllustrationStyle: style.id })
  const snapshot = store.snapshot('paper', style.id)
  store.deleteStyle(style.id)
  expect(store.getTheme('paper')!.defaultIllustrationStyle).toBe('vector')
  expect(snapshot.style.id).toBe(style.id)
  expect(store.snapshot('paper').style.id).toBe('vector')
  expect(() => store.deleteTheme('paper')).toThrow(/built-in/i)
  const copiedTheme = store.createTheme('paper', 'Delete me')
  store.renameTheme(copiedTheme.id, 'Renamed Theme')
  expect(store.getTheme(copiedTheme.id)?.name).toBe('Renamed Theme')
  store.deleteTheme(copiedTheme.id)
  expect(store.getTheme(copiedTheme.id)).toBeNull()
})

test('Illustration styles can be edited, restored, copied, renamed and deleted', () => {
  const { store } = createStore()
  const edited = store.updateStyle('vector', { phrase: 'revised phrase' })
  expect(edited.phrase).toBe('revised phrase')
  expect(store.restoreStyle('vector').phrase).toBe('flat vector illustration, geometric shapes, limited palette')
  const copy = store.createStyle('vector', 'User Illustration')
  store.renameStyle(copy.id, 'Renamed Illustration')
  expect(store.getStyle(copy.id)?.name).toBe('Renamed Illustration')
  store.deleteStyle(copy.id)
  expect(store.getStyle(copy.id)).toBeNull()
  expect(() => store.deleteStyle('vector')).toThrow(/built-in/i)
})

test('shipped resources match their source files', () => {
  const markdown = readFileSync('../design-system/artifact-themes/tokens.json.md', 'utf8')
  const sourceThemes = JSON.parse(markdown.match(/```json\s*([\s\S]*?)```/)![1]!).themes
  expect(JSON.parse(readFileSync('resources/artifact-themes.json', 'utf8'))).toEqual(sourceThemes)
  const spike = JSON.parse(readFileSync('C:/Citadex/spike-work/m2/illustration-prompts.json', 'utf8'))
  expect(JSON.parse(readFileSync('resources/illustration-styles.json', 'utf8')))
    .toEqual(spike.styles.filter((style: { id: string }) => spike.finalStyles.includes(style.id)).map(({ id, phrase, sheet }: { id: string; phrase: string; sheet?: string }) => ({ id, phrase, ...(sheet ? { sheet } : {}) })))
})

test.each(['artifact-themes.json', 'illustration-styles.json'])('%s ships without a UTF-8 BOM', file => {
  const bytes = readFileSync(join('resources', file))
  expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf])
})

test('databases from the previous migration upgrade while retaining settings', () => {
  const { database, directory } = createStore()
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'before-upgrade', 'kept')
  database.run('DROP TABLE artifact_theme_settings')
  database.run('DROP TABLE illustration_styles')
  database.run('DROP TABLE artifact_themes')
  database.run('PRAGMA user_version = 30')
  database.close()
  stores.splice(stores.findIndex(item => item.database === database), 1)
  const upgraded = openDatabase(join(directory, 'citadex.db'))
  stores.push({ database: upgraded, directory })
  expect(upgraded.get('PRAGMA user_version')!.user_version).toBe(34)
  expect(upgraded.get('SELECT value FROM settings WHERE key = ?', 'before-upgrade')!.value).toBe('kept')
})
