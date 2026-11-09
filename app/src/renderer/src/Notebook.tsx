import { useState } from 'react'
import type { Notebook } from '../../shared/citadex'
import { Button, Dialog, IconButton, Menu, TextField } from './components'

export function NotebookScreen({ notebook: initialNotebook, onBack, onRename, onDelete }: { notebook: Notebook; onBack: () => void; onRename: (notebook: Notebook) => void; onDelete: () => void }) {
  const [notebook, setNotebook] = useState(initialNotebook)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(initialNotebook.title)
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function save() {
    if (!title.trim()) { setError('Enter a Notebook title'); return }
    setError(undefined)
    setSaving(true)
    try {
      const updated = await window.citadex.workspace.rename(notebook.id, { title })
      setNotebook(updated)
      onRename(updated)
      setRenaming(false)
    } catch {
      setError('Could not rename the Notebook. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return <>
    <header className="app-bar">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={onBack} />
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 truncate">{notebook.title}</h1>
      </div>
      <div className="app-bar-end">
        <Menu label={`Options for ${notebook.title}`} triggerIcon="more" triggerLabel={`Options for ${notebook.title}`} align="end" items={[
          { label: 'Rename', onSelect: () => { setTitle(notebook.title); setError(undefined); setRenaming(true) } },
          { type: 'separator' },
          { label: 'Delete', danger: true, onSelect: () => setConfirmDelete(true) },
        ]} />
      </div>
    </header>
    <main className="mx-auto min-h-0 w-full max-w-content-max px-6 py-8 max-compact:px-4" aria-label={notebook.title} />
    {renaming && <Dialog open title="Rename notebook" onClose={saving ? undefined : () => setRenaming(false)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setRenaming(false)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void save()}>Save notebook</Button>
    </>}>
      <TextField label="Title" disabled={saving} error={error} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
    </Dialog>}
    {confirmDelete && <Dialog open title="Move Notebook to Trash" onClose={() => setConfirmDelete(false)} footer={<><Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button><Button variant="danger" onClick={() => { void window.citadex.workspace.deleteNotebook(notebook.id).then(onDelete) }}>Move to Trash</Button></>}><p className="m-0 text-body">This Notebook will stay in Trash for 30 days.</p></Dialog>}
  </>
}
