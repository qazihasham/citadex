import { useEffect, useState } from 'react'
import type { Role } from '../../shared/citadex'
import { Button, Dialog, IconButton, List, ListRow, TextField } from './components'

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

  return <main className="cx-app">
    <header className="cx-page-head">
      <IconButton icon="arrow-left" label="Back" onClick={onBack} />
      <h1 className="cx-text-page-title">Settings</h1>
    </header>
    <section className="cx-settings-section" aria-labelledby="roles-title">
      <h2 className="cx-text-sheet-title" id="roles-title">Roles</h2>
      {loadError && <p className="cx-text-meta" role="alert">{loadError}</p>}
      <List>{roles.map((role) => <ListRow key={role.id} title={role.name} meta={role.instructions.split(/\r?\n/)[0]}
        trailing={<Button variant="ghost" onClick={() => { setSaveError(undefined); setNameError(undefined); setName(role.name); setInstructions(role.instructions); setEditing(role) }}>Edit role</Button>} />)}</List>
      <Button variant="tonal" disabled={!loaded} onClick={() => { setSaveError(undefined); setNameError(undefined); setName(''); setInstructions(''); setEditing('new') }}>Add role</Button>
    </section>
    {editing && <Dialog open title={editing === 'new' ? 'Add role' : 'Edit role'} onClose={saving ? undefined : () => setEditing(null)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveRole()}>Save role</Button>
    </>}>
      <TextField label="Name" disabled={saving} error={nameError} value={name} onChange={(event) => setName(event.currentTarget.value)} />
      <TextField label="Instructions" disabled={saving} multiline recommendedLength={300} value={instructions} onChange={(event) => setInstructions(event.currentTarget.value)} />
      {saveError && <p className="cx-text-meta" role="alert">{saveError}</p>}
    </Dialog>}
  </main>
}
