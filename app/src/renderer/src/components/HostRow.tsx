import { useRef, useState } from 'react'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { Select } from './Select'
import { VoicePicker, type PickerVoice } from './VoicePicker'

export type HostVoice = PickerVoice
export type HostRole = { id: string; name: string }
export type HostAction = { label: string; onSelect: () => void }

type HostRowProps = {
  index: 1 | 2 | 3 | 4
  voices: HostVoice[]
  voiceId: string
  onVoiceChange: (voiceId: string) => void
  roles: HostRole[]
  roleId: string
  onRoleChange: (roleId: string) => void
  previewingId: string | null
  onTogglePreview: (id: string) => void
  actions?: HostAction[]
}

export function HostRow({ index, voices, voiceId, onVoiceChange, roles, roleId, onRoleChange, previewingId, onTogglePreview, actions }: HostRowProps) {
  const [swapMessage, setSwapMessage] = useState('')
  const listPreview = useRef<string | null>(null)
  const hostName = `Host ${index}`
  const chosenVoice = voices.find(voice => voice.id === voiceId)
  const previewing = previewingId === voiceId

  return <div className="@container/host flex flex-col gap-3 p-4" role="group" aria-labelledby={`host-${index}-label`}>
    <div className="flex items-center justify-between">
      <p className="m-0 row-title text-ink" id={`host-${index}-label`}>{hostName}</p>
      {actions && <Menu label={`More options for ${hostName}`} trigger={<IconButton icon="more" label="More options" context={hostName} className="-my-2" />} align="end" items={actions} />}
    </div>
    <div className="grid grid-cols-2 gap-4 host-narrow:grid-cols-1">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><VoicePicker label="Voice" voices={voices} value={voiceId} onChange={id => {
          onVoiceChange(id)
          const usedBy = voices.find(voice => voice.id === id)?.usedBy
          setSwapMessage(usedBy == null ? '' : `Swapped Voices with Host ${usedBy}`)
        }} previewingId={previewingId} onTogglePreview={id => {
          listPreview.current = id
          onTogglePreview(id)
        }} onClose={() => {
          if (listPreview.current != null && previewingId === listPreview.current) onTogglePreview(listPreview.current)
          listPreview.current = null
        }} /></div>
        <div className="grid h-field-h place-items-center">
          <IconButton icon={previewing ? 'stop' : 'play'} label={`${previewing ? 'Stop' : 'Play'} preview of ${chosenVoice?.name ?? 'Voice'}`} pressed={previewing} className={previewing ? 'bg-surface-3' : undefined} onClick={() => onTogglePreview(voiceId)} />
        </div>
      </div>
      <Select label="Role" value={roleId} onChange={event => onRoleChange(event.target.value)} options={roles.map(role => ({ value: role.id, label: role.name }))} />
    </div>
    <span role="status" aria-live="polite" className="sr-only">{swapMessage}</span>
  </div>
}
