import { useEffect, useId, useState } from 'react'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import type { Artifact, Source, SourceImportOutcome, VideoDefaults, Voice } from '../../shared/citadex'
import { Alert, Button, Checkbox, Dialog, SegmentedControl, Select, SourceRow, TextField, VoicePicker, useToast } from './components'
import { useVoicePreview } from './useVoicePreview'

/** A deck chosen for Slides to video: a deck Source (PDF or PPTX) or a Slides Artifact. */
export type VideoDeckChoice = { kind: 'source' | 'artifact'; id: string }
type VideoSheetProps = {
  notebookId: string; sources: Source[]; onClose: () => void; onRetrySource: (sourceId: string) => void
  /** Imports files into the Notebook (Notebook only or to the Library) and returns the outcomes. */
  onImport: (paths: string[], notebookOnly: boolean) => Promise<SourceImportOutcome[]>
  /** Opens the sheet in "Explain a slide deck" mode with this deck chosen (Make video). */
  initialDeck?: VideoDeckChoice
  /** The Slides Artifact named by `initialDeck`, so it can be listed and chosen. */
  deckArtifact?: Artifact
}

const SLIDES_PER_MINUTE_LIMIT = 4
const deckValue = (choice: VideoDeckChoice) => `${choice.kind}:${choice.id}`
const deckExtension = /\.(pdf|pptx)$/i

const lengthOptions = ['3', '5', '10', '15', '25', 'Custom']
const lengthError = 'Enter 1 to 60 minutes'
const validLength = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 60

