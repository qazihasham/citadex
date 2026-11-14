import { useEffect, useMemo, useState } from 'react'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import builtinThemeData from '../../../resources/artifact-themes.json'
import { Button, CardGrid, ColorField, Dialog, FontPicker, Select, TextField, ThemeCard } from './components'
import type { ThemeCardAction, ThemeCardTheme } from './components'
import { ThemeSample } from './components/ThemeCard'

type DialogMode = 'new' | 'duplicate' | 'rename' | 'delete' | 'restore' | null
type ContrastError = { key: string; label: string; contrast: number; minimum: number }
type BuiltinThemeData = { id: string; defaultIllustrationStyle: string; illustrationPalette: string; tokens: Array<{ name: string; value: string }> }
const builtinThemes = builtinThemeData as BuiltinThemeData[]

const colourFields = [
  { key: 'at-paper', label: 'Background' },
  { key: 'at-ink', label: 'Ink' },
  { key: 'at-accent', label: 'Accent 1' },
  { key: 'at-accent-2', label: 'Accent 2' },
  { key: 'at-accent-3', label: 'Accent 3' },
  { key: 'at-accent-4', label: 'Accent 4' },
] as const

function contrast(foreground: string | undefined, background: string | undefined): number {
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

function contrastErrors(tokens: Record<string, string>): ContrastError[] {
  const rules = [
    { key: 'at-ink', label: 'Ink', minimum: 4.5 },
    { key: 'at-accent', label: 'Accent 1', minimum: 3 },
    { key: 'at-accent-2', label: 'Accent 2', minimum: 3 },
  ]
  return rules.flatMap(rule => {
    const ratio = contrast(tokens[rule.key], tokens['at-paper'])
    return ratio < rule.minimum ? [{ ...rule, contrast: ratio }] : []
  })
}

function familyName(value: string): string {
  return value.split(',')[0]?.trim().replace(/^['"]|['"]$/g, '') ?? value
}

function withFamily(value: string, family: string): string {
  const fallback = value.includes(',') ? value.slice(value.indexOf(',')).trim() : ', sans-serif'
  return `"${family}"${fallback.startsWith(',') ? fallback : `, ${fallback}`}`
}

export function SettingsArtifactThemes() {
  const [themes, setThemes] = useState<ArtifactTheme[]>([])
  const [styles, setStyles] = useState<IllustrationStyle[]>([])
  const [defaultId, setDefaultId] = useState<string>()
  const [selectedId, setSelectedId] = useState<string>()
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [error, setError] = useState<string>()
  const [validationErrors, setValidationErrors] = useState<ContrastError[]>([])
  const [dialog, setDialog] = useState<DialogMode>(null)
  const [actionThemeId, setActionThemeId] = useState<string>()
  const [sourceId, setSourceId] = useState('')
  const [name, setName] = useState('')
  const [working, setWorking] = useState(false)

  const selected = themes.find(theme => theme.id === selectedId)
  const actionTheme = themes.find(theme => theme.id === actionThemeId)
  const stylesById = useMemo(() => new Map(styles.map(style => [style.id, style])), [styles])

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.artifactThemes.list(), window.citadex.artifactThemes.listStyles(), window.citadex.artifactThemes.getDefault()])
      .then(([themeList, styleList, defaultTheme]) => {
        if (!active) return
        setThemes(themeList)
        setStyles(styleList)
        setDefaultId(defaultTheme.id)
        setSourceId(defaultTheme.id)
        setLoaded(true)
      })
      .catch(() => { if (active) { setLoadError('Could not load Artifact themes. Go Back and open Settings to try again.'); setLoaded(true) } })
    return () => { active = false }
  }, [])

  const refresh = async () => {
    const [themeList, defaultTheme] = await Promise.all([window.citadex.artifactThemes.list(), window.citadex.artifactThemes.getDefault()])
    setThemes(themeList)
    setDefaultId(defaultTheme.id)
  }

  const applyAction = (theme: ArtifactTheme, action: ThemeCardAction) => {
    setError(undefined)
    setActionThemeId(theme.id)
    if (action === 'edit') setSelectedId(theme.id)
    if (action === 'set-default') {
      void window.citadex.artifactThemes.setDefault(theme.id).then(() => setDefaultId(theme.id)).catch(() => setError('Could not set the default Artifact theme. Try again.'))
    }
    if (action === 'duplicate') {
      setSourceId(theme.id)
      setName(`Copy of ${theme.name}`)
      setDialog('duplicate')
    }
    if (action === 'rename') {
      setName(theme.name)
      setDialog('rename')
    }
    if (action === 'delete') setDialog('delete')
    if (action === 'restore-default') setDialog('restore')
  }

  const closeDialog = () => { if (!working) { setDialog(null); setError(undefined) } }

  const saveDialogAction = async () => {
    setError(undefined)
    if (!name.trim() && (dialog === 'new' || dialog === 'duplicate' || dialog === 'rename')) { setError('Enter a theme name'); return }
    setWorking(true)
    try {
      if (dialog === 'new' || dialog === 'duplicate') {
        const created = await window.citadex.artifactThemes.create(sourceId, name.trim())
        await refresh()
        setSelectedId(created.id)
      } else if (dialog === 'rename' && actionTheme) {
        await window.citadex.artifactThemes.rename(actionTheme.id, name.trim())
        await refresh()
      } else if (dialog === 'delete' && actionTheme) {
        await window.citadex.artifactThemes.delete(actionTheme.id)
        if (selectedId === actionTheme.id) setSelectedId(undefined)
        await refresh()
      } else if (dialog === 'restore' && actionTheme) {
        await window.citadex.artifactThemes.restore(actionTheme.id)
        await refresh()
      }
      setDialog(null)
    } catch (cause) {
      setError(cause instanceof Error && cause.message.includes('Name must not be empty') ? 'Enter a theme name' : cause instanceof Error && cause.message.includes('Name must be unique') ? 'A theme with that name already exists' : `Could not ${dialog === 'delete' ? 'delete' : dialog === 'restore' ? 'restore' : dialog === 'rename' ? 'rename' : 'create'} the Artifact theme. Try again.`)
    } finally { setWorking(false) }
  }

  const saveTheme = async (changes: Partial<ArtifactTheme>) => {
    if (!selected) return
    setError(undefined)
    try {
      const updated = await window.citadex.artifactThemes.update(selected.id, changes)
      setThemes(current => current.map(theme => theme.id === updated.id ? updated : theme))
      setValidationErrors([])
    } catch {
      setError('Could not save the Artifact theme. Try again.')
    }
  }

  const saveColor = (key: string, value: string) => {
    if (!selected) return
    const nextTokens = { ...selected.tokens, [key]: value }
    const failures = contrastErrors(nextTokens)
    setValidationErrors(failures)
    if (failures.length) return
    void saveTheme({ tokens: { [key]: value } })
  }

  const restoreIllustrationPalette = async () => {
    if (!selected) return
    setError(undefined)
    try {
      const updated = await window.citadex.artifactThemes.restoreIllustrationPalette(selected.id)
      setThemes(current => current.map(theme => theme.id === updated.id ? updated : theme))
    } catch {
      setError('Could not restore Illustration colours. Try again.')
    }
  }

  const selectedStyle = selected ? stylesById.get(selected.defaultIllustrationStyle) : undefined
  const cardTheme = (theme: ArtifactTheme): ThemeCardTheme => {
    const original = builtinThemes.find(builtin => builtin.id === theme.id)
    const originalTokens = original ? Object.fromEntries(original.tokens.map(token => [token.name, token.value])) : undefined
    const edited = Boolean(original && (theme.defaultIllustrationStyle !== original.defaultIllustrationStyle || theme.illustrationPalette !== original.illustrationPalette || Object.entries(originalTokens ?? {}).some(([key, value]) => theme.tokens[key] !== value)))
    return {
    id: theme.id, name: theme.name, tokens: theme.tokens, illustrationStyle: theme.defaultIllustrationStyle,
    illustrationPalette: theme.illustrationPalette, builtIn: theme.builtin, edited,
    isDefault: theme.id === defaultId,
    }
  }

  const dialogTitle = dialog === 'new' ? 'New theme' : dialog === 'duplicate' ? 'Duplicate theme' : dialog === 'rename' ? 'Rename theme' : dialog === 'delete' ? `Delete ${actionTheme?.name ?? 'theme'}?` : `Restore ${actionTheme?.name ?? 'theme'}?`
  const dialogButton = dialog === 'new' || dialog === 'duplicate' ? 'Create theme' : dialog === 'rename' ? 'Rename theme' : dialog === 'delete' ? 'Delete theme' : 'Restore default'

  return <section className="flex min-w-0 flex-col gap-6" aria-labelledby="artifact-themes-title" data-area="artifact-themes">
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-4">
      <h2 id="artifact-themes-title" className="cx-text-sheet-title m-0">Artifact themes</h2>
      <Button variant="tonal" disabled={!loaded || Boolean(loadError)} onClick={() => { setSourceId(defaultId ?? themes[0]?.id ?? ''); setName(''); setError(undefined); setDialog('new') }}>New theme</Button>
    </header>
    {loadError && <p role="alert" className="m-0 text-meta text-danger">{loadError}</p>}
    {error && !dialog && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}
    {!loaded && <p className="m-0 text-meta text-ink-subtle">Loading Artifact themes</p>}
    {loaded && !loadError && <CardGrid>
      {[...themes].sort((a, b) => {
        const defaultOrder = Number(b.id === defaultId) - Number(a.id === defaultId)
        if (defaultOrder) return defaultOrder
        if (a.builtin && b.builtin) return builtinThemes.findIndex(theme => theme.id === a.id) - builtinThemes.findIndex(theme => theme.id === b.id)
        if (a.builtin !== b.builtin) return a.builtin ? -1 : 1
        return a.name.localeCompare(b.name)
      }).map(theme => <ThemeCard key={theme.id} theme={cardTheme(theme)} illustrationStyleName={stylesById.get(theme.defaultIllustrationStyle)?.name ?? theme.defaultIllustrationStyle} onOpen={() => setSelectedId(theme.id)} onAction={action => applyAction(theme, action)} />)}
    </CardGrid>}
    {selected && <section className="flex min-w-0 flex-col gap-6" aria-labelledby="theme-editor-title">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
        <h3 id="theme-editor-title" className="m-0 text-panel-title font-semibold">Edit {selected.name}</h3>
        <Button variant="ghost" onClick={() => setSelectedId(undefined)}>Back to themes</Button>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-6 medium:grid-cols-2">
        <ThemeSample theme={{ id: selected.id, name: selected.name, tokens: selected.tokens }} className="w-full self-start" />
        <div className="grid min-w-0 grid-cols-1 gap-4 compact:grid-cols-2">
          {colourFields.map(field => <ColorField key={field.key} label={field.label} value={selected.tokens[field.key] ?? ''} error={validationErrors.find(item => item.key === field.key) ? `${field.label} needs more contrast with the background (${validationErrors.find(item => item.key === field.key)!.contrast.toFixed(1)}:1; at least ${validationErrors.find(item => item.key === field.key)!.minimum}:1)` : undefined} onChange={value => saveColor(field.key, value)} />)}
          <FontPicker label="Display font" value={familyName(selected.tokens['at-font-display'] ?? '')} originalFont={familyName(selected.tokens['at-font-display'] ?? '')} onChange={family => void saveTheme({ tokens: { 'at-font-display': withFamily(selected.tokens['at-font-display'] ?? '', family) } })} />
          <FontPicker label="Body font" value={familyName(selected.tokens['at-font-body'] ?? '')} originalFont={familyName(selected.tokens['at-font-body'] ?? '')} onChange={family => void saveTheme({ tokens: { 'at-font-body': withFamily(selected.tokens['at-font-body'] ?? '', family) } })} />
          <Select label="Default Illustration style" value={selected.defaultIllustrationStyle} options={styles.map(style => ({ value: style.id, label: style.name }))} onChange={event => void saveTheme({ defaultIllustrationStyle: event.currentTarget.value })} />
          <div className="flex min-w-0 items-end gap-2">
            <TextField className="min-w-0 flex-1" label="Illustration colours" value={selected.illustrationPalette} onChange={event => void saveTheme({ illustrationPalette: event.currentTarget.value })} />
            <Button variant="ghost" onClick={() => void restoreIllustrationPalette()}>Restore</Button>
          </div>
        </div>
      </div>
      {error && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}
      {selectedStyle && <span className="sr-only">Default Illustration style: {selectedStyle.name}</span>}
    </section>}
    <Dialog open={dialog !== null} alert={dialog === 'delete' || dialog === 'restore'} size="sm" title={dialogTitle} onClose={closeDialog} footer={<>
      <Button variant="ghost" disabled={working} onClick={closeDialog}>Cancel</Button>
      <Button variant={dialog === 'delete' ? 'danger' : 'primary'} loading={working} onClick={() => void saveDialogAction()}>{dialogButton}</Button>
    </>}>
      {(dialog === 'new' || dialog === 'duplicate') && <div className="flex flex-col gap-dialog-gap">
        <Select label="Copy from" value={sourceId} options={themes.map(theme => ({ value: theme.id, label: theme.name }))} onChange={event => setSourceId(event.currentTarget.value)} />
        <TextField data-autofocus label="Theme name" value={name} error={error} onChange={event => setName(event.currentTarget.value)} />
      </div>}
      {dialog === 'rename' && <TextField data-autofocus label="Theme name" value={name} error={error} onChange={event => setName(event.currentTarget.value)} />}
      {dialog === 'delete' && <><p className="m-0 text-body">Delete the Artifact theme “{actionTheme?.name}”? Artifacts already made keep their copy.</p>{error && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}</>}
      {dialog === 'restore' && <><p className="m-0 text-body">Restore {actionTheme?.name} to its default settings?</p>{error && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}</>}
    </Dialog>
  </section>
}
