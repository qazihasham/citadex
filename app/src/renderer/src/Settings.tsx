import { useEffect, useState } from 'react'
import type { Role } from '../../shared/citadex'
import { Button, Dialog, IconButton, List, ListRow, Menu, TextField } from './components'

export function Settings({ onBack }: { onBack: () => void }) {
  const [roles, setRoles] = useState<Role[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [editing, setEditing] = useState<Role | 'new' | null>(null)
  const [name, setName] = useState('')
  const [instructions, setInstructions] = useState('')
  const [saving, setSaving] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [saveError, setSaveError] = useState<string>()
  const [deleting, setDeleting] = useState<Role | null>(null)
  const [restoringAll, setRestoringAll] = useState(false)
  const [actionError, setActionError] = useState<string>()

  useEffect(() => {
    let active = true
    void window.citadex.roles.list().then((value) => {
      if (active) { setRoles(value); setLoaded(true) }
    }).catch(() => {
      if (active) setLoadError('Could not load Roles. Go Back and open Settings to try again.')
    })
    return () => { active = false }
  }, [])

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
      await window.citadex.roles.delete(deleting.id)
      setRoles((current) => current.filter((item) => item.id !== deleting.id))
      setDeleting(null)
    } catch {
      setActionError('Could not delete the Role. Try again.')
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

  return <main className="cx-app">
    <header className="cx-page-head">
      <IconButton icon="arrow-left" label="Back" onClick={onBack} />
      <h1 className="cx-text-page-title">Settings</h1>
    </header>
    <section className="cx-settings-section" aria-labelledby="roles-title">
      <h2 className="cx-text-sheet-title" id="roles-title">Roles</h2>
      {loadError && <p className="cx-text-meta" role="alert">{loadError}</p>}
      {actionError && <p className="cx-text-meta" role="alert">{actionError}</p>}
      <List>{roles.map((role) => {
        return <ListRow key={role.id} title={role.name} meta={role.instructions.split(/\r?\n/)[0]}
          trailing={<Menu label={`More actions for ${role.name}`} triggerIcon="more" triggerLabel={`More actions for ${role.name}`} align="end" items={[
            { label: 'Edit', onSelect: () => editRole(role) },
            ...(role.predefined ? [{ label: 'Restore default', disabled: role.matchesDefaults, onSelect: () => void restoreRoleDefault(role) }] : []),
            { type: 'separator' },
            { label: 'Delete', danger: true, onSelect: () => { setActionError(undefined); setDeleting(role) } },
          ]} />} />
      })}</List>
      <div className="cx-settings-actions">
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
    {deleting && <Dialog open alert title={`Delete ${deleting.name}?`} onClose={() => setDeleting(null)} footer={<>
      <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
      <Button variant="danger" onClick={() => void deleteRole()}>Delete role</Button>
    </>}>
      <p className="cx-text-body">{deleting.predefined ? 'You can bring it back with Restore all defaults.' : "This can't be undone."}</p>
    </Dialog>}
    {restoringAll && <Dialog open alert title="Restore all defaults?" onClose={() => setRestoringAll(false)} footer={<>
      <Button variant="ghost" onClick={() => setRestoringAll(false)}>Cancel</Button>
      <Button variant="primary" onClick={() => void restoreAllDefaults()}>Restore defaults</Button>
    </>}>
      <p className="cx-text-body">The six Predefined Roles get their default names and instructions back, and any you deleted return. Your own Roles stay as they are.</p>
    </Dialog>}
  </main>
}
