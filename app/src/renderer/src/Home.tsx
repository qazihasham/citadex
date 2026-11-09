import { useEffect, useState } from 'react'
import type { Notebook } from '../../shared/citadex'
import { AppBar, Button, CardGrid, Dialog, EmptyState, IconButton, List, ListRow, Menu, NotebookCard, SegmentedControl, TextField } from './components'

type HomeProps = { onSettings: () => void; onOpen: (notebook: Notebook) => void }
type ViewMode = 'grid' | 'list'

function notebookMeta(notebook: Notebook): string {
  const lastOpened = notebook.lastOpened
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(notebook.lastOpened))
    : 'Never opened'
  return `${lastOpened} · 0 sources`
}

export function Home({ onSettings, onOpen }: HomeProps) {
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [editing, setEditing] = useState<Notebook | 'new' | null>(null)
  const [title, setTitle] = useState('')
  const [titleError, setTitleError] = useState<string>()
  const [saveError, setSaveError] = useState<string>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.workspace.list(), window.citadex.settings.get('home.notebooksView')]).then(([items, savedMode]) => {
      if (!active) return
      setNotebooks(items)
      if (savedMode === 'grid' || savedMode === 'list') setViewMode(savedMode)
      setLoaded(true)
    }).catch(() => {
      if (active) setLoadError('Could not load Notebooks. Restart Citadex Notebook to try again.')
    })
    return () => { active = false }
  }, [])

  function startCreate() {
    setTitle('Untitled notebook')
    setTitleError(undefined)
    setSaveError(undefined)
    setEditing('new')
  }

  function startRename(notebook: Notebook) {
    setTitle(notebook.title)
    setTitleError(undefined)
    setSaveError(undefined)
    setEditing(notebook)
  }

  async function saveNotebook() {
    if (!editing) return
    if (!title.trim()) { setTitleError('Enter a Notebook title'); return }
    setTitleError(undefined)
    setSaveError(undefined)
    setSaving(true)
    try {
      if (editing === 'new') {
        const created = await window.citadex.workspace.create({ title })
        setNotebooks((current) => [created, ...current])
        setEditing(null)
        const opened = await window.citadex.workspace.open(created.id)
        setNotebooks((current) => current.map((notebook) => notebook.id === opened.id ? opened : notebook))
        onOpen(opened)
      } else {
        const updated = await window.citadex.workspace.rename(editing.id, { title })
        setNotebooks((current) => current.map((notebook) => notebook.id === updated.id ? updated : notebook))
        setEditing(null)
      }
    } catch {
      setSaveError(editing === 'new' ? 'Could not create the Notebook. Try again.' : 'Could not rename the Notebook. Try again.')
    } finally {
      setSaving(false)
    }
  }

  async function openNotebook(id: string) {
    try {
      const opened = await window.citadex.workspace.open(id)
      setNotebooks((current) => current.map((notebook) => notebook.id === opened.id ? opened : notebook))
      onOpen(opened)
    } catch {
      setLoadError('Could not open the Notebook. Try again.')
    }
  }

  function changeView(value: string) {
    const next = value as ViewMode
    setViewMode(next)
    void window.citadex.settings.set('home.notebooksView', next).catch(() => {
      setLoadError('Could not remember the Notebook view. Try again.')
    })
  }

  function actions(notebook: Notebook) {
    return <Menu label={`Options for ${notebook.title}`} triggerIcon="more" triggerLabel={`Options for ${notebook.title}`} align="end" items={[
      { label: 'Rename', onSelect: () => startRename(notebook) },
    ]} />
  }

  return <>
    <AppBar end={<IconButton icon="settings" label="Settings" onClick={onSettings} />} />
    <main className="mx-auto w-full max-w-content-max px-6 py-8 max-compact:px-4">
      <section className="flex flex-col gap-6" aria-labelledby="notebooks-title">
        <div className="flex items-center gap-4 max-compact:flex-col max-compact:items-stretch">
          <h1 id="notebooks-title" className="cx-text-page-title m-0 min-w-0 flex-1">Notebooks</h1>
          {notebooks.length > 0 && <div className="flex items-center gap-2 max-compact:w-full max-compact:justify-between">
            <SegmentedControl label="Notebook view" value={viewMode} onChange={changeView} options={[
              { value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' },
            ]} />
            <Button variant="primary" onClick={startCreate}>New notebook</Button>
          </div>}
        </div>
        {loadError && <p role="alert" className="m-0 text-meta text-danger">{loadError}</p>}
        {!loaded && !loadError && <p className="m-0 text-meta text-ink-muted">Loading Notebooks</p>}
        {loaded && notebooks.length === 0 && <EmptyState icon="notebook" title="No notebooks yet" action={<Button variant="primary" onClick={startCreate}>New notebook</Button>}>
          Create a Notebook to keep your Sources and research together.
        </EmptyState>}
        {loaded && notebooks.length > 0 && viewMode === 'grid' && <CardGrid>
          {notebooks.map((notebook) => <NotebookCard key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} color="project-none" href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} menu={actions(notebook)} />)}
        </CardGrid>}
        {loaded && notebooks.length > 0 && viewMode === 'list' && <List>
          {notebooks.map((notebook) => <ListRow key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} trailing={actions(notebook)} />)}
        </List>}
      </section>
    </main>
    {editing && <Dialog open title={editing === 'new' ? 'New notebook' : 'Rename notebook'} onClose={saving ? undefined : () => setEditing(null)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveNotebook()}>{editing === 'new' ? 'Create notebook' : 'Save notebook'}</Button>
    </>}>
      <TextField label="Title" disabled={saving} error={titleError} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
      {saveError && <p role="alert" className="m-0 text-meta text-danger">{saveError}</p>}
    </Dialog>}
  </>
}
