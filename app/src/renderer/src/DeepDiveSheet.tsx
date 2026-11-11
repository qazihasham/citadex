import { useEffect, useId, useState } from 'react'
import type { DefaultLineUp, HostCount, HostCountOption, Role, Source, Voice } from '../../shared/citadex'
import { DEFAULT_DEEP_DIVE_MINUTES, DEEP_DIVE_MINUTES } from '../../shared/deep-dive'
import type { DeepDiveInput } from '../../shared/deep-dive'
import { lineUpFromDefault, resetHost, withHostCount, withHostRole, withHostVoice } from '../../shared/podcast-line-up'
import type { PodcastLineUp } from '../../shared/podcast-line-up'
import { Button, Dialog, HostRow, List, SegmentedControl, SourceRow, TextField, useToast } from './components'
import { useVoicePreview } from './useVoicePreview'

type DeepDiveSheetProps = {
  notebookId: string
  sources: Source[]
  onClose: () => void
  onRetrySource: (sourceId: string) => void
}

export function DeepDiveSheet({ notebookId, sources, onClose, onRetrySource }: DeepDiveSheetProps) {
  const preview = useVoicePreview()
  const [minutes, setMinutes] = useState<DeepDiveInput['minutes']>(DEFAULT_DEEP_DIVE_MINUTES)
  const [focus, setFocus] = useState('')
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [lineUp, setLineUp] = useState<PodcastLineUp>()
  const [defaultLineUp, setDefaultLineUp] = useState<DefaultLineUp>()
  const [voices, setVoices] = useState<Voice[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [hostCountOptions, setHostCountOptions] = useState<HostCountOption[]>([])
  const [lineUpError, setLineUpError] = useState<string>()
  const reasonId = useId()
  const { showToast } = useToast()
  const readySourceIds = sources.filter(source => source.state === 'ready' && selectedSources.includes(source.id)).map(source => source.id)

  useEffect(() => {
    let active = true
    void window.citadex.workspace.studioSourceSelection(notebookId).then(selection => { if (active) setSelectedSources(selection) })
    return () => { active = false }
  }, [notebookId, sources.length])

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.lineUp.getDefault(), window.citadex.voices.list(), window.citadex.roles.list(), window.citadex.lineUp.hostCountOptions()]).then(([def, voices, roles, options]) => {
      if (active) { setDefaultLineUp(def); setLineUp(lineUpFromDefault(def)); setVoices(voices); setRoles(roles); setHostCountOptions(options) }
    }).catch(() => {
      if (active) setLineUpError('Could not load the Line-up. Close and open the Sheet to try again.')
    })
    return () => { active = false }
  }, [])

  async function changeSourceSelection(sourceId: string, checked: boolean) {
    const next = checked ? [...selectedSources, sourceId] : selectedSources.filter(id => id !== sourceId)
    setSelectedSources(next)
    await window.citadex.workspace.setStudioSourceSelection(notebookId, next)
  }

  function close() {
    preview.stop()
    onClose()
  }

  function changeLineUp(next: PodcastLineUp) {
    if (lineUp?.hosts.some(host => next.hosts.find(other => other.slot === host.slot)?.voiceId !== host.voiceId && preview.playing?.startsWith(`host-${host.slot}:`))) preview.stop()
    setLineUp(next)
  }

  async function generate() {
    if (!readySourceIds.length || !lineUp) return
    try {
      const trimmedFocus = focus.trim()
      await window.citadex.jobs.startDeepDive(notebookId, { minutes, sourceIds: readySourceIds, lineUp, ...(trimmedFocus ? { focus: trimmedFocus } : {}) })
      close()
    } catch { showToast({ message: 'Could not start the Deep Dive. Try again.', tone: 'danger' }) }
  }

  return <Dialog size="lg" open title="Deep Dive Audio" icon="play" color="cobalt" area="deep-dive-sheet" onClose={close} footer={<>
    {!readySourceIds.length && <span id={reasonId} className="text-meta text-ink-muted">Tick at least one Source</span>}
    <Button variant="primary" size="md" className="max-compact:w-full" disabled={!readySourceIds.length || !lineUp} aria-describedby={!readySourceIds.length ? reasonId : undefined} onClick={() => void generate()}>Generate now</Button>
  </>}>
    <div className="flex min-w-0 flex-col gap-dialog-gap">
      <SegmentedControl label="Length (minutes)" options={DEEP_DIVE_MINUTES.map(value => ({ value: String(value), label: String(value) }))} value={String(minutes)} onChange={value => { const selected = DEEP_DIVE_MINUTES.find(minutes => String(minutes) === value); if (selected !== undefined) setMinutes(selected) }} />
    </div>
    <TextField label="Focus (optional)" multiline recommendedLength={300} placeholder="What should the Hosts focus on? For example, the methods, or how the results compare." value={focus} onChange={event => setFocus(event.currentTarget.value)} />
    <fieldset className="m-0 flex min-w-0 flex-col gap-dialog-gap border-0 p-0">
      <legend className="field-label mb-field-label-gap">Line-up</legend>
      {lineUpError && <p className="cx-text-meta" role="alert">{lineUpError}</p>}
      {preview.error && <p className="cx-text-meta" role="alert">{preview.error}</p>}
      {lineUp && defaultLineUp && <>
        <div className="flex flex-col items-start">
          <SegmentedControl label="Hosts" labelHidden value={String(lineUp.hosts.length)} onChange={value => changeLineUp(withHostCount(lineUp, Number(value) as HostCount, defaultLineUp, voices.map(voice => voice.id)))} options={hostCountOptions.map(({ hosts, allowed, reason }) => ({ value: String(hosts), label: String(hosts), disabled: !allowed, disabledReason: reason }))} />
          {hostCountOptions.find(option => !option.allowed)?.reason && <p className="cx-text-meta">{hostCountOptions.find(option => !option.allowed)?.reason}</p>}
        </div>
        <List role="presentation">{lineUp.hosts.map(host => <HostRow key={host.slot}
          index={host.slot} voices={voices.map(voice => ({ ...voice, usedBy: lineUp.hosts.find(other => other.slot !== host.slot && other.voiceId === voice.id)?.slot }))}
          voiceId={host.voiceId} onVoiceChange={voiceId => changeLineUp(withHostVoice(lineUp, host.slot, voiceId))}
          roles={roles} roleId={host.roleId} onRoleChange={roleId => setLineUp(withHostRole(lineUp, host.slot, roleId))}
          previewingId={voices.find(voice => preview.playing === `host-${host.slot}:${voice.id}`)?.id ?? null} onTogglePreview={id => {
            const voice = voices.find(voice => voice.id === id)
            const previewId = `host-${host.slot}:${id}`
            if (preview.playing === previewId) preview.stop()
            else if (voice) preview.toggle(previewId, voice.previewUrl)
          }}
          actions={[{ label: 'Reset to default', onSelect: () => changeLineUp(resetHost(lineUp, host.slot, defaultLineUp)) }]} />)}</List>
      </>}
    </fieldset>
    <fieldset className="m-0 flex min-w-0 flex-col gap-dialog-gap border-0 p-0">
      <legend className="field-label mb-field-label-gap">Sources</legend>
      <div className="-mx-3 flex flex-col">{sources.map(item => <SourceRow key={item.id} name={item.title} icon={item.type === 'pptx' ? 'slides' : item.type === 'xlsx' ? 'spreadsheet' : 'doc'} status={item.state} progress={item.progress} error={item.error ?? undefined} onRetry={() => onRetrySource(item.id)} checked={selectedSources.includes(item.id)} disabledReason={item.state === 'ready' ? undefined : 'Available when reading finishes'} onChange={checked => void changeSourceSelection(item.id, checked)} notebookOnly={item.notebookOnly} path={item.storedPath} changedOnDisk={item.changedOnDisk} missingOnDisk={item.missingOnDisk} />)}</div>
    </fieldset>
  </Dialog>
}
