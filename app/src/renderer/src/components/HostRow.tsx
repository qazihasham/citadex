import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { Select } from './Select'

export type HostVoice = { id: string; name: string; description: string; usedBy?: number }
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
  previewing: boolean
  onTogglePreview: () => void
  actions?: HostAction[]
}

export function HostRow({ index, voices, voiceId, onVoiceChange, roles, roleId, onRoleChange, previewing, onTogglePreview, actions }: HostRowProps) {
  const hostName = `Host ${index}`
  const chosenVoice = voices.find(voice => voice.id === voiceId)
  const voiceOptions = voices.map(voice => ({
    value: voice.id,
    label: voice.usedBy == null ? `${voice.name} · ${voice.description}` : `${voice.name} · used by Host ${voice.usedBy}`,
    disabled: voice.usedBy != null,
  }))

  return <div className="@container/host flex flex-col gap-3 p-4" role="group" aria-labelledby={`host-${index}-label`}>
    <div className="flex min-h-10 items-center justify-between">
      <p className="m-0 text-label font-semibold text-ink" id={`host-${index}-label`}>{hostName}</p>
      {actions && <Menu label={`More actions for ${hostName}`} triggerIcon="more" triggerLabel={`More actions for ${hostName}`} align="end" items={actions} />}
    </div>
    <div className="grid grid-cols-2 gap-4 host-narrow:grid-cols-1">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Select label="Voice" value={voiceId} onChange={event => onVoiceChange(event.target.value)} options={voiceOptions} /></div>
        <div className="grid h-control-xl place-items-center">
          <IconButton icon={previewing ? 'stop' : 'play'} label={`${previewing ? 'Stop' : 'Play'} preview of ${chosenVoice?.name ?? 'Voice'}`} pressed={previewing} className={previewing ? 'bg-surface-3' : undefined} onClick={onTogglePreview} />
        </div>
      </div>
      <Select label="Role" value={roleId} onChange={event => onRoleChange(event.target.value)} options={roles.map(role => ({ value: role.id, label: role.name }))} />
    </div>
  </div>
}