export function VideoSheet({ notebookId, sources, onClose, onRetrySource, onImport, initialDeck, deckArtifact }: VideoSheetProps) {
  const [mode, setMode] = useState<'sources' | 'deck'>(initialDeck ? 'deck' : 'sources')
  const [deckChoice, setDeckChoice] = useState(initialDeck ? deckValue(initialDeck) : '')
  const [notebookOnly, setNotebookOnly] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploaded, setUploaded] = useState<Source[]>([])
  const [artifactSlides, setArtifactSlides] = useState<{ id: string; count: number }>()
  const [defaults, setDefaults] = useState<VideoDefaults>()
  const [voices, setVoices] = useState<Voice[]>([])
  const [themes, setThemes] = useState<ArtifactTheme[]>([])
  const [styles, setStyles] = useState<IllustrationStyle[]>([])
  const [themeId, setThemeId] = useState('')
  const [defaultThemeId, setDefaultThemeId] = useState('')
  const [styleId, setStyleId] = useState('')
  const [lengthChoice, setLengthChoice] = useState('10')
  const [customLength, setCustomLength] = useState('10')
  const [format, setFormat] = useState<VideoDefaults['format']>('16:9')
  const [presenterVoiceId, setPresenterVoiceId] = useState('')
  const [teachingStyle, setTeachingStyle] = useState<VideoDefaults['teachingStyle']>('Standard')
  const [showCitations, setShowCitations] = useState(false)
  const [showLaser, setShowLaser] = useState(true)
  const [focus, setFocus] = useState('')
  const [instructions, setInstructions] = useState('')
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [illustrationAvailable, setIllustrationAvailable] = useState(true)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const preview = useVoicePreview()
  const { showToast } = useToast()
  const allSources = [...sources, ...uploaded.filter(item => !sources.some(source => source.id === item.id))]
  const deckMode = mode === 'deck'
  const deckSources = allSources.filter(source => source.type === 'pdf' || source.type === 'pptx')
  const [chosenKind, chosenId] = deckChoice.split(/:(.*)/s) as ['source' | 'artifact' | '', string]
  const deckSource = chosenKind === 'source' ? deckSources.find(source => source.id === chosenId) : undefined
  const deckIsArtifact = chosenKind === 'artifact' && chosenId === deckArtifact?.id
  const artifactDeck = deckMode && deckIsArtifact
  const deckReading = deckSource !== undefined && deckSource.state !== 'ready'
  const deckReady = deckIsArtifact || deckSource?.state === 'ready'
  const sourceIds = allSources.filter(source => source.state === 'ready' && selectedSources.includes(source.id) && !(deckMode && source.id === deckSource?.id)).map(source => source.id)
  const custom = lengthChoice === 'Custom'
  const lengthInvalid = custom && !validLength(customLength)
  const lengthMinutes = custom ? Number(customLength) : Number(lengthChoice)
  const deckSlides = deckIsArtifact ? (artifactSlides?.id === chosenId ? artifactSlides.count : undefined) : deckSource?.pageCount
  const tooManySlides = deckMode && !lengthInvalid && deckSlides !== undefined && deckSlides > SLIDES_PER_MINUTE_LIMIT * lengthMinutes
  const secondsEach = deckSlides ? Math.round(lengthMinutes * 60 / deckSlides) : 0
  const deckHintId = useId()
  const readingProgress = deckSource?.progress && deckSource.progress.total > 0 ? Math.round(deckSource.progress.current / deckSource.progress.total * 100) : undefined
  const deckHint = deckReading ? `Reading this deck${readingProgress === undefined ? '\u2026' : ` \u00b7 ${readingProgress}%`}` : undefined
  // The first unmet condition, shown as the Tooltip on Generate now. Nothing is claimed while the defaults are still loading.
  const generateReason = loading ? undefined
    : deckMode && !deckReady && !deckReading ? 'Choose a deck'
    : deckMode && deckReading ? 'Reading this deck'
    : !deckMode && !sourceIds.length ? 'Choose at least one Source'
    : !presenterVoiceId ? 'Choose a Presenter'
    : lengthInvalid ? lengthError : undefined

  useEffect(() => {
    if (!deckIsArtifact) return
    let active = true
    void window.citadex.artifacts.getSlides(chosenId).then(artifact => { if (active) setArtifactSlides({ id: chosenId, count: artifact.deck.slides.length }) }).catch(() => {})
    return () => { active = false }
  }, [deckIsArtifact, chosenId])

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.workspace.studioSourceSelection(notebookId), window.citadex.settings.videoDefaults(), window.citadex.settings.slidesDefaults(), window.citadex.voices.list(), window.citadex.artifactThemes.list(), window.citadex.artifactThemes.getDefault(), window.citadex.artifactThemes.listStyles(), window.citadex.setup.illustrationModelsAvailable()]).then(([selection, videoDefaults, slidesDefaults, voiceList, availableThemes, defaultTheme, availableStyles, hasIllustrationModel]) => {
      if (!active) return
      setSelectedSources(selection)
      setDefaults(videoDefaults)
      setLengthChoice(lengthOptions.includes(String(videoDefaults.lengthMinutes)) && videoDefaults.lengthMinutes !== 0 ? String(videoDefaults.lengthMinutes) : 'Custom')
      setCustomLength(String(videoDefaults.lengthMinutes))
      setFormat(videoDefaults.format)
      setTeachingStyle(videoDefaults.teachingStyle)
      setPresenterVoiceId(videoDefaults.presenterVoiceId)
      setInstructions(slidesDefaults.instructions)
      setVoices(voiceList)
      setThemes(availableThemes)
      setThemeId(defaultTheme.id)
      setDefaultThemeId(defaultTheme.id)
      setStyles(availableStyles)
      setStyleId(defaultTheme.defaultIllustrationStyle)
      setIllustrationAvailable(hasIllustrationModel)
      setLoading(false)
    }).catch(() => {
      if (active) { setLoading(false); showToast({ message: 'Could not load Video settings. Close and open the Sheet to try again.', tone: 'danger' }) }
    })
    return () => { active = false }
  }, [notebookId, showToast])

  async function changeSourceSelection(sourceId: string, checked: boolean) {
    const next = checked ? [...selectedSources, sourceId] : selectedSources.filter(id => id !== sourceId)
    setSelectedSources(next)
    await window.citadex.workspace.setStudioSourceSelection(notebookId, next)
  }

  async function upload() {
    setUploading(true)
    try {
      const paths = (await window.citadex.library.browseFiles()).filter(path => deckExtension.test(path))
      if (!paths.length) return
      const outcomes = await onImport(paths, notebookOnly)
      const added = outcomes.find(outcome => outcome.source)?.source
      if (added) { setUploaded(items => [...items.filter(item => item.id !== added.id), added]); setDeckChoice(deckValue({ kind: 'source', id: added.id })) }
      else showToast({ message: outcomes[0]?.reason ?? 'Could not add this deck. Try again.', tone: 'danger' })
    } catch { showToast({ message: 'Could not add this deck. Try again.', tone: 'danger' }) }
    finally { setUploading(false) }
  }

  async function generate() {
    if (deckMode) {
      if (!deckReady || !defaults || !presenterVoiceId || lengthInvalid) return
      setStarting(true)
      try {
        const choices = { lengthMinutes, format, teachingStyle, presenterVoiceId, showCitations, showLaser }
        if (deckIsArtifact) await window.citadex.jobs.startDeckVideo(notebookId, { slidesArtifactId: chosenId, ...choices })
        else await window.citadex.jobs.startSlidesVideo(notebookId, { deckSourceId: chosenId, sourceIds, ...(focus.trim() ? { focus: focus.trim() } : {}), ...choices })
        onClose()
      } catch { showToast({ message: 'Could not start Video. Try again.', tone: 'danger' }) }
      finally { setStarting(false) }
      return
    }
    if (!sourceIds.length || !defaults || !themeId || !styleId || !presenterVoiceId || lengthInvalid) return
    setStarting(true)
    try {
      await window.citadex.jobs.startVideo(notebookId, { sourceIds, ...(focus.trim() ? { focus: focus.trim() } : {}), slideInstructions: instructions, themeId, illustrationStyleId: styleId, lengthMinutes, format, teachingStyle, presenterVoiceId, showCitations, showLaser })
      onClose()
    } catch { showToast({ message: 'Could not start Video. Try again.', tone: 'danger' }) }
    finally { setStarting(false) }
  }

  const themeOptions = themes.map(theme => ({ value: theme.id, label: `${theme.name}${theme.id === defaultThemeId ? ' (Default)' : ''}` }))
  const deckOptions = [
    ...(deckArtifact ? [{ value: deckValue({ kind: 'artifact', id: deckArtifact.id }), label: deckArtifact.title }] : []),
    ...deckSources.map(source => ({ value: deckValue({ kind: 'source', id: source.id }), label: source.title })),
  ]
  const styleOptions = styles.map(style => ({ value: style.id, label: style.name }))

  return <Dialog size="lg" open title="Video" icon="video" color="berry" area="video-sheet" onClose={() => { preview.stop(); onClose() }} footer={<Button variant="primary" size="md" disabledReason={generateReason} disabled={loading || starting || Boolean(generateReason) || (!deckMode && (!themeId || !styleId))} loading={starting} onClick={() => void generate()}>Generate now</Button>}>
    <SegmentedControl label="Video from" value={mode} onChange={value => setMode(value as 'sources' | 'deck')} options={[{ value: 'sources', label: 'From Sources' }, { value: 'deck', label: 'Explain a slide deck' }]} />
    {deckMode && <>
      <div className="flex flex-col gap-field-label-gap">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Select label="Slide deck" placeholder="Choose a deck" aria-describedby={deckHint ? deckHintId : undefined} options={deckOptions} value={deckChoice} onChange={event => setDeckChoice(event.target.value)} /></div>
          <Button variant="tonal" size="sm" icon="upload" loading={uploading} onClick={() => void upload()}>Upload a deck</Button>
        </div>
        {deckHint && <p id={deckHintId} className="m-0 text-meta text-ink-subtle">{deckHint}</p>}
      </div>
      <Checkbox className="-mx-3" checked={notebookOnly} onChange={setNotebookOnly}>Keep in this Notebook only (don't add to the Library)</Checkbox>
    </>}
    <SegmentedControl label="Length" value={lengthChoice} onChange={setLengthChoice} options={lengthOptions.map(value => ({ value, label: value === 'Custom' ? value : `${value} min` }))} />
    {custom && <TextField label="Length in minutes" type="number" min={1} max={60} step={1} value={customLength} error={lengthInvalid ? lengthError : undefined} onChange={event => setCustomLength(event.currentTarget.value)} />}
    {tooManySlides && deckSlides !== undefined && <Alert tone="warning" title="Too many slides for this length">{deckSlides} slides in {lengthMinutes} minutes is about {secondsEach} seconds each. Choose a longer length.</Alert>}
    <SegmentedControl label="Format" value={format} onChange={value => setFormat(value as VideoDefaults['format'])} options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }]} />
    {!deckMode && <Select label="Artifact theme" options={themeOptions} value={themeId} onChange={event => { const next = event.target.value; setThemeId(next); setStyleId(themes.find(theme => theme.id === next)?.defaultIllustrationStyle ?? '') }} />}
    {!deckMode && <Select label="Illustration style" disabledReason={illustrationAvailable ? undefined : 'No Illustration model. Download it in Settings.'} options={styleOptions} value={styleId} onChange={event => setStyleId(event.target.value)} />}
    <VoicePicker label="Presenter" voices={voices} value={presenterVoiceId} onChange={setPresenterVoiceId} previewingId={preview.playing} onTogglePreview={id => {
      const voice = voices.find(item => item.id === id)
      if (voice) preview.toggle(id, voice.previewUrl)
    }} onClose={() => {}} />
    {preview.error && <Alert tone="danger" title="Preview failed">{preview.error}</Alert>}
    <SegmentedControl label="Teaching style" value={teachingStyle} onChange={value => setTeachingStyle(value as VideoDefaults['teachingStyle'])} options={['Simple', 'Standard', 'Expert'].map(value => ({ value, label: value }))} />
    <Checkbox checked={showCitations} onChange={setShowCitations}>Show citations in the video</Checkbox>
    <Checkbox checked={showLaser} onChange={setShowLaser}>Show the laser pointer</Checkbox>
    {!artifactDeck && <TextField label="Focus (optional)" recommendedLength={300} hint="What the video should focus on" placeholder="Compare the two methods" value={focus} onChange={event => setFocus(event.currentTarget.value)} />}
    {!deckMode && <TextField label="Slide instructions" multiline recommendedLength={300} hint="How slide text should read" placeholder="Short phrases, five bullets at most" value={instructions} onChange={event => setInstructions(event.currentTarget.value)} />}
    {!artifactDeck && <fieldset className="m-0 flex min-w-0 flex-col gap-dialog-gap border-0 p-0"><legend className="field-label mb-field-label-gap">Sources</legend><div className="-mx-3 flex flex-col">{allSources.filter(source => !(deckMode && source.id === deckSource?.id)).map(source => <SourceRow key={source.id} name={source.title} icon={source.type === 'pptx' ? 'slides' : source.type === 'xlsx' ? 'spreadsheet' : 'doc'} status={source.state} progress={source.progress} error={source.error ?? undefined} onRetry={() => onRetrySource(source.id)} checked={selectedSources.includes(source.id)} disabledReason={source.state === 'ready' ? undefined : 'Available when reading finishes'} onChange={checked => void changeSourceSelection(source.id, checked)} yourNote={source.yourNote} notebookOnly={source.notebookOnly} path={source.storedPath} changedOnDisk={source.changedOnDisk} missingOnDisk={source.missingOnDisk} />)}</div></fieldset>}
  </Dialog>
}
