import { useEffect, useState } from 'react'
import type { VideoDefaults, Voice } from '../../shared/citadex'
import { SegmentedControl, TextField, VoicePicker } from './components'
import { useVoicePreview } from './useVoicePreview'

const lengthOptions = ['3', '5', '10', '15', '25', 'Custom']

export function SettingsVideo() {
  const [voices, setVoices] = useState<Voice[]>([])
  const [defaults, setDefaults] = useState<VideoDefaults>()
  const [customLength, setCustomLength] = useState('10')
  const [customMode, setCustomMode] = useState(false)
  const [lengthError, setLengthError] = useState<string>()
  const [error, setError] = useState<string>()
  const preview = useVoicePreview()

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.voices.list(), window.citadex.settings.videoDefaults()]).then(([voiceList, videoDefaults]) => {
      if (!active) return
      setVoices(voiceList)
      setDefaults(videoDefaults)
      setCustomLength(String(videoDefaults.lengthMinutes))
      setCustomMode(!lengthOptions.includes(String(videoDefaults.lengthMinutes)))
    }).catch(() => { if (active) setError('Could not load Video settings. Go Back and open Settings to try again.') })
    return () => { active = false }
  }, [])

  const save = async (key: string, value: string, update: (current: VideoDefaults) => VideoDefaults) => {
    if (!defaults) return
    setError(undefined)
    try {
      await window.citadex.settings.set(key, value)
      setDefaults(update(defaults))
    } catch { setError('Could not save Video settings. Try again.') }
  }
  const currentLength = defaults?.lengthMinutes ?? 10
  const lengthValue = customMode || (defaults !== undefined && !lengthOptions.includes(String(currentLength))) ? 'Custom' : String(currentLength)

  return <div className="flex min-w-0 flex-col gap-8">
    <section className="flex min-w-0 flex-col gap-6" aria-labelledby="video-defaults-title">
      <h2 className="cx-text-sheet-title m-0" id="video-defaults-title">Video</h2>
      {defaults && <>
        <VoicePicker label="Default Presenter" voices={voices} value={defaults.presenterVoiceId} onChange={id => void save('video.presenterVoiceId', id, current => ({ ...current, presenterVoiceId: id }))} previewingId={preview.playing} onTogglePreview={id => {
          const voice = voices.find(item => item.id === id)
          if (voice) preview.toggle(id, voice.previewUrl)
        }} onClose={() => {}} />
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="field-label text-ink">Length</legend>
          <SegmentedControl label="Length" labelHidden value={lengthValue} onChange={value => {
            setLengthError(undefined)
            setCustomMode(value === 'Custom')
            if (value !== 'Custom') {
              setCustomLength(value)
              void save('video.lengthMinutes', value, current => ({ ...current, lengthMinutes: Number(value) }))
            }
          }} options={lengthOptions.map(value => ({ value, label: value === 'Custom' ? value : `${value} min` }))} />
          {lengthValue === 'Custom' && <TextField label="Length in minutes" type="number" min={1} max={60} step={1} value={customLength} error={lengthError} onChange={event => setCustomLength(event.currentTarget.value)} onBlur={() => {
            if (!/^\d+$/.test(customLength) || Number(customLength) < 1 || Number(customLength) > 60) {
              setLengthError('Enter 1 to 60 minutes')
              return
            }
            setLengthError(undefined)
            setCustomMode(true)
            void save('video.lengthMinutes', customLength, current => ({ ...current, lengthMinutes: Number(customLength) }))
          }} />}
        </fieldset>
        <SegmentedControl label="Format" value={defaults.format} onChange={value => void save('video.format', value, current => ({ ...current, format: value as VideoDefaults['format'] }))} options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }]} />
        <SegmentedControl label="Teaching style" value={defaults.teachingStyle} onChange={value => void save('video.teachingStyle', value, current => ({ ...current, teachingStyle: value as VideoDefaults['teachingStyle'] }))} options={['Simple', 'Standard', 'Expert'].map(value => ({ value, label: value }))} />
      </>}
      {error && <p className="m-0 text-meta text-danger" role="alert">{error}</p>}
      {preview.error && <p className="m-0 text-meta text-danger" role="alert">{preview.error}</p>}
    </section>
  </div>
}
