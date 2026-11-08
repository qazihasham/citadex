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

  return <div className="cx-host" role="group" aria-labelledby={`host-${index}-label`}>
    <div className="cx-host__head">
      <p className="cx-host__t" id={`host-${index}-label`}>{hostName}</p>
      {actions && <Menu label={`More actions for ${hostName}`} triggerIcon="more" triggerLabel={`More actions for ${hostName}`} align="end" items={actions} />}
    </div>
    <div className="cx-host__fields">
      <div className="cx-host__voice">
        <Select label="Voice" value={voiceId} onChange={event => onVoiceChange(event.target.value)} options={voiceOptions} />
        <IconButton icon={previewing ? 'stop' : 'play'} label={`${previewing ? 'Stop' : 'Play'} preview of ${chosenVoice?.name ?? 'Voice'}`} className={previewing ? 'cx-voice__preview--playing' : undefined} onClick={onTogglePreview} />
      </div>
      <Select label="Role" value={roleId} onChange={event => onRoleChange(event.target.value)} options={roles.map(role => ({ value: role.id, label: role.name }))} />
    </div>
  </div>
}
