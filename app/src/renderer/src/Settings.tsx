import { useEffect, useState } from 'react'
import type { DefaultLineUp, HostCount, HostCountOption, Role, RoleUsage, Voice } from '../../shared/citadex'
import { Button, Dialog, HostRow, IconButton, List, ListRow, Menu, SegmentedControl, TextField, VoiceRow } from './components'
import { useVoicePreview } from './useVoicePreview'

function groupRoleUsage(usage: RoleUsage[]): { slots: number[]; roleName: string }[] {
  const groups = new Map<string, number[]>()
  usage.forEach(({ slot, fallbackRole }) => {
    const slots = groups.get(fallbackRole.name) ?? []
    slots.push(slot)
    groups.set(fallbackRole.name, slots)
  })
  return [...groups].map(([roleName, slots]) => ({ roleName, slots }))
}

export function Settings({ onBack, onRunSetup }: { onBack: () => void; onRunSetup?: () => void }) {
  const preview = useVoicePreview()
  const [roles, setRoles] = useState<Role[]>([])
  const [voices, setVoices] = useState<Voice[]>([])
  const [defaultLineUp, setDefaultLineUp] = useState<DefaultLineUp>()
  const [hostCountOptions, setHostCountOptions] = useState<HostCountOption[]>([])
  const [lineUpError, setLineUpError] = useState<string>()
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [editing, setEditing] = useState<Role | 'new' | null>(null)
  const [name, setName] = useState('')
  const [instructions, setInstructions] = useState('')
  const [saving, setSaving] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [saveError, setSaveError] = useState<string>()
  const [deleting, setDeleting] = useState<{ role: Role; usage: RoleUsage[] } | null>(null)
  const [restoringAll, setRestoringAll] = useState(false)
  const [actionError, setActionError] = useState<string>()

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.voices.list(), window.citadex.lineUp.getDefault(), window.citadex.lineUp.hostCountOptions()]).then(([voices, lineUp, options]) => {
      if (active) { setVoices(voices); setDefaultLineUp(lineUp); setHostCountOptions(options) }
    }).catch(() => {
      if (active) setLineUpError('Could not load the Default Line-up and Voice library. Go Back and open Settings to try again.')
    })
    void window.citadex.roles.list().then((value) => {
      if (active) { setRoles(value); setLoaded(true) }
    }).catch(() => {
      if (active) setLoadError('Could not load Roles. Go Back and open Settings to try again.')
    })
    return () => { active = false }
  }, [])

  async function saveLineUp(change: () => Promise<void>) {
    setLineUpError(undefined)
    try {
      await change()
      setDefaultLineUp(await window.citadex.lineUp.getDefault())
    } catch {
      setLineUpError('Could not save the Default Line-up. Try again.')
    }
  }

  async function saveRole() {
    if (!editing) return
    if (!name.trim()) { setNameError('Enter a Role name'); return }
    setNameError(undefined)
    setSaveError(undefined)
    setSaving(true)
    try {
      const role = editing === 'new'
        ? await window.citadex.roles.add({ name, instructions })
        : await window.citadex.roles.update(editing.id, { name, instructions })
      setRoles((current) => editing === 'new' ? [...current, role] : current.map((item) => item.id === role.id ? role : item))
      setEditing(null)
    } catch {
      setSaveError('Could not save the Role. Try again.')
    } finally {
      setSaving(false)
    }
  }

  async function restoreRoleDefault(role: Role) {
    setActionError(undefined)
    try {
      const restored = await window.citadex.roles.restoreDefault(role.id)
      setRoles((current) => current.map((item) => item.id === restored.id ? restored : item))
    } catch {
      setActionError('Could not restore the Role. Try again.')
    }
  }

  async function deleteRole() {
    if (!deleting) return
    setActionError(undefined)
    try {
      await window.citadex.roles.delete(deleting.role.id)
      const [lineUp, updatedRoles] = await Promise.all([window.citadex.lineUp.getDefault(), window.citadex.roles.list()])
      setDefaultLineUp(lineUp)
      setRoles(updatedRoles)
      setDeleting(null)
    } catch (error) {
      setActionError(error instanceof Error && error.message.includes('Keep at least one Role: Hosts need one.')
        ? error.message
        : 'Could not delete the Role. Try again.')
    }
  }

  async function prepareRoleDelete(role: Role) {
    setActionError(undefined)
    try {
      const usage = await window.citadex.roles.usage(role.id)
      setDeleting({ role, usage })
    } catch (error) {
      setActionError(error instanceof Error && error.message.includes('Keep at least one Role: Hosts need one.')
        ? error.message
        : 'Could not check which Hosts use the Role. Try again.')
    }
  }

  async function restoreAllDefaults() {
    setActionError(undefined)
    try {
      await window.citadex.roles.restoreAll()
      setRoles(await window.citadex.roles.list())
      setRestoringAll(false)
    } catch {
      setActionError('Could not restore defaults. Try again.')
    }
  }

  function editRole(role: Role) {
    setSaveError(undefined)
    setNameError(undefined)
    setName(role.name)
    setInstructions(role.instructions)
    setEditing(role)
  }

  const visibleHosts = defaultLineUp?.hosts.slice(0, defaultLineUp.effectiveHostCount) ?? []
  const hostCountHint = hostCountOptions.find((option) => !option.allowed)?.reason

  return <main className="mx-auto w-full max-w-content-max px-6 py-6 max-compact:px-4">
    <header className="mb-6 flex items-center gap-4">
      <IconButton className="-ml-2" icon="arrow-left" label="Back" onClick={onBack} />
      <h1 className="cx-text-page-title m-0 min-w-0 flex-1 wrap-anywhere">Settings</h1>
    </header>
    <section className="mb-8 flex flex-wrap items-center justify-between gap-4" aria-labelledby="setup-title">
      <div><h2 className="cx-text-sheet-title m-0" id="setup-title">Setup</h2><p className="m-0 mt-2 text-meta text-ink-subtle">Check your folders, computer and local models again.</p></div>
      <Button variant="tonal" onClick={onRunSetup}>Run Setup again</Button>
    </section>
    <section className="flex flex-col items-stretch gap-6" aria-labelledby="line-up-title">
      <h2 className="cx-text-sheet-title m-0" id="line-up-title">Default Line-up</h2>
      {lineUpError && <p className="cx-text-meta" role="alert">{lineUpError}</p>}
      {defaultLineUp && <>
        <div className="flex flex-col items-start gap-2">
          <span className="cx-text-body">Hosts</span>
          <SegmentedControl label="Hosts" value={String(defaultLineUp.effectiveHostCount)} onChange={(value) => {
            if (preview.playing?.startsWith('host-') && Number(preview.playing.slice(5)) > Number(value)) preview.stop()
            void saveLineUp(() => window.citadex.lineUp.setHostCount(Number(value) as HostCount))
          }} options={hostCountOptions.map(({ hosts, allowed, reason }) => ({
            value: String(hosts), label: String(hosts), disabled: !allowed, disabledReason: reason,
          }))} />
          {hostCountHint && <p className="cx-text-meta">{hostCountHint}</p>}
        </div>
        <List role="presentation">{visibleHosts.map((host) => <HostRow key={host.slot}
          index={host.slot} voices={voices.map((voice) => ({ ...voice, usedBy: visibleHosts.find((other) => other.slot !== host.slot && other.voiceId === voice.id)?.slot }))}
          voiceId={host.voiceId} onVoiceChange={(voiceId) => {
            if (preview.playing === `host-${host.slot}`) preview.stop()
            void saveLineUp(() => window.citadex.lineUp.setHost(host.slot, { voiceId }))
          }}
          roles={roles} roleId={host.roleId} onRoleChange={(roleId) => void saveLineUp(() => window.citadex.lineUp.setHost(host.slot, { roleId }))}
          previewingId={preview.playing === `host-${host.slot}` ? host.voiceId : null} onTogglePreview={() => {
            const voice = voices.find((voice) => voice.id === host.voiceId)
            if (voice) preview.toggle(`host-${host.slot}`, voice.previewUrl)
          }} />)}</List>
      </>}
    </section>
    <section className="mt-8 flex flex-col items-stretch gap-6" aria-labelledby="voices-title">
      <h2 className="cx-text-sheet-title m-0" id="voices-title">Voice library</h2>
      {preview.error && <p className="cx-text-meta" role="alert">{preview.error}</p>}
      <List role="presentation">{voices.map((voice) => <VoiceRow key={voice.id} voice={voice} playing={preview.playing === `voice-${voice.id}`} onTogglePreview={() => preview.toggle(`voice-${voice.id}`, voice.previewUrl)} />)}</List>
    </section>
    <section className="mt-8 flex flex-col items-stretch gap-6" aria-labelledby="roles-title">
      <h2 className="cx-text-sheet-title m-0" id="roles-title">Roles</h2>
      {loadError && <p className="cx-text-meta" role="alert">{loadError}</p>}
      {actionError && <p className="cx-text-meta" role="alert">{actionError}</p>}
      <List>{roles.map((role) => {
        return <ListRow key={role.id} title={role.name} meta={role.instructions.split(/\r?\n/)[0]}
          trailing={<Menu label={`More actions for ${role.name}`} triggerIcon="more" triggerLabel={`More actions for ${role.name}`} align="end" items={[
            { label: 'Edit', onSelect: () => editRole(role) },
            ...(role.predefined ? [{ label: 'Restore default', disabled: role.matchesDefaults, onSelect: () => void restoreRoleDefault(role) }] : []),
            { type: 'separator' },
            { label: 'Delete', danger: true, onSelect: () => void prepareRoleDelete(role) },
          ]} />} />
      })}</List>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="tonal" disabled={!loaded} onClick={() => { setSaveError(undefined); setNameError(undefined); setName(''); setInstructions(''); setEditing('new') }}>Add role</Button>
        <Button variant="ghost" disabled={!loaded} onClick={() => { setActionError(undefined); setRestoringAll(true) }}>Restore all defaults</Button>
      </div>
    </section>
    {editing && <Dialog open title={editing === 'new' ? 'Add role' : 'Edit role'} onClose={saving ? undefined : () => setEditing(null)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveRole()}>Save role</Button>
    </>}>
      <TextField label="Name" disabled={saving} error={nameError} value={name} onChange={(event) => setName(event.currentTarget.value)} />
      <TextField label="Instructions" disabled={saving} multiline recommendedLength={300} value={instructions} onChange={(event) => setInstructions(event.currentTarget.value)} />
      {saveError && <p className="cx-text-meta" role="alert">{saveError}</p>}
    </Dialog>}
    {deleting && <Dialog open alert title={`Delete ${deleting.role.name}?`} onClose={() => setDeleting(null)} footer={<>
      <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
      <Button variant="danger" onClick={() => void deleteRole()}>Delete role</Button>
    </>}>
      {deleting.usage.length > 0 && <div className="cx-text-body">{groupRoleUsage(deleting.usage).map(({ slots, roleName }) => {
        const hosts = slots.length === 1 ? `Host ${slots[0]}` : `Hosts ${slots.slice(0, -1).join(', ')} and ${slots[slots.length - 1]}`
        return <p key={roleName}>{hosts} {slots.length === 1 ? 'uses' : 'use'} this Role and will switch to {roleName}.</p>
      })}</div>}
      {actionError && <p className="cx-text-meta" role="alert">{actionError}</p>}
      <p className="cx-text-body">{deleting.role.predefined ? 'You can bring it back with Restore all defaults.' : "This can't be undone."}</p>
    </Dialog>}
    {restoringAll && <Dialog open alert title="Restore all defaults?" onClose={() => setRestoringAll(false)} footer={<>
      <Button variant="ghost" onClick={() => setRestoringAll(false)}>Cancel</Button>
      <Button variant="primary" onClick={() => void restoreAllDefaults()}>Restore defaults</Button>
    </>}>
      <p className="cx-text-body">The six Predefined Roles get their default names and instructions back, and any you deleted return. Your own Roles stay as they are.</p>
    </Dialog>}
  </main>
}
