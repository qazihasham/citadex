import { useEffect, useRef, useState } from 'react'
import { useNotebookTagPicker } from './useNotebookTagPicker'
import { useSourceTagPicker } from './useSourceTagPicker'
import { useBibliographicDetails } from './useBibliographicDetails'
import { useLibraryDeletion } from './useLibraryDeletion'
import { useNotebookTransfer } from './useNotebookTransfer'
import { useLibraryBulkTags } from './useLibraryBulkTags'
import { useDuplicateCompare } from './useDuplicateCompare'
import { SelectionBar } from './components'
import type { BibtexImportReport, LibraryListOptions, LibrarySource, Notebook, Project, ProjectColor, ProjectDeleteChoice, Tag as StoredTag, ViewerSource } from '../../shared/citadex'
import { AppBar, AppIcon, Badge, Button, CardGrid, Chip, ColorPicker, DetailsFields, Dialog, EmptyState, IconButton, LibraryRow, List, ListRow, Menu, NotebookCard, ProjectCard, SearchField, SegmentedControl, Select, SourceViewer, Tabs, Tag, TagPicker, TextField, ToastProvider, useToast } from './components'

type HomeProps = { onSettings: () => void; onTrash: () => void; onOpen: (notebook: Notebook) => void; queueCount?: number; onOpenQueue?: () => void; queueOpen?: boolean }
type ViewMode = 'grid' | 'list'

function notebookMeta(notebook: Notebook): string {
  const lastOpened = notebook.lastOpened
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(notebook.lastOpened))
    : 'Never opened'
  return `${lastOpened} · ${notebook.sourceCount} ${notebook.sourceCount === 1 ? 'source' : 'sources'}`
}

