import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppDatabase } from './database'
import type { ArtifactSnapshot, ArtifactTheme, IllustrationStyle, StyleSnapshot, ThemeSnapshot } from '../shared/artifact-themes'

type BuiltinTheme = Omit<ArtifactTheme, 'builtin'>
type BuiltinStyle = Omit<IllustrationStyle, 'builtin'>
export type ThemeChanges = Partial<Pick<ArtifactTheme, 'name' | 'description' | 'defaultIllustrationStyle' | 'illustrationPalette'>> & { tokens?: Record<string, string> }
export type StyleChanges = Partial<Pick<IllustrationStyle, 'name' | 'phrase' | 'sheet'>>

export interface ArtifactThemes {
  listThemes(): ArtifactTheme[]
  getTheme(id: string): ArtifactTheme | null
  updateTheme(id: string, changes: ThemeChanges): ArtifactTheme
  restoreTheme(id: string): ArtifactTheme
  restoreIllustrationPalette(themeId: string): ArtifactTheme
  createTheme(sourceId: string, name: string): ArtifactTheme
  renameTheme(id: string, name: string): ArtifactTheme
  deleteTheme(id: string): void
  getDefaultTheme(): ArtifactTheme
  setDefaultTheme(id: string): void
  listStyles(): IllustrationStyle[]
  getStyle(id: string): IllustrationStyle | null
  updateStyle(id: string, changes: StyleChanges): IllustrationStyle
  restoreStyle(id: string): IllustrationStyle
  createStyle(sourceId: string, name: string): IllustrationStyle
  renameStyle(id: string, name: string): IllustrationStyle
  deleteStyle(id: string): void
  snapshot(themeId: string, styleId?: string): ArtifactSnapshot
}

