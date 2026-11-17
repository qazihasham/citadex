import { useEffect, useState } from 'react'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import type { SlidesDefaults, Source } from '../../shared/citadex'
import type { SlidesInput } from '../../shared/slides'
import { Button, Dialog, SegmentedControl, Select, SourceRow, TextField, useToast } from './components'

type SlidesSheetProps = { notebookId: string; sources: Source[]; onClose: () => void; onRetrySource: (sourceId: string) => void }

export function SlidesSheet({ notebookId, sources, onClose, onRetrySource }: SlidesSheetProps) {
  const [defaults, setDefaults] = useState<SlidesDefaults>()
  const [themes, setThemes] = useState<ArtifactTheme[]>([])
  const [styles, setStyles] = useState<IllustrationStyle[]>([])
  const [themeId, setThemeId] = useState('')
  const [defaultThemeId, setDefaultThemeId] = useState('')
  const [styleId, setStyleId] = useState('')
  const [slideCount, setSlideCount] = useState<SlidesInput['slideCount']>(12)
  const [focus, setFocus] = useState('')
  const [instructions, setInstructions] = useState('')
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [illustrationAvailable, setIllustrationAvailable] = useState(true)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const { showToast } = useToast()
  const sourceIds = sources.filter(source => source.state === 'ready' && selectedSources.includes(source.id)).map(source => source.id)
  const generateReason = !loading && !sourceIds.length ? 'Choose at least one Source' : undefined

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.workspace.studioSourceSelection(notebookId), window.citadex.settings.slidesDefaults(), window.citadex.artifactThemes.list(), window.citadex.artifactThemes.getDefault(), window.citadex.artifactThemes.listStyles(), window.citadex.setup.illustrationModelsAvailable()]).then(([selection, savedDefaults, availableThemes, defaultTheme, availableStyles, hasIllustrationModel]) => {
      if (!active) return
      setSelectedSources(selection)
      setDefaults(savedDefaults)
      setSlideCount(savedDefaults.slideCount)
      setInstructions(savedDefaults.instructions)
      setThemes(availableThemes)
      setThemeId(defaultTheme.id)
      setDefaultThemeId(defaultTheme.id)
      setStyles(availableStyles)
      setStyleId(defaultTheme.defaultIllustrationStyle)
      setIllustrationAvailable(hasIllustrationModel)
      setLoading(false)
    }).catch(() => {
      if (active) { setLoading(false); showToast({ message: 'Could not load Slides settings. Close and open the Sheet to try again.', tone: 'danger' }) }
    })
    return () => { active = false }
  }, [notebookId, showToast])

  async function changeSourceSelection(sourceId: string, checked: boolean) {
    const next = checked ? [...selectedSources, sourceId] : selectedSources.filter(id => id !== sourceId)
    setSelectedSources(next)
    await window.citadex.workspace.setStudioSourceSelection(notebookId, next)
  }

  async function generate() {
    if (!sourceIds.length || !defaults || !themeId || !styleId) return
    setStarting(true)
    try {
      await window.citadex.jobs.startSlides(notebookId, { sourceIds, slideCount, ...(focus.trim() ? { focus: focus.trim() } : {}), slideInstructions: instructions, themeId, illustrationStyleId: styleId })
      onClose()
    } catch { showToast({ message: 'Could not start Slides. Try again.', tone: 'danger' }) }
    finally { setStarting(false) }
  }

  const themeOptions = themes.map(theme => ({ value: theme.id, label: `${theme.name}${theme.id === defaultThemeId ? ' (Default)' : ''}` }))
  const styleOptions = styles.map(style => ({ value: style.id, label: style.name }))

  return <Dialog size="lg" open title="Slides" icon="slides" color="teal" area="slides-sheet" onClose={onClose} footer={<Button variant="primary" size="md" disabledReason={generateReason} disabled={loading || starting || Boolean(generateReason) || !themeId || !styleId} loading={starting} onClick={() => void generate()}>Generate now</Button>}>
    <SegmentedControl label="Slide count" options={[{ value: '8', label: 'About 8' }, { value: '12', label: 'About 12' }, { value: '20', label: 'About 20' }]} value={String(slideCount)} onChange={value => setSlideCount(Number(value) as SlidesInput['slideCount'])} />
    <Select label="Artifact theme" options={themeOptions} value={themeId} onChange={event => { const next = event.target.value; setThemeId(next); setStyleId(themes.find(theme => theme.id === next)?.defaultIllustrationStyle ?? '') }} />
    <Select label="Illustration style" disabledReason={illustrationAvailable ? undefined : 'No Illustration model. Download it in Settings.'} options={styleOptions} value={styleId} onChange={event => setStyleId(event.target.value)} />
    <TextField label="Focus (optional)" recommendedLength={300} hint="What the deck should focus on" placeholder="Compare the two methods" value={focus} onChange={event => setFocus(event.currentTarget.value)} />
    <TextField label="Slide instructions" multiline recommendedLength={300} hint="How slide text should read" placeholder="Short phrases, five bullets at most" value={instructions} onChange={event => setInstructions(event.currentTarget.value)} />
    <fieldset className="m-0 flex min-w-0 flex-col gap-dialog-gap border-0 p-0"><legend className="field-label mb-field-label-gap">Sources</legend><div className="-mx-3 flex flex-col">{sources.map(source => <SourceRow key={source.id} name={source.title} icon={source.type === 'pptx' ? 'slides' : source.type === 'xlsx' ? 'spreadsheet' : 'doc'} status={source.state} progress={source.progress} error={source.error ?? undefined} onRetry={() => onRetrySource(source.id)} checked={selectedSources.includes(source.id)} disabledReason={source.state === 'ready' ? undefined : 'Available when reading finishes'} onChange={checked => void changeSourceSelection(source.id, checked)} yourNote={source.yourNote} notebookOnly={source.notebookOnly} path={source.storedPath} changedOnDisk={source.changedOnDisk} missingOnDisk={source.missingOnDisk} />)}</div></fieldset>
  </Dialog>
}