function HomeView({ onSettings, onTrash, onOpen, queueCount = 0, onOpenQueue = () => {}, queueOpen = false }: HomeProps) {
  const { showToast } = useToast()
  const [tab, setTab] = useState(() => {
    try { return localStorage.getItem('home.tab') === 'library' ? 'library' : 'notebooks' }
    catch { return 'notebooks' }
  })
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [recentNotebooks, setRecentNotebooks] = useState<Notebook[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [notebookTag, setNotebookTag] = useState<string>()
  const [notebookFilterTags, setNotebookFilterTags] = useState<StoredTag[]>([])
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
  const [librarySources, setLibrarySources] = useState<LibrarySource[]>([])
  const [libraryLoaded, setLibraryLoaded] = useState(false)
  const [libraryError, setLibraryError] = useState<string>()
  const [librarySort, setLibrarySort] = useState<LibraryListOptions['sort']>('added')
  const [inNoNotebook, setInNoNotebook] = useState(false)
  const [tagId, setTagId] = useState<string>()
  const [filterTags, setFilterTags] = useState<StoredTag[]>([])
  const [libraryQuery, setLibraryQuery] = useState('')
  const [debouncedLibraryQuery, setDebouncedLibraryQuery] = useState('')
  const [openedLibrarySource, setOpenedLibrarySource] = useState<{ data: ViewerSource; sourceId: string }>()
  const [libraryRevision, setLibraryRevision] = useState(0)
  const [importingBibtex, setImportingBibtex] = useState(false)
  const [bibtexImportReport, setBibtexImportReport] = useState<BibtexImportReport>()
  const [checkedSources, setCheckedSources] = useState<string[]>([])
  const selectionAnchor = useRef<string | undefined>(undefined)
  const bulkTags = useLibraryBulkTags(setLibraryError, finishBulkAction)
  const notebookTransfer = useNotebookTransfer(setLibraryError, () => setLibraryRevision(value => value + 1), finishBulkAction)
  const notebookTags = useNotebookTagPicker(setLoadError, (id, tags, catalog) => {
    setNotebooks(items => items.map(item => item.id === id ? { ...item, tags } : item))
    setRecentNotebooks(items => items.map(item => item.id === id ? { ...item, tags } : item))
    setNotebookFilterTags([...catalog].sort((a, b) => a.name.localeCompare(b.name)))
  })
  const sourceTags = useSourceTagPicker(setLibraryError, () => setLibraryRevision(value => value + 1))
  const bibliographic = useBibliographicDetails(setLibraryError, () => setLibraryRevision(value => value + 1))
  const duplicateCompare = useDuplicateCompare(setLibraryError, () => setLibraryRevision(value => value + 1))
  const libraryDeletion = useLibraryDeletion(setLibraryError, id => {
    setLibrarySources(items => items.filter(item => item.id !== id))
    setLibraryRevision(value => value + 1)
  }, finishBulkAction)
  const [sourceToRename, setSourceToRename] = useState<LibrarySource>()
  const [sourceTitle, setSourceTitle] = useState('')
  const [sourceTitleError, setSourceTitleError] = useState<string>()
  const [sourceSaveError, setSourceSaveError] = useState<string>()
  const [savingSourceTitle, setSavingSourceTitle] = useState(false)
  const libraryGrid = useRef<HTMLDivElement>(null)
  const libraryViewer = useRef<HTMLDivElement>(null)

  function resetSelection() {
    setCheckedSources([])
    selectionAnchor.current = undefined
  }

  function clearSelection() {
    resetSelection()
    libraryGrid.current?.focus()
  }

  function finishBulkAction() {
    clearSelection()
    setLibraryRevision(value => value + 1)
  }

  function checkSource(id: string, checked: boolean, shiftKey: boolean) {
    const anchor = librarySources.findIndex(item => item.id === selectionAnchor.current)
    const index = librarySources.findIndex(item => item.id === id)
    const ids = shiftKey && anchor !== -1
      ? librarySources.slice(Math.min(anchor, index), Math.max(anchor, index) + 1).map(item => item.id)
      : [id]
    setCheckedSources(current => checked ? [...new Set([...current, ...ids])] : current.filter(item => !ids.includes(item)))
    selectionAnchor.current = id
  }

  useEffect(() => {
    if (openedLibrarySource) libraryViewer.current?.querySelector('button')?.focus()
    else libraryGrid.current?.focus()
  }, [openedLibrarySource])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedLibraryQuery(libraryQuery), 150)
    return () => window.clearTimeout(timer)
  }, [libraryQuery])

  useEffect(() => {
    if (tab !== 'library') return
    let active = true
    const refresh = () => {
      void window.citadex.library.listLibrary({ sort: librarySort, query: debouncedLibraryQuery, inNoNotebook, ...(tagId ? { tagId } : {}) }).then(items => {
        if (active) { setLibrarySources(items); setLibraryLoaded(true); setLibraryError(undefined) }
      }).catch(() => {
        if (active) setLibraryError('Could not load your Library. Try again.')
      })
    }
    const unsubscribe = window.citadex.library.onStateChange(refresh)
    refresh()
    return () => { active = false; unsubscribe() }
  }, [tab, librarySort, debouncedLibraryQuery, inNoNotebook, tagId, libraryRevision])

  useEffect(() => {
    if (tab !== 'library') return
    let active = true
    void window.citadex.tags.list('source').then(tags => { if (active) setFilterTags(tags) })
      .catch(() => { if (active) setLibraryError('Could not load Source tags. Try again.') })
    return () => { active = false }
  }, [tab, libraryRevision])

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

  useEffect(() => {
    let active = true
    void window.citadex.tags.list('notebook').then(tags => { if (active) setNotebookFilterTags(tags) })
      .catch(() => { if (active) setLoadError('Could not load Notebook tags. Try again.') })
    return () => { active = false }
  }, [])

  const visibleNotebooks = notebooks.filter(item => (!activeProject || item.projectId === activeProject) && (!notebookTag || item.tags.includes(notebookTag)))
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

  function changeTab(value: string) {
    resetSelection()
    setTab(value)
    try { localStorage.setItem('home.tab', value) } catch { /* Storage may be unavailable. */ }
  }

  function changeLibraryQuery(value: string) {
    resetSelection()
    setLibraryQuery(value)
  }

  function changeLibrarySort(value: LibraryListOptions['sort']) {
    resetSelection()
    setLibrarySort(value)
  }

  function changeLibraryTag(value: string | undefined) {
    resetSelection()
    setTagId(value)
  }

  function toggleInNoNotebook() {
    resetSelection()
    setInNoNotebook(value => !value)
  }

  function clearLibraryFilters() {
    resetSelection()
    setLibraryQuery('')
    setInNoNotebook(false)
    setTagId(undefined)
  }

  async function exportBibtex(selection: { sourceIds: string[] } | { all: true }) {
    try {
      const result = await window.citadex.library.exportBibtex(selection)
      if (!result) return
      const fileName = result.path.split(/[\\/]/).at(-1) ?? result.path
      showToast({ message: `Exported ${result.count} ${result.count === 1 ? 'Source' : 'Sources'} to ${fileName}` })
    } catch {
      showToast({ message: 'Could not export BibTeX. Try again.', tone: 'danger' })
    }
  }

  async function importBibtex() {
    setImportingBibtex(true)
    showToast({ message: 'Importing BibTeX…', icon: 'loader' })
    try {
      const report = await window.citadex.library.importBibtex()
      if (report) setBibtexImportReport(report)
    } catch {
      showToast({ message: 'Could not import BibTeX. Try again.', tone: 'danger' })
    } finally {
      setImportingBibtex(false)
    }
  }

  function actions(notebook: Notebook, slot = 'all') {
    const triggerKey = `${slot}:${notebook.id}`
    return <Menu label={`More options for ${notebook.title}`} triggerIcon="more" triggerContext={notebook.title} align="end" triggerRef={node => { if (node) notebookTags.triggers.current.set(triggerKey, node); else notebookTags.triggers.current.delete(triggerKey) }} onCloseAutoFocus={notebookTags.onMenuCloseAutoFocus} items={[
      { label: 'Rename', onSelect: () => startRename(notebook) },
    { label: 'Tags', onSelect: () => void notebookTags.open(notebook.id, triggerKey) },
      { label: 'Move to project', onSelect: () => setMovingNotebook(notebook) },
      { type: 'separator' },
      { label: 'Delete', danger: true, onSelect: () => setDeleteNotebookTarget(notebook) },
    ]} />
  }

  function projectActions(project: Project) {
    return <Menu label={`More options for ${project.name}`} triggerIcon="more" triggerContext={project.name} align="end" items={[
      { label: 'Rename', onSelect: () => startProject(project) },
      { label: 'Change colour', onSelect: () => startProject(project) },
      { type: 'separator' },
      { label: 'Delete', danger: true, onSelect: () => setDeleteTarget(project) },
    ]} />
  }

  async function openLibrarySource(id: string) {
    try { setOpenedLibrarySource({ data: await window.citadex.library.viewerSource(id), sourceId: id }) }
    catch { setLibraryError('Could not open the Source. Try again.') }
  }

  async function enrichSource(item: LibrarySource) {
    try {
      await window.citadex.library.enrichNow(item.id)
      showToast({ message: `Enriching ${item.title} in the background` })
    } catch { showToast({ message: `Could not enrich ${item.title}. Try again.`, tone: 'danger' }) }
  }

  async function saveSourceTitle() {
    if (!sourceToRename) return
    if (!sourceTitle.trim()) { setSourceTitleError('Enter a Source title'); return }
    setSourceTitleError(undefined)
    setSourceSaveError(undefined)
    setSavingSourceTitle(true)
    try {
      await window.citadex.library.rename(sourceToRename.id, sourceTitle)
      setSourceToRename(undefined)
      setLibraryRevision(value => value + 1)
    } catch { setSourceSaveError('Could not rename the Source. Try again.') }
    finally { setSavingSourceTitle(false) }
  }

  if (openedLibrarySource) return <div ref={libraryViewer} className="fixed inset-0" data-area="home">
    <SourceViewer title={openedLibrarySource.data.title} kind={openedLibrarySource.data.kind} sourceId={openedLibrarySource.sourceId} enrichment={librarySources.find(source => source.id === openedLibrarySource.sourceId)?.enrichment} backLabel="Back to Library" onBack={() => setOpenedLibrarySource(undefined)} file={openedLibrarySource.data.kind === 'pdf' ? openedLibrarySource.data.url : undefined} blocks={openedLibrarySource.data.kind === 'text' ? openedLibrarySource.data.blocks : undefined} missingMessage={openedLibrarySource.data.kind === 'missing' ? openedLibrarySource.data.message : undefined} />
  </div>

  return <div data-area="home">
    {selectedProject ? <header className="app-bar" data-area="app-bar">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={() => setActiveProject(undefined)} />
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 truncate">{selectedProject.name}</h1>
      </div>
      <div className="app-bar-end"><IconButton icon="queue" label="Queue" aria-label={queueCount === 0 ? 'Queue' : `Queue, ${queueCount} ${queueCount === 1 ? 'Job' : 'Jobs'}`} aria-expanded={queueOpen} className="relative" onClick={onOpenQueue}>{queueCount > 0 && <Badge tone="count" aria-hidden="true" className="absolute right-0 top-0">{queueCount > 99 ? '99+' : queueCount}</Badge>}</IconButton>{projectActions(selectedProject)}</div>
    </header> : <AppBar queueCount={queueCount} onOpenQueue={onOpenQueue} queueOpen={queueOpen} tabs={<Tabs label="Home views" value={tab} onChange={changeTab} items={[{ value: 'notebooks', label: 'Notebooks' }, { value: 'library', label: 'Library' }]} />} search={tab === 'library' ? <SearchField label="Search your Library" value={libraryQuery} onChange={changeLibraryQuery} /> : undefined} end={<><IconButton icon="trash" label="Trash" onClick={onTrash} /><IconButton icon="settings" label="Settings" onClick={onSettings} /></>} />}
    <main className="mx-auto w-full max-w-content-max px-6 py-8 max-compact:px-4" data-area={tab === 'library' ? 'home-library' : activeProject ? 'project-view' : 'home-notebooks'}>
      {tab === 'library' ? <section className="flex min-w-0 flex-col gap-6" aria-labelledby="library-title" onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented && checkedSources.length) { event.preventDefault(); clearSelection() }
      }}>
        <h1 id="library-title" className="cx-text-page-title m-0">Library</h1>
        <div className="flex flex-wrap items-end gap-4">
          <Select label="Sort Library" value={librarySort} onChange={event => changeLibrarySort(event.target.value as LibraryListOptions['sort'])} options={[{ value: 'added', label: 'Date added' }, { value: 'title', label: 'Title' }]} />
          <Menu label="More options for Library" triggerIcon="more" triggerContext="Library" align="end" items={[{ label: 'Export whole Library as BibTeX', onSelect: () => void exportBibtex({ all: true }) }, { label: 'Import BibTeX', disabled: importingBibtex, onSelect: () => void importBibtex() }]} />
        </div>
          {checkedSources.length > 0 ? <SelectionBar count={checkedSources.length} total={librarySources.length} onClear={clearSelection} onSelectAll={() => setCheckedSources(librarySources.map(item => item.id))} actions={[{ label: 'Copy to Notebook', onClick: () => void notebookTransfer.openCopyMany(checkedSources) }, { label: 'Tags', onClick: () => { if (document.activeElement instanceof HTMLButtonElement) void bulkTags.open(librarySources.filter(item => checkedSources.includes(item.id)), document.activeElement) } }, { label: 'Delete from Library', variant: 'danger', onClick: () => void libraryDeletion.openMany(checkedSources) }, { label: 'Export BibTeX', onClick: () => void exportBibtex({ sourceIds: checkedSources }) }]} /> : <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Chip selected={!tagId} onClick={() => changeLibraryTag(undefined)}>All</Chip>
          {filterTags.map(tag => <Chip key={tag.id} selected={tagId === tag.id} onClick={() => changeLibraryTag(tag.id)}>{tag.name}</Chip>)}
          <Chip selected={inNoNotebook} onClick={toggleInNoNotebook}>In no Notebook</Chip>
        </div>}
        {libraryError && <p role="alert" className="m-0 text-meta text-danger">{libraryError}</p>}
        {!libraryLoaded && !libraryError && <p className="m-0 text-meta text-ink-muted">Loading Library</p>}
        {libraryLoaded && !libraryError && librarySources.length === 0 && (debouncedLibraryQuery.trim() || inNoNotebook || tagId
          ? <EmptyState title="No Sources match." action={<Button onClick={clearLibraryFilters}>Clear search</Button>}>{null}</EmptyState>
          : <EmptyState icon="book" title="Your Library is empty" action={null}>Sources you add to a Notebook appear here.</EmptyState>)}
        {librarySources.length > 0 && <div ref={libraryGrid} role="grid" aria-label="Library Sources" tabIndex={-1} className="focus-visible:focus-ring">
          {librarySources.map(item => <LibraryRow key={item.id} yourNote={item.yourNote} checked={checkedSources.includes(item.id)} onCheckedChange={(checked, shiftKey) => checkSource(item.id, checked, shiftKey)} title={item.title} icon={item.type === 'pptx' ? 'slides' : item.type === 'xlsx' ? 'spreadsheet' : 'doc'} authors={item.authorsShort} year={item.year} tags={item.tags} notebookCount={item.notebookCount} added={new Date(item.created)} badge={item.possibleDuplicate ? 'Possible duplicate' : item.enrichment?.state === 'queued' || item.enrichment?.state === 'running' ? 'Enriching' : undefined} onCompareDuplicate={() => void duplicateCompare.open(item.id)} onOpen={() => void openLibrarySource(item.id)} actionsTriggerRef={node => { if (node) sourceTags.triggers.current.set(item.id, node); else sourceTags.triggers.current.delete(item.id) }} onActionsCloseAutoFocus={event => { sourceTags.onMenuCloseAutoFocus(event); bibliographic.onMenuCloseAutoFocus(event); libraryDeletion.onMenuCloseAutoFocus(event); notebookTransfer.onMenuCloseAutoFocus(event); duplicateCompare.onMenuCloseAutoFocus(event) }} actions={[
            { label: 'Open', onSelect: () => void openLibrarySource(item.id) },
            ...(item.type === 'pdf' && (!item.enrichment || item.enrichment.state === 'failed') ? [{ label: item.enrichment?.state === 'failed' ? 'Enrich again' : 'Enrich now', onSelect: () => void enrichSource(item) }] : []),
            { label: 'Rename', onSelect: () => { setSourceToRename(item); setSourceTitle(item.userTitle ?? item.title); setSourceTitleError(undefined); setSourceSaveError(undefined) } },
            ...(item.possibleDuplicate ? [{ label: 'Compare possible duplicate', onSelect: () => void duplicateCompare.open(item.id, sourceTags.triggers.current.get(item.id)) }] : []),
            { label: 'Bibliographic details', onSelect: () => void bibliographic.open(item.id, sourceTags.triggers.current.get(item.id)) },
            { label: 'Tags', onSelect: () => void sourceTags.open(item.id) },
            { label: 'Copy to Notebook', onSelect: () => void notebookTransfer.openCopy(item.id, sourceTags.triggers.current.get(item.id)) },
            { type: 'separator' },
            { label: 'Delete from Library', danger: true, onSelect: () => void libraryDeletion.open(item, sourceTags.triggers.current.get(item.id)) },
          ]} />)}
        </div>}
      </section> : <>
      {!activeProject && <section className="mb-10 flex flex-col gap-6" aria-labelledby="projects-title">
        <div className="flex items-center justify-between gap-4"><h2 id="projects-title" className="cx-text-page-title m-0 min-w-0 flex-1">Projects</h2><Button onClick={() => startProject()}>New project</Button></div>
        {projects.length > 0 && <CardGrid>{projects.map(project => <ProjectCard key={project.id} title={project.name} color={project.color} count={notebooks.filter(item => item.projectId === project.id).length} href={`/projects/${encodeURIComponent(project.id)}`} onOpen={() => setActiveProject(project.id)} menu={projectActions(project)} />)}</CardGrid>}
      </section>}
      {!activeProject && loaded && recentNotebooks.length > 0 && <section className="mb-10 flex flex-col gap-6" aria-labelledby="recent-notebooks-title">
        <h2 id="recent-notebooks-title" className="cx-text-page-title m-0">Recent Notebooks</h2>
        <CardGrid>{recentNotebooks.map(notebook => <NotebookCard key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} tags={notebook.tags} color={projects.find(item => item.id === notebook.projectId)?.color ?? 'project-none'} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} menu={actions(notebook, 'recent')} />)}</CardGrid>
      </section>}
      <section className="flex flex-col gap-6" aria-labelledby="notebooks-title">
        <div className="flex items-center gap-4 max-compact:flex-col max-compact:items-stretch">
          {selectedProject ? <h2 id="notebooks-title" className="cx-text-page-title m-0 min-w-0 flex-1">Notebooks</h2> : <h1 id="notebooks-title" className="cx-text-page-title m-0 min-w-0 flex-1">Notebooks</h1>}
          {visibleNotebooks.length > 0 && <div className="flex items-center gap-2 max-compact:w-full max-compact:justify-between">
            <SegmentedControl label="Notebook view" labelHidden value={viewMode} onChange={changeView} options={[
              { value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' },
            ]} />
            <Button variant="primary" onClick={startCreate}>New notebook</Button>
          </div>}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Chip selected={!notebookTag} onClick={() => setNotebookTag(undefined)}>All</Chip>
          {notebookFilterTags.map(tag => <Chip key={tag.id} selected={notebookTag === tag.name} onClick={() => setNotebookTag(tag.name)}>{tag.name}</Chip>)}
        </div>
        {loadError && <p role="alert" className="m-0 text-meta text-danger">{loadError}</p>}
        {!loaded && !loadError && <p className="m-0 text-meta text-ink-muted">Loading Notebooks</p>}
        {loaded && visibleNotebooks.length === 0 && <EmptyState icon="notebook" title={notebookTag ? 'No Notebooks match.' : 'No notebooks yet'} action={<Button variant="primary" onClick={startCreate}>New notebook</Button>}>
          Create a Notebook to keep your Sources and research together.
        </EmptyState>}
        {loaded && visibleNotebooks.length > 0 && viewMode === 'grid' && <CardGrid>
          {visibleNotebooks.map((notebook) => <NotebookCard key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} tags={notebook.tags} color={projects.find(item => item.id === notebook.projectId)?.color ?? 'project-none'} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} menu={actions(notebook)} />)}
        </CardGrid>}
        {loaded && visibleNotebooks.length > 0 && viewMode === 'list' && <List>
          {visibleNotebooks.map((notebook) => <ListRow key={notebook.id} title={notebook.title} meta={notebookMeta(notebook)} leading={<AppIcon icon="notebook" color={projects.find(item => item.id === notebook.projectId)?.color ?? 'project-none'} size="md" />} href={`/notebooks/${encodeURIComponent(notebook.id)}`} onOpen={() => void openNotebook(notebook.id)} trailing={<><div className="flex min-w-0 max-w-(--popover-w) items-center gap-2 list-narrow:hidden">{notebook.tags.slice(0, 2).map(tag => <Tag key={tag}>{tag}</Tag>)}{notebook.tags.length > 2 && <Tag>{`+${notebook.tags.length - 2}`}</Tag>}</div>{actions(notebook)}</>} />)}
        </List>}
      </section>
      </>}
    </main>
    <TagPicker {...sourceTags.picker} />
    <TagPicker {...bulkTags.picker} />
    <TagPicker {...notebookTags.picker} />
    {libraryDeletion.dialog}
    {duplicateCompare.dialog}
    {notebookTransfer.dialog}
    {bibtexImportReport && <Dialog size="sm" open title="BibTeX import" onClose={() => setBibtexImportReport(undefined)} footer={<Button variant="primary" onClick={() => { setBibtexImportReport(undefined); setLibraryRevision(value => value + 1) }}>Done</Button>}>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-body">{bibtexImportReport.matched} matched · {bibtexImportReport.imported} imported · {bibtexImportReport.skipped.length} skipped</p>
        {bibtexImportReport.skipped.length > 0 && <List>
          {bibtexImportReport.skipped.map(entry => <ListRow key={entry.key} title={entry.title || entry.key} trailing={<p className="m-0 text-meta text-ink-muted">{entry.reason}</p>} />)}
        </List>}
      </div>
    </Dialog>}
    {bibliographic.fields && <Dialog size="lg" open title="Bibliographic details" onClose={bibliographic.saving ? undefined : bibliographic.close} footer={<>
      <Button variant="ghost" disabled={bibliographic.saving} onClick={bibliographic.close}>Cancel</Button>
      <Button variant="primary" loading={bibliographic.saving} onClick={() => void bibliographic.save()}>Save details</Button>
    </>}>
      <DetailsFields {...bibliographic.fields} />
      {bibliographic.error && <p role="alert" className="m-0 text-meta text-danger">{bibliographic.error}</p>}
    </Dialog>}
    {sourceToRename && <Dialog size="sm" open title="Rename Source" onClose={savingSourceTitle ? undefined : () => setSourceToRename(undefined)} footer={<>
      <Button variant="ghost" disabled={savingSourceTitle} onClick={() => setSourceToRename(undefined)}>Cancel</Button>
      <Button variant="primary" loading={savingSourceTitle} onClick={() => void saveSourceTitle()}>Save source title</Button>
    </>}>
      <TextField data-autofocus label="Source title" disabled={savingSourceTitle} error={sourceTitleError} value={sourceTitle} onChange={event => setSourceTitle(event.currentTarget.value)} />
      {sourceSaveError && <p role="alert" className="m-0 text-meta text-danger">{sourceSaveError}</p>}
    </Dialog>}
    {editing && <Dialog size="sm" open title={editing === 'new' ? 'New notebook' : 'Rename notebook'} onClose={saving ? undefined : () => setEditing(null)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveNotebook()}>{editing === 'new' ? 'Create notebook' : 'Save notebook'}</Button>
    </>}>
      <TextField label="Title" disabled={saving} error={titleError} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
      {saveError && <p role="alert" className="m-0 text-meta text-danger">{saveError}</p>}
    </Dialog>}
    {projectEditor && <Dialog size="md" open title={projectEditor === 'new' ? 'New project' : 'Edit project'} onClose={() => setProjectEditor(null)} footer={<><Button variant="ghost" onClick={() => setProjectEditor(null)}>Cancel</Button><Button variant="primary" onClick={() => void saveProject()}>{projectEditor === 'new' ? 'Create project' : 'Save project'}</Button></>}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><TextField label="Name" value={projectName} onChange={event => setProjectName(event.currentTarget.value)} /></div>
        <div className="flex h-13 shrink-0 items-center"><ColorPicker label="Project colour" value={projectColor} onChange={setProjectColor} /></div>
      </div>
    </Dialog>}
    {deleteTarget && <Dialog size="md" open title={`Delete ${deleteTarget.name}`} onClose={() => setDeleteTarget(null)} footer={<><Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="warning" onClick={() => void deleteProject('ungroup')}>Keep Notebooks</Button><Button variant="danger" onClick={() => void deleteProject('delete-notebooks')}>Delete Notebooks</Button></>}><p className="m-0 text-body">Delete this Project and either move its Notebooks to no Project or send them to Trash.</p></Dialog>}
    {movingNotebook && <Dialog size="sm" open title="Move to project" onClose={() => setMovingNotebook(null)} footer={<Button variant="ghost" onClick={() => setMovingNotebook(null)}>Cancel</Button>}><div className="flex flex-col gap-2"><Button onClick={() => { void window.citadex.workspace.moveToProject(movingNotebook.id, null).then(updated => { setNotebooks(items => items.map(item => item.id === updated.id ? updated : item)); updateRecent(updated); setMovingNotebook(null) }) }}>No project</Button>{projects.map(project => <Button key={project.id} onClick={() => { void window.citadex.workspace.moveToProject(movingNotebook.id, project.id).then(updated => { setNotebooks(items => items.map(item => item.id === updated.id ? updated : item)); updateRecent(updated); setMovingNotebook(null) }) }}>{project.name}</Button>)}</div></Dialog>}
    {deleteNotebookTarget && <Dialog size="sm" open title="Move Notebook to Trash" onClose={() => setDeleteNotebookTarget(null)} footer={<><Button variant="ghost" onClick={() => setDeleteNotebookTarget(null)}>Cancel</Button><Button variant="danger" onClick={() => { void window.citadex.workspace.deleteNotebook(deleteNotebookTarget.id).then(() => { setNotebooks(items => items.filter(item => item.id !== deleteNotebookTarget.id)); setRecentNotebooks(items => items.filter(item => item.id !== deleteNotebookTarget.id)); setDeleteNotebookTarget(null) }) }}>Move to Trash</Button></>}><p className="m-0 text-body">This Notebook will stay in Trash for 30 days.</p></Dialog>}
  </div>
}

export function Home(props: HomeProps) {
  return <ToastProvider><HomeView {...props} /></ToastProvider>
}