export function createArtifactThemes(database: AppDatabase, resourceDirectory = join(process.cwd(), 'resources')): ArtifactThemes {
  const builtinThemes = (JSON.parse(readFileSync(join(resourceDirectory, 'artifact-themes.json'), 'utf8')) as Array<Omit<BuiltinTheme, 'tokens'> & { tokens: Array<{ name: string; value: string }> }>)
    .map(item => ({ ...item, tokens: Object.fromEntries(item.tokens.map(token => [token.name, token.value])) })) as BuiltinTheme[]
  const builtinStyles = (JSON.parse(readFileSync(join(resourceDirectory, 'illustration-styles.json'), 'utf8')) as Array<Omit<BuiltinStyle, 'name'> & { name?: string }>).map(item => ({
    ...item,
    name: item.name ?? (item.id === 'soft-3d-clay' ? 'Soft 3D Clay' : item.id.split('-').map(part => part[0]!.toUpperCase() + part.slice(1)).join(' ')),
  })) as BuiltinStyle[]
  const seed = () => database.transaction(() => {
    if (!database.get('SELECT 1 FROM artifact_themes LIMIT 1')) {
      for (const theme of builtinThemes) database.run('INSERT INTO artifact_themes (id, name, data, builtin, copied_from) VALUES (?, ?, ?, 1, NULL)', theme.id, theme.name, JSON.stringify(theme))
    }
    if (!database.get('SELECT 1 FROM illustration_styles LIMIT 1')) {
      for (const style of builtinStyles) database.run('INSERT INTO illustration_styles (id, name, phrase, sheet, builtin, copied_from) VALUES (?, ?, ?, ?, 1, NULL)', style.id, style.name, style.phrase, style.sheet ?? null)
    }
    database.run("INSERT OR IGNORE INTO artifact_theme_settings (key, value) VALUES ('default', 'paper')")
  })
  seed()

  const theme = (id: string): ArtifactTheme => {
    const row = database.get('SELECT data, builtin FROM artifact_themes WHERE id = ?', id)
    if (!row) throw new Error('Artifact theme not found')
    return { ...JSON.parse(String(row.data)), builtin: row.builtin === 1 } as ArtifactTheme
  }
  const style = (id: string): IllustrationStyle => {
    const row = database.get('SELECT id, name, phrase, sheet, builtin FROM illustration_styles WHERE id = ?', id)
    if (!row) throw new Error('Illustration style not found')
    return { id: String(row.id), name: String(row.name), phrase: String(row.phrase), sheet: row.sheet === null ? null : String(row.sheet), builtin: row.builtin === 1 }
  }
  const saveTheme = (item: ArtifactTheme) => database.run('UPDATE artifact_themes SET name = ?, data = ? WHERE id = ?', item.name, JSON.stringify(item), item.id)
  const themeBuiltin = (id: string) => builtinThemes.find(item => item.id === id)
  const styleBuiltin = (id: string) => builtinStyles.find(item => item.id === id)
  const assertName = (name: string, table: 'artifact_themes' | 'illustration_styles', except?: string) => {
    if (typeof name !== 'string' || !name.trim()) throw new TypeError('Name must not be empty')
    if (database.get(`SELECT 1 FROM ${table} WHERE lower(name) = lower(?) AND id <> ?`, name.trim(), except ?? '')) throw new Error('Name must be unique')
  }
  return {
    listThemes: () => database.all('SELECT data, builtin FROM artifact_themes ORDER BY rowid').map(row => ({ ...JSON.parse(String(row.data)), builtin: row.builtin === 1 }) as ArtifactTheme),
    getTheme: id => database.get('SELECT 1 FROM artifact_themes WHERE id = ?', id) ? theme(id) : null,
    updateTheme(id, changes) {
      const current = theme(id)
      if (changes.name !== undefined) { assertName(changes.name, 'artifact_themes', id); current.name = changes.name.trim() }
      if (changes.description !== undefined) current.description = changes.description
      if (changes.defaultIllustrationStyle !== undefined) { style(changes.defaultIllustrationStyle); current.defaultIllustrationStyle = changes.defaultIllustrationStyle }
      if (changes.illustrationPalette !== undefined) current.illustrationPalette = changes.illustrationPalette
      if (changes.tokens) current.tokens = { ...current.tokens, ...changes.tokens }
      const colors = Object.fromEntries(Object.entries(current.tokens).map(([key, value]) => [key.replace(/^at-/, ''), value]))
      const paper = colors.paper
      if (!paper || contrast(colors.ink, paper) < 4.5 || contrast(colors.accent, paper) < 3 || contrast(colors['accent-2'], paper) < 3) throw new Error('Artifact theme text contrast is too low')
      saveTheme(current)
      return current
    },
    restoreTheme(id) {
      const original = themeBuiltin(id)
      if (!original) throw new Error('Only built-in Artifact themes can be restored')
      const restored = { ...structuredClone(original), builtin: true }
      saveTheme(restored)
      return restored
    },
    restoreIllustrationPalette(themeId) {
      const current = theme(themeId)
      const row = database.get('SELECT copied_from FROM artifact_themes WHERE id = ?', themeId)
      const parentId = typeof row?.copied_from === 'string' ? row.copied_from : undefined
      const original = themeBuiltin(themeId) ?? (parentId ? this.getTheme(parentId) : null)
      if (!original) throw new Error('Artifact theme palette source not found')
      const restored = { ...current, illustrationPalette: original.illustrationPalette }
      saveTheme(restored)
      return restored
    },
    createTheme(sourceId, name) {
      const source = theme(sourceId)
      assertName(name, 'artifact_themes')
      const created = { ...structuredClone(source), id: randomUUID(), name: name.trim(), builtin: false }
      database.run('INSERT INTO artifact_themes (id, name, data, builtin, copied_from) VALUES (?, ?, ?, 0, ?)', created.id, created.name, JSON.stringify(created), sourceId)
      return created
    },
    renameTheme(id, name) { return this.updateTheme(id, { name }) },
    deleteTheme(id) {
      const item = theme(id)
      if (item.builtin) throw new Error('Built-in Artifact themes cannot be deleted')
      database.transaction(() => {
        if (this.getDefaultTheme().id === id) this.setDefaultTheme('paper')
        // Keep descendants linked to a surviving palette source when this row goes away.
        database.run('UPDATE artifact_themes SET copied_from = (SELECT copied_from FROM artifact_themes WHERE id = ?) WHERE copied_from = ?', id, id)
        database.run('DELETE FROM artifact_themes WHERE id = ?', id)
      })
    },
    getDefaultTheme() { return theme(String(database.get("SELECT value FROM artifact_theme_settings WHERE key = 'default'")?.value ?? 'paper')) },
    setDefaultTheme(id) { theme(id); database.run("UPDATE artifact_theme_settings SET value = ? WHERE key = 'default'", id) },
    listStyles: () => database.all('SELECT id FROM illustration_styles ORDER BY rowid').map(row => style(String(row.id))),
    getStyle: id => database.get('SELECT 1 FROM illustration_styles WHERE id = ?', id) ? style(id) : null,
    updateStyle(id, changes) {
      const current = style(id)
      if (changes.name !== undefined) { assertName(changes.name, 'illustration_styles', id); current.name = changes.name.trim() }
      if (changes.phrase !== undefined) current.phrase = changes.phrase
      if (changes.sheet !== undefined) current.sheet = changes.sheet
      database.run('UPDATE illustration_styles SET name = ?, phrase = ?, sheet = ? WHERE id = ?', current.name, current.phrase, current.sheet, id)
      return current
    },
    restoreStyle(id) {
      const original = styleBuiltin(id)
      if (!original) throw new Error('Only built-in Illustration styles can be restored')
      database.run('UPDATE illustration_styles SET name = ?, phrase = ?, sheet = ? WHERE id = ?', original.name, original.phrase, original.sheet, id)
      return style(id)
    },
    createStyle(sourceId, name) {
      const source = style(sourceId)
      assertName(name, 'illustration_styles')
      const created = { ...source, id: randomUUID(), name: name.trim(), builtin: false }
      database.run('INSERT INTO illustration_styles (id, name, phrase, sheet, builtin, copied_from) VALUES (?, ?, ?, ?, 0, ?)', created.id, created.name, created.phrase, created.sheet, sourceId)
      return created
    },
    renameStyle(id, name) { return this.updateStyle(id, { name }) },
    deleteStyle(id) {
      const item = style(id)
      if (item.builtin) throw new Error('Built-in Illustration styles cannot be deleted')
      database.transaction(() => {
        for (const current of this.listThemes()) if (current.defaultIllustrationStyle === id) {
          const row = database.get('SELECT copied_from FROM artifact_themes WHERE id = ?', current.id)
          const parentId = row?.copied_from === null ? undefined : String(row?.copied_from ?? '')
          const parent = parentId ? this.getTheme(parentId) : null
          const fallback = themeBuiltin(current.id)?.defaultIllustrationStyle ?? parent?.defaultIllustrationStyle ?? 'vector'
          const updated = { ...current, defaultIllustrationStyle: fallback }
          saveTheme(updated)
        }
        database.run('DELETE FROM illustration_styles WHERE id = ?', id)
      })
    },
    snapshot(themeId, styleId) {
      const selectedTheme = theme(themeId)
      const selectedStyle = style(styleId ?? selectedTheme.defaultIllustrationStyle)
      const themeCopy: ThemeSnapshot = structuredClone({ id: selectedTheme.id, name: selectedTheme.name, tokens: selectedTheme.tokens, illustrationStyle: selectedStyle.id, illustrationPalette: selectedTheme.illustrationPalette })
      const styleCopy: StyleSnapshot = structuredClone({ id: selectedStyle.id, name: selectedStyle.name, phrase: selectedStyle.phrase, sheet: selectedStyle.sheet })
      return { theme: themeCopy, style: styleCopy }
    },
  }
}

function contrast(foreground: string | undefined, background: string): number {
  const luminance = (color: string | undefined) => {
    if (!color || !/^#[\da-f]{6}$/i.test(color)) return -1
    const channels = color.slice(1).match(/.{2}/g)!.map(channel => parseInt(channel, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
  }
  const a = luminance(foreground)
  const b = luminance(background)
  if (a < 0 || b < 0) return 0
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
