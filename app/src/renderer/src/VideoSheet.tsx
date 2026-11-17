import { useEffect, useState } from 'react'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import type { Source, VideoDefaults, Voice } from '../../shared/citadex'
import { Button, Checkbox, Dialog, SegmentedControl, Select, SourceRow, TextField, VoicePicker, useToast } from './components'
import { useVoicePreview } from './useVoicePreview'

type VideoSheetProps = { notebookId: string; sources: Source[]; onClose: () => void; onRetrySource: (sourceId: string) => void }

const lengthOptions = ['3', '5', '10', '15', '25', 'Custom']
const lengthError = 'Enter 1 to 60 minutes'
const validLength = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 60

export function VideoSheet({ notebookId, sources, onClose, onRetrySource }: VideoSheetProps) {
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
  const [focus, setFocus] = useState('')
  const [instructions, setInstructions] = useState('')
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [illustrationAvailable, setIllustrationAvailable] = useState(true)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const preview = useVoicePreview()
  const { showToast } = useToast()
  const sourceIds = sources.filter(source => source.state === 'ready' && selectedSources.includes(source.id)).map(source => source.id)
  const custom = lengthChoice === 'Custom'
  const lengthInvalid = custom && !validLength(customLength)
  const lengthMinutes = custom ? Number(customLength) : Number(lengthChoice)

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

  async function generate() {
    if (!sourceIds.length || !defaults || !themeId || !styleId || !presenterVoiceId || lengthInvalid) return
    setStarting(true)
    try {
      await window.citadex.jobs.startVideo(notebookId, { sourceIds, ...(focus.trim() ? { focus: focus.trim() } : {}), slideInstructions: instructions, themeId, illustrationStyleId: styleId, lengthMinutes, format, teachingStyle, presenterVoiceId, showCitations })
      onClose()
    } catch { showToast({ message: 'Could not start Video. Try again.', tone: 'danger' }) }
    finally { setStarting(false) }
  }

  const themeOptions = themes.map(theme => ({ value: theme.id, label: `${theme.name}${theme.id === defaultThemeId ? ' (Default)' : ''}` }))
  const styleOptions = styles.map(style => ({ value: style.id, label: style.name }))

  return <Dialog size="lg" open title="Video" icon="video" color="berry" area="video-sheet" onClose={() => { preview.stop(); onClose() }} footer={<Button variant="primary" size="md" className="max-compact:w-full" disabled={loading || starting || !sourceIds.length || !themeId || !styleId || !presenterVoiceId || lengthInvalid} loading={starting} onClick={() => void generate()}>Generate now</Button>}>
    <SegmentedControl label="Length" value={lengthChoice} onChange={setLengthChoice} options={lengthOptions.map(value => ({ value, label: value === 'Custom' ? value : `${value} min` }))} />
    {custom && <TextField label="Length in minutes" type="number" min={1} max={60} step={1} value={customLength} error={lengthInvalid ? lengthError : undefined} onChange={event => setCustomLength(event.currentTarget.value)} />}
    <SegmentedControl label="Format" value={format} onChange={value => setFormat(value as VideoDefaults['format'])} options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }]} />
    <Select label="Artifact theme" options={themeOptions} value={themeId} onChange={event => { const next = event.target.value; setThemeId(next); setStyleId(themes.find(theme => theme.id === next)?.defaultIllustrationStyle ?? '') }} />
    <Select label="Illustration style" options={styleOptions} value={styleId} onChange={event => setStyleId(event.target.value)} />
    {!illustrationAvailable && <p className="m-0 text-meta text-ink-muted">This video will be made without Illustrations.</p>}
    <VoicePicker label="Presenter" voices={voices} value={presenterVoiceId} onChange={setPresenterVoiceId} previewingId={preview.playing} onTogglePreview={id => {
      const voice = voices.find(item => item.id === id)
      if (voice) preview.toggle(id, voice.previewUrl)
    }} onClose={() => {}} />
    {preview.error && <p className="m-0 text-meta text-danger" role="alert">{preview.error}</p>}
    <SegmentedControl label="Teaching style" value={teachingStyle} onChange={value => setTeachingStyle(value as VideoDefaults['teachingStyle'])} options={['Simple', 'Standard', 'Expert'].map(value => ({ value, label: value }))} />
    <Checkbox checked={showCitations} onChange={setShowCitations}>Show citations in the video</Checkbox>
    <TextField label="Focus (optional)" recommendedLength={300} placeholder="What should the video focus on?" value={focus} onChange={event => setFocus(event.currentTarget.value)} />
    <TextField label="Slide instructions" multiline recommendedLength={300} placeholder="How should slide text read?" value={instructions} onChange={event => setInstructions(event.currentTarget.value)} />
    <fieldset className="m-0 flex min-w-0 flex-col gap-dialog-gap border-0 p-0"><legend className="field-label mb-field-label-gap">Sources</legend><div className="-mx-3 flex flex-col">{sources.map(source => <SourceRow key={source.id} name={source.title} icon={source.type === 'pptx' ? 'slides' : source.type === 'xlsx' ? 'spreadsheet' : 'doc'} status={source.state} progress={source.progress} error={source.error ?? undefined} onRetry={() => onRetrySource(source.id)} checked={selectedSources.includes(source.id)} disabledReason={source.state === 'ready' ? undefined : 'Available when reading finishes'} onChange={checked => void changeSourceSelection(source.id, checked)} yourNote={source.yourNote} notebookOnly={source.notebookOnly} path={source.storedPath} changedOnDisk={source.changedOnDisk} missingOnDisk={source.missingOnDisk} />)}</div></fieldset>
  </Dialog>
}
