import { useEffect, useState } from 'react'
import type { Notebook, Project, ProjectColor, ProjectDeleteChoice } from '../../shared/citadex'
import { AppBar, AppIcon, Button, CardGrid, ColorPicker, Dialog, EmptyState, IconButton, List, ListRow, Menu, NotebookCard, ProjectCard, SegmentedControl, TextField } from './components'

type HomeProps = { onSettings: () => void; onTrash: () => void; onOpen: (notebook: Notebook) => void }
type ViewMode = 'grid' | 'list'

function notebookMeta(notebook: Notebook): string {
  const lastOpened = notebook.lastOpened
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(notebook.lastOpened))
    : 'Never opened'
  return `${lastOpened} · ${notebook.sourceCount} ${notebook.sourceCount === 1 ? 'source' : 'sources'}`
}

export function Home({ onSettings, onTrash, onOpen }: HomeProps) {
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [recentNotebooks, setRecentNotebooks] = useState<Notebook[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [activeProject, setActiveProject] = useState<string>()
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [editing, setEditing] = useState<Notebook | 'new' | null>(null)
  const [title, setTitle] = useState('')
  const [titleError, setTitleError] = useState<string>()
  const [saveError, setSaveError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [projectEditor, setProjectEditor] = useState<Project | 'new' | null>(null)
  const [projectName, setProjectName] = useState('')
  const [projectColor, setProjectColor] = useState<ProjectColor>('project-ruby')
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [movingNotebook, setMovingNotebook] = useState<Notebook | null>(null)
  const [deleteNotebookTarget, setDeleteNotebookTarget] = useState<Notebook | null>(null)

  useEffect(() => {
    let active = true
    void Promise.all([window.citadex.workspace.list(), window.citadex.workspace.recentNotebooks(), window.citadex.workspace.listProjects(), window.citadex.settings.get('home.notebooksView')]).then(([items, recentItems, loadedProjects, savedMode]) => {
      if (!active) return
      setNotebooks(items)
      setRecentNotebooks(recentItems)
      setProjects(loadedProjects)
      if (savedMode === 'grid' || savedMode === 'list') setViewMode(savedMode)
      setLoaded(true)
    }).catch(() => {
      if (active) setLoadError('Could not load Notebooks. Restart Citadex Notebook to try again.')
    })
    return () => { active = false }
  }, [])

  const visibleNotebooks = activeProject ? notebooks.filter(item => item.projectId === activeProject) : notebooks
  const selectedProject = projects.find(item => item.id === activeProject)
  function updateRecent(notebook: Notebook) {
    setRecentNotebooks(items => [notebook, ...items.filter(item => item.id !== notebook.id)]
      .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity) || a.id.localeCompare(b.id))
      .slice(0, 6))
  }
  function startProject(project?: Project) {
    setProjectEditor(project ?? 'new')
    setProjectName(project?.name ?? '')
    const used = projects.map(item => item.color)
    const hues: ProjectColor[] = ['project-ruby', 'project-copper', 'project-bronze', 'project-moss', 'project-pine', 'project-ocean', 'project-violet', 'project-plum', 'project-wine', 'project-cocoa']
    setProjectColor(project?.color ?? hues.find(hue => !used.includes(hue)) ?? hues[0])
  }
  async function saveProject() {
    if (!projectName.trim()) return
    try {
      if (projectEditor === 'new') { const created = await window.citadex.workspace.createProject({ name: projectName, color: projectColor }); setProjects(items => [...items, created]) }
      else if (projectEditor) {
        const renamed = await window.citadex.workspace.renameProject(projectEditor.id, { name: projectName })
        const recolored = await window.citadex.workspace.changeProjectColor(renamed.id, projectColor)
        setProjects(items => items.map(item => item.id === recolored.id ? recolored : item))
      }
      setProjectEditor(null)
    } catch { setLoadError('Could not save the Project. Try again.') }
  }
  async function deleteProject(choice: ProjectDeleteChoice) {
    if (!deleteTarget) return
    await window.citadex.workspace.deleteProject(deleteTarget.id, choice)
    setProjects(items => items.filter(item => item.id !== deleteTarget.id))
    if (choice === 'delete-notebooks') setNotebooks(items => items.filter(item => item.projectId !== deleteTarget.id))
    else setNotebooks(items => items.map(item => item.projectId === deleteTarget.id ? { ...item, projectId: null } : item))
    setDeleteTarget(null)
    setActiveProject(undefined)
  }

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
        updateRecent(created)
        setEditing(null)
        const opened = await window.citadex.workspace.open(created.id)
        setNotebooks((current) => current.map((notebook) => notebook.id === opened.id ? opened : notebook))
        onOpen(opened)
      } else {
        const updated = await window.citadex.workspace.rename(editing.id, { title })
        setNotebooks((current) => current.map((notebook) => notebook.id === updated.id ? updated : notebook))
        updateRecent(updated)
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
      { label: 'Move to project…', onSelect: () => setMovingNotebook(notebook) },
      { type: 'separator' },
      { label: 'Delete', danger: true, onSelect: () => setDeleteNotebookTarget(notebook) },
    ]} />
  }

  function projectActions(project: Project) {
    return <Menu label={`Options for ${project.name}`} triggerIcon="more" triggerLabel={`Options for ${project.name}`} align="end" items={[
      { label: 'Rename', onSelect: () => startProject(project) },
      { label: 'Change colour', onSelect: () => startProject(project) },
      { type: 'separator' },
      { label: 'Delete', danger: true, onSelect: () => setDeleteTarget(project) },
    ]} />
  }

  return <>
    {selectedProject ? <header className="app-bar">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={() => setActiveProject(undefined)} />
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 truncate">{selectedProject.name}</h1>
      </div>
      <div className="app-bar-end">{projectActions(selectedProject)}</div>
    </header> : <AppBar end={<><IconButton icon="trash" label="Trash" onClick={onTrash} /><IconButton icon="settings" label="Settings" onClick={onSettings} /></>} />}
    <main className="mx-auto w-full max-w-content-max px-6 py-8 max-compact:px-4">
      {!activeProject && <section className="mb-10 flex flex-col gap-6" aria-labelledby="projects-title">
        <div className="flex items-center justify-between gap-4"><h2 id="projects-title" className="cx-text-page-title m-0 min-w-0 flex-1">Projects</h2><Button onClick={() => startProject()}>New project</Button></div>
        {projects.length > 0 && <CardGrid>{projects.map(project => <ProjectCard key={project.id} title={project.name} color={project.color} count={notebooks.filter(item => item.projectId === project.id).length} href={`/projects/${encodeURIComponent(project.id)}`} onOpen={() => setActiveProject(project.id)} menu={projectActions(project)} />)}</CardGrid>}
      </section>}
      {!activeProject && loaded && recentNotebooks.length > 0 && <section className="mb-10 flex flex-col gap-6" aria-labelledby="recent-notebooks-title">
        <h2 id="recent-notebooks-title" className="cx-text-page-title m-0">Recent Notebooks</h2>
        <CardGrid>{recentNotebooks.map(notebook => <NotebookCard key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} color={projects.find(item => item.id === notebook.projectId)?.color ?? 'project-none'} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} menu={actions(notebook)} />)}</CardGrid>
      </section>}
      <section className="flex flex-col gap-6" aria-labelledby="notebooks-title">
        <div className="flex items-center gap-4 max-compact:flex-col max-compact:items-stretch">
          {selectedProject ? <h2 id="notebooks-title" className="cx-text-page-title m-0 min-w-0 flex-1">Notebooks</h2> : <h1 id="notebooks-title" className="cx-text-page-title m-0 min-w-0 flex-1">Notebooks</h1>}
          {visibleNotebooks.length > 0 && <div className="flex items-center gap-2 max-compact:w-full max-compact:justify-between">
            <SegmentedControl label="Notebook view" value={viewMode} onChange={changeView} options={[
              { value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' },
            ]} />
            <Button variant="primary" onClick={startCreate}>New notebook</Button>
          </div>}
        </div>
        {loadError && <p role="alert" className="m-0 text-meta text-danger">{loadError}</p>}
        {!loaded && !loadError && <p className="m-0 text-meta text-ink-muted">Loading Notebooks</p>}
        {loaded && visibleNotebooks.length === 0 && <EmptyState icon="notebook" title="No notebooks yet" action={<Button variant="primary" onClick={startCreate}>New notebook</Button>}>
          Create a Notebook to keep your Sources and research together.
        </EmptyState>}
        {loaded && visibleNotebooks.length > 0 && viewMode === 'grid' && <CardGrid>
          {visibleNotebooks.map((notebook) => <NotebookCard key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} color={projects.find(item => item.id === notebook.projectId)?.color ?? 'project-none'} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} menu={actions(notebook)} />)}
        </CardGrid>}
        {loaded && visibleNotebooks.length > 0 && viewMode === 'list' && <List>
          {visibleNotebooks.map((notebook) => <ListRow key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} leading={<AppIcon icon="notebook" color={projects.find(item => item.id === notebook.projectId)?.color ?? 'project-none'} size="md" />} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} trailing={actions(notebook)} />)}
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
    {projectEditor && <Dialog open title={projectEditor === 'new' ? 'New project' : 'Edit project'} onClose={() => setProjectEditor(null)} footer={<><Button variant="ghost" onClick={() => setProjectEditor(null)}>Cancel</Button><Button variant="primary" onClick={() => void saveProject()}>{projectEditor === 'new' ? 'Create project' : 'Save project'}</Button></>}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><TextField label="Name" value={projectName} onChange={event => setProjectName(event.currentTarget.value)} /></div>
        <div className="flex h-13 shrink-0 items-center"><ColorPicker label="Project colour" value={projectColor} onChange={setProjectColor} /></div>
      </div>
    </Dialog>}
    {deleteTarget && <Dialog open title={`Delete ${deleteTarget.name}`} onClose={() => setDeleteTarget(null)} footer={<><Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="danger" onClick={() => void deleteProject('ungroup')}>Keep Notebooks</Button><Button variant="danger" onClick={() => void deleteProject('delete-notebooks')}>Delete Notebooks</Button></>}><p className="m-0 text-body">Delete this Project and either move its Notebooks to no Project or send them to Trash.</p></Dialog>}
    {movingNotebook && <Dialog open title="Move to project" onClose={() => setMovingNotebook(null)} footer={<Button variant="ghost" onClick={() => setMovingNotebook(null)}>Cancel</Button>}><div className="flex flex-col gap-2"><Button onClick={() => { void window.citadex.workspace.moveToProject(movingNotebook.id, null).then(updated => { setNotebooks(items => items.map(item => item.id === updated.id ? updated : item)); updateRecent(updated); setMovingNotebook(null) }) }}>No project</Button>{projects.map(project => <Button key={project.id} onClick={() => { void window.citadex.workspace.moveToProject(movingNotebook.id, project.id).then(updated => { setNotebooks(items => items.map(item => item.id === updated.id ? updated : item)); updateRecent(updated); setMovingNotebook(null) }) }}>{project.name}</Button>)}</div></Dialog>}
    {deleteNotebookTarget && <Dialog open title="Move Notebook to Trash" onClose={() => setDeleteNotebookTarget(null)} footer={<><Button variant="ghost" onClick={() => setDeleteNotebookTarget(null)}>Cancel</Button><Button variant="danger" onClick={() => { void window.citadex.workspace.deleteNotebook(deleteNotebookTarget.id).then(() => { setNotebooks(items => items.filter(item => item.id !== deleteNotebookTarget.id)); setRecentNotebooks(items => items.filter(item => item.id !== deleteNotebookTarget.id)); setDeleteNotebookTarget(null) }) }}>Move to Trash</Button></>}><p className="m-0 text-body">This Notebook will stay in Trash for 30 days.</p></Dialog>}
  </>
}
