import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Artifact, Chat, LibrarySearchSource, Note, NoteCitation, Notebook, Podcast, Source, SourceImportOutcome, ViewerSource } from '../../shared/citadex'
import type { ChatMessage as StoredChatMessage, ChatProgress } from '../../shared/chat'
import type { Job } from '../../shared/jobs'
import type { SlidesArtifact } from '../../shared/slides'
import type { VideoArtifact } from '../../shared/video'
import { DeepDiveSheet } from './DeepDiveSheet'
import { SlidesSheet } from './SlidesSheet'
import { SlidesView } from './SlidesView'
import { VideoView } from './VideoView'
import { VideoSheet } from './VideoSheet'
import { toolForJobType } from './tools'
import { PodcastView } from './PodcastView'
import { useSourceTagPicker } from './useSourceTagPicker'
import { useNotebookTagPicker } from './useNotebookTagPicker'
import { useBibliographicDetails } from './useBibliographicDetails'
import { useLibraryDeletion } from './useLibraryDeletion'
import { useNotebookTransfer } from './useNotebookTransfer'
import { useDuplicateCompare } from './useDuplicateCompare'
import { useQueueActions } from './useQueueActions'
import { Alert, Button, ChatMessage, Checkbox, CitationChip, Composer, DetailsFields, Dialog, Dropzone, EmptyState, IconButton, List, ListRow, Menu, NoteEditor, OutputRow, Panel, PanelHeader, PanelSection, QueueButton, ResizableSplit, SearchField, SourceRow, SourceViewer, StudioGrid, StudioTile, Tag, TagSummary, TagPicker, TextField, ToastProvider, TruncatedText, useToast, type ChatStep, type ChatUnit, type Citation, type MenuItem } from './components'
import { otherVideoFormat, startVideoVersion, videoFormatLabels } from './lib/start-video-version'

const deepDiveTool = toolForJobType('deep-dive')
const slidesTool = toolForJobType('slides')
const videoTool = toolForJobType('video')

function usePanelLayout() {
  const [queries] = useState(() => {
    const styles = getComputedStyle(document.documentElement)
    return ['--breakpoint-panel-stack', '--breakpoint-panel-expanded'].map(token => {
      const breakpoint = styles.getPropertyValue(token).trim()
      return breakpoint && typeof window.matchMedia === 'function' ? window.matchMedia(`(width < ${breakpoint})`) : undefined
    })
  })
  const subscribe = useCallback((onChange: () => void) => {
    queries.forEach(query => query?.addEventListener('change', onChange))
    return () => { queries.forEach(query => query?.removeEventListener('change', onChange)) }
  }, [queries])
  return useSyncExternalStore(subscribe, () => queries[0]?.matches ? 'stacked' : queries[1]?.matches ? 'narrow' : 'expanded')
}

type SourceLocation = { sourceId: string; page?: number; quote?: string }
type NotebookScreenProps = { notebook: Notebook; onBack: () => void; onRename: (notebook: Notebook) => void; onDelete: () => void; source?: SourceLocation; openPodcastId?: string }

function mergeJob(items: Job[], job: Job): Job[] {
  const index = items.findIndex(item => item.id === job.id)
  return index < 0 ? [job, ...items] : items.map((item, itemIndex) => itemIndex === index ? job : item)
}

function unavailableSource(source?: Source): ViewerSource {
  return { kind: 'missing', title: source?.title ?? 'Source', fileName: source?.originalFilename ?? 'Source',
    message: source ? `Can't find ${source.originalFilename} at ${source.storedPath}` : "Can't open this Source" }
}

function NotebookView({ notebook: initialNotebook, onBack, onRename, onDelete, source: openAt, openPodcastId }: NotebookScreenProps) {
  const [notebook, setNotebook] = useState(initialNotebook)
  const [chats, setChats] = useState<Chat[]>([])
  const [openedNote, setOpenedNote] = useState<Note>()
  const [noteEditorVersion, setNoteEditorVersion] = useState(0)
  const [citationCache] = useState(() => new Map<string, Promise<NoteCitation | null>>())
  const [openedNoteCitations, setOpenedNoteCitations] = useState<{ id: string; data: NoteCitation | null }[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [openedPodcast, setOpenedPodcast] = useState<Podcast>()
  const [openedSlides, setOpenedSlides] = useState<SlidesArtifact>()
  const [openedVideo, setOpenedVideo] = useState<VideoArtifact>()
  const openedVideoId = useRef<string | undefined>(undefined)
  useEffect(() => { openedVideoId.current = openedVideo?.id }, [openedVideo?.id])
  const [slidesOpen, setSlidesOpen] = useState(false)
  const [videoOpen, setVideoOpen] = useState(false)
  const [videoDeck, setVideoDeck] = useState<Artifact>()
  const [artifactToRename, setArtifactToRename] = useState<Artifact>()
  const [artifactTitle, setArtifactTitle] = useState('')
  const [artifactToDelete, setArtifactToDelete] = useState<Artifact>()
  const [videoFormats, setVideoFormats] = useState<Record<string, VideoArtifact['formats'] | undefined>>({})
  const [noteSources, setNoteSources] = useState<Record<string, Source | null | undefined>>({})
  const lastNote = useRef<Note>(undefined)
  const [chat, setChat] = useState<Chat>()
  const [messages, setMessages] = useState<StoredChatMessage[]>([])
  const [pendingAnswer, setPendingAnswer] = useState<{ question: string; state: 'waiting' | 'steps' | 'failed'; steps: ChatStep[]; waitingFor?: string; error?: string }>()
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(initialNotebook.title)
  const [chatTitle, setChatTitle] = useState('')
  const [chatToRename, setChatToRename] = useState<Chat>()
  const [chatToDelete, setChatToDelete] = useState<Chat>()
  const [noteToRename, setNoteToRename] = useState<Note>()
  const [noteTitle, setNoteTitle] = useState('')
  const [error, setError] = useState<string>()
  const sourceTags = useSourceTagPicker(setError)
  const notebookTags = useNotebookTagPicker(setError, (_id, tags) => setNotebook(item => ({ ...item, tags })))
  const bibliographic = useBibliographicDetails(setError, async () => {
    try { setSources(await window.citadex.library.listNotebookSources(notebook.id)) }
    catch { setError('Could not refresh Sources. Reopen this Notebook to try again.') }
  })
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sources, setSources] = useState<(Source & { possibleDuplicate?: boolean })[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [jobsError, setJobsError] = useState(false)
  const [deepDiveOpen, setDeepDiveOpen] = useState(false)
  const [openedSource, setOpenedSource] = useState<{ data: ViewerSource; sourceId?: string; page?: number; quote?: string; unavailable?: boolean }>()
  const viewerData = openedSource?.unavailable ? unavailableSource(sources.find(item => item.id === openedSource.sourceId)) : openedSource?.data
  const chatLog = useRef<HTMLDivElement>(null)
  const chatScrollPosition = useRef(0)
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [addingSources, setAddingSources] = useState(false)
  const [sourceToRename, setSourceToRename] = useState<Source>()
  const [sourceTitle, setSourceTitle] = useState('')
  const [searchingLibrary, setSearchingLibrary] = useState(false)
  const [libraryQuery, setLibraryQuery] = useState('')
  const [libraryResults, setLibraryResults] = useState<LibrarySearchSource[]>([])
  const [skippedFiles, setSkippedFiles] = useState<{ name: string; reason: string }[]>([])
  const [keepNotebookOnly, setKeepNotebookOnly] = useState(false)
  const [sourceToLocate, setSourceToLocate] = useState<Source>()
  const [changedLocatePath, setChangedLocatePath] = useState<string>()
  const [orphanedSource, setOrphanedSource] = useState<Source>()
  const [dontAskAgain, setDontAskAgain] = useState(false)
  const [savingOrphan, setSavingOrphan] = useState(false)
  const [orphanError, setOrphanError] = useState<string>()
  const { showToast } = useToast()
  const queueActions = useQueueActions({ jobs, onDismissJob: () => {}, onOpenJob: () => {} })
  const duplicateCompare = useDuplicateCompare(setError, async replacedSourceId => {
    if (replacedSourceId) setOpenedSource(current => current?.sourceId === replacedSourceId ? undefined : current)
    try { setSources(await window.citadex.library.listNotebookSources(notebook.id)) }
    catch { setError('Could not refresh Sources. Reopen this Notebook to try again.') }
  })
  const notebookTransfer = useNotebookTransfer(setError, async (action, sourceId) => {
    if (action === 'move') {
      setSelectedSources(items => items.filter(id => id !== sourceId))
      setOpenedSource(current => current?.sourceId === sourceId ? undefined : current)
    }
    try { setSources(await window.citadex.library.listNotebookSources(notebook.id)) }
    catch { setError('Could not refresh Sources. Reopen this Notebook to try again.') }
  })
  const libraryDeletion = useLibraryDeletion(setError, id => {
    setSources(items => items.filter(item => item.id !== id))
    setSelectedSources(items => items.filter(item => item !== id))
    setOpenedSource(current => current?.sourceId === id ? undefined : current)
  })
  const panelLayout = usePanelLayout()
  const sourcesStorageKey = `notebook.${notebook.id}.sources-panel`
  const [sourcesChoice, setSourcesChoice] = useState<boolean | undefined>(() => {
    try {
      const stored = localStorage.getItem(sourcesStorageKey)
      return stored === 'collapsed' ? true : stored === 'expanded' ? false : undefined
    } catch { return undefined }
  })
  const sourcesCollapsed = panelLayout !== 'stacked' && (sourcesChoice ?? false)
  const studioStorageKey = `notebook.${notebook.id}.studio-panel`
  const [studioChoice, setStudioChoice] = useState<boolean | undefined>(() => {
    try {
      const stored = localStorage.getItem(studioStorageKey)
      return stored === 'collapsed' ? true : stored === 'expanded' ? false : undefined
    } catch { return undefined }
  })
  const studioCollapsed = panelLayout !== 'stacked' && (studioChoice ?? panelLayout === 'narrow')

  useEffect(() => {
    let active = true
    const changes = new Map<string, Job>()
    const unsubscribe = window.citadex.jobs.onStateChange(job => {
      if (!active || job.notebookId !== notebook.id) return
      changes.set(job.id, job)
      setJobs(items => mergeJob(items, job).filter(item => item.state !== 'cancelled'))
    })
    void window.citadex.jobs.list(notebook.id).then(items => {
      if (active) setJobs([...changes.values()].reduce(mergeJob, items).filter(item => item.state !== 'cancelled'))
    }).catch(() => { if (active) setJobsError(true) })
    return () => { active = false; unsubscribe() }
  }, [notebook.id])

  useEffect(() => {
    let active = true
    let request = 0
    const refresh = () => {
      const current = ++request
      void window.citadex.artifacts.list(notebook.id).then(items => {
        if (active && request === current) setArtifacts(items)
      }).catch(() => { if (active) showToast({ message: 'Could not load podcasts. Reopen this Notebook to try again.', tone: 'danger' }) })
    }
    // An open video is read again when its Artifact changes, so a format made later (or a new title) shows without reopening it.
    const refreshOpenedVideo = () => {
      const id = openedVideoId.current
      if (id) void window.citadex.artifacts.getVideo(id).then(loaded => {
        if (!active || openedVideoId.current !== id) return
        setOpenedVideo(current => current?.id === id && current.title === loaded.title && current.formats.landscape === loaded.formats.landscape && current.formats.portrait === loaded.formats.portrait ? current : loaded)
      }).catch(() => {})
    }
    const unsubscribe = window.citadex.artifacts.onChanged(id => { if (id === notebook.id) { refresh(); refreshOpenedVideo() } })
    refresh()
    return () => { active = false; unsubscribe() }
  }, [notebook.id, showToast])

  async function createNote() {
    try {
      const created = await window.citadex.workspace.createNote(notebook.id)
      setNotes(items => [created, ...items])
      await openNote(created.id)
    } catch { showToast({ message: 'Could not create this Note. Try again.', tone: 'danger' }) }
  }

  async function openPodcast(id: string) {
    try {
      const loaded = await window.citadex.artifacts.getPodcast(id)
      setOpenedSource(undefined)
      setOpenedNote(undefined)
      setOpenedPodcast(loaded)
      setOpenedSlides(undefined)
      setOpenedVideo(undefined)
    } catch { showToast({ message: 'Could not open this podcast. Try again.', tone: 'danger' }) }
  }

  async function openSlides(id: string) {
    try {
      const loaded = await window.citadex.artifacts.getSlides(id)
      setOpenedSource(undefined)
      setOpenedNote(undefined)
      setOpenedPodcast(undefined)
      setOpenedSlides(loaded)
      setOpenedVideo(undefined)
    } catch { showToast({ message: 'Could not open this slide deck. Try again.', tone: 'danger' }) }
  }

  async function openVideo(id: string) {
    try {
      const loaded = await window.citadex.artifacts.getVideo(id)
      setOpenedSource(undefined)
      setOpenedNote(undefined)
      setOpenedPodcast(undefined)
      setOpenedSlides(undefined)
      setOpenedVideo(loaded)
    } catch { showToast({ message: 'Could not open this video. Try again.', tone: 'danger' }) }
  }

  useEffect(() => {
    if (openPodcastId) void window.citadex.artifacts.getPodcast(openPodcastId).then(loaded => {
      setOpenedSource(undefined)
      setOpenedNote(undefined)
      setOpenedPodcast(loaded)
      setOpenedVideo(undefined)
    }).catch(() => {})
  }, [openPodcastId])

  const artifactNoun = (artifact: Artifact) => artifact.kind === 'podcast' ? 'podcast' : artifact.kind === 'slides' ? 'slide deck' : 'video'
  const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

  async function saveArtifactTitle() {
    if (!artifactToRename) return
    const noun = artifactNoun(artifactToRename)
    if (!artifactTitle.trim()) { setError(`Enter a ${noun} title`); return }
    setSaving(true)
    try {
      const title = artifactTitle.trim()
      await window.citadex.artifacts.rename(artifactToRename.id, title)
      setArtifacts(items => items.map(item => item.id === artifactToRename.id ? { ...item, title } : item))
      setOpenedPodcast(item => item?.id === artifactToRename.id ? { ...item, title } : item)
      setOpenedSlides(item => item?.id === artifactToRename.id ? { ...item, title } : item)
      setOpenedVideo(item => item?.id === artifactToRename.id ? { ...item, title } : item)
      setArtifactToRename(undefined)
      setError(undefined)
    } catch { setError(`Could not rename the ${noun}. Try again.`) }
    finally { setSaving(false) }
  }

  async function loadVideoFormats(id: string) {
    try {
      const loaded = await window.citadex.artifacts.getVideo(id)
      setVideoFormats(items => ({ ...items, [id]: loaded.formats }))
    } catch { showToast({ message: 'Could not check which formats this video has. Try again.', tone: 'danger' }) }
  }

  async function exportArtifact(run: () => Promise<unknown>) {
    try { await run() }
    catch (cause) { showToast({ message: cause instanceof Error ? cause.message : 'Try exporting again and choose another save location.', tone: 'danger' }) }
  }

  // One ⋯ menu shape for every finished Artifact (OutputRow.md): Rename, that kind's exports and actions, a separator, Delete.
  function artifactMenu(artifact: Artifact, triggerSize?: 'xs') {
    const formats = videoFormats[artifact.id]
    const saved = (['landscape', 'portrait'] as const).filter(format => formats?.[format])
    const kindItems: MenuItem[] = artifact.kind === 'slides' ? [
      { label: 'Export as PPTX', onSelect: () => { void exportArtifact(() => window.citadex.artifacts.exportSlides(artifact.id, 'pptx')) } },
      { label: 'Export as PDF', onSelect: () => { void exportArtifact(() => window.citadex.artifacts.exportSlides(artifact.id, 'pdf')) } },
      { label: 'Make video', onSelect: () => { setVideoDeck(artifact); setVideoOpen(true) } },
    ] : artifact.kind === 'video' ? (
      !formats ? [{ label: 'Export MP4', disabled: true }]
        : saved.length > 1 ? saved.map(format => ({ label: `Export MP4 (${videoFormatLabels[format]})`, onSelect: () => { void exportArtifact(() => window.citadex.artifacts.exportVideo(artifact.id, format)) } }))
        : saved.length === 1 ? [
          { label: 'Export MP4', onSelect: () => { void exportArtifact(() => window.citadex.artifacts.exportVideo(artifact.id, saved[0])) } },
          { label: `Make ${videoFormatLabels[otherVideoFormat(saved[0])]} version`, onSelect: () => { void startVideoVersion(artifact, otherVideoFormat(saved[0]), showToast) } },
        ] : []
    ) : []
    return <Menu label={`More options for ${artifact.title}`} triggerIcon="more" triggerContext={artifact.title} triggerSize={triggerSize} align="end"
      onOpenChange={open => { if (open && artifact.kind === 'video') void loadVideoFormats(artifact.id) }}
      items={[
        { label: 'Rename', onSelect: () => { setArtifactTitle(artifact.title); setArtifactToRename(artifact); setError(undefined) } },
        ...kindItems,
        { type: 'separator' },
        { label: 'Delete', danger: true, onSelect: () => { setArtifactToDelete(artifact); setError(undefined) } },
      ]} />
  }

  async function deleteArtifact(artifact: Artifact) {
    setSaving(true)
    const noun = artifactNoun(artifact)
    try {
      await window.citadex.artifacts.trash(artifact.id)
      setArtifacts(items => items.filter(item => item.id !== artifact.id))
      setOpenedPodcast(item => item?.id === artifact.id ? undefined : item)
      setOpenedSlides(item => item?.id === artifact.id ? undefined : item)
      setOpenedVideo(item => item?.id === artifact.id ? undefined : item)
      setArtifactToDelete(undefined)
      showToast({ message: `${capitalized(noun)} moved to Trash`, action: 'Undo', onAction: () => { void restoreArtifact(artifact) } })
    } catch { setError(`Could not move the ${noun} to Trash. Try again.`) }
    finally { setSaving(false) }
  }

  async function restoreArtifact(artifact: Artifact) {
    try {
      await window.citadex.workspace.restoreTrashItem(artifact.id)
      setArtifacts(await window.citadex.artifacts.list(notebook.id))
    } catch { showToast({ message: `Could not restore the ${artifactNoun(artifact)}. Try again.`, tone: 'danger' }) }
  }

  async function loadNoteSource(noteId: string) {
    setNoteSources(items => ({ ...items, [noteId]: undefined }))
    try {
      const source = await window.citadex.workspace.noteSource(noteId)
      setNoteSources(items => ({ ...items, [noteId]: source }))
    } catch { showToast({ message: 'Could not check this Note’s Source. Try again.', tone: 'danger' }) }
  }

  async function saveNoteSource(noteId: string) {
    const updating = Boolean(noteSources[noteId])
    try {
      const source = updating
        ? await window.citadex.workspace.updateNoteSource(noteId)
        : await window.citadex.workspace.turnNoteIntoSource(noteId)
      setNoteSources(items => ({ ...items, [noteId]: source }))
      showToast({ message: updating ? 'Source updated' : 'Added to your Library as a Source' })
      try { setSources(await window.citadex.library.listNotebookSources(notebook.id)) }
      catch { setError('Could not refresh Sources. Reopen this Notebook to try again.') }
    } catch { showToast({ message: updating ? 'Could not update this Source. Try again.' : 'Could not turn this Note into a Source. Try again.', tone: 'danger' }) }
  }

  async function saveAnswer(messageId: string, noteId?: string) {
    try {
      const saved = noteId
        ? await window.citadex.workspace.appendAnswerToNote(messageId, noteId)
        : await window.citadex.workspace.saveAnswerToNewNote(messageId)
      updateNote(saved)
      if (openedNote?.id === saved.id) {
        await openNote(saved.id)
        setNoteEditorVersion(version => version + 1)
      }
      showToast({ message: `Saved to ${saved.title}`, action: 'Open', onAction: () => { void openNote(saved.id) } })
      setNotes(await window.citadex.workspace.listNotes(notebook.id))
    } catch { showToast({ message: 'Could not save this answer to a Note. Try again.', tone: 'danger' }) }
  }

  async function openNote(id: string) {
    try {
      const loaded = lastNote.current?.id === id ? lastNote.current : await window.citadex.workspace.getNote(id)
      if (!loaded) throw new Error('Note not found')
      const ids = [...new Set(Array.from(loaded.markdown.matchAll(/\[\[cite:([^\]\r\n]+)\]\]/g), match => match[1]))]
      // Resolve before mounting so TipTap's citation callback has the data at first paint.
      const citations = await Promise.all(ids.map(async citationId => {
        let pending = citationCache.get(citationId)
        if (!pending) {
          pending = window.citadex.workspace.noteCitation(citationId)
          citationCache.set(citationId, pending)
        }
        return { id: citationId, data: await pending }
      }))
      setOpenedNoteCitations(citations)
      lastNote.current = loaded
      setOpenedSource(undefined)
      setOpenedNote(loaded)
      setOpenedPodcast(undefined)
      setOpenedSlides(undefined)
      setOpenedVideo(undefined)
    } catch { showToast({ message: 'Could not open this Note. Try again.', tone: 'danger' }) }
  }

  function updateNote(updated: Note) {
    if (lastNote.current?.id === updated.id) lastNote.current = updated
    setNotes(items => items.map(item => item.id === updated.id ? updated : item))
    setOpenedNote(current => current?.id === updated.id ? updated : current)
  }

  async function saveNote(note: Note, markdown: string) {
    updateNote({ ...note, markdown })
    updateNote(await window.citadex.workspace.saveNote(note.id, markdown))
  }

  async function saveNoteTitle() {
    if (!noteToRename) return
    setSaving(true)
    try {
      const updated = await window.citadex.workspace.renameNote(noteToRename.id, noteTitle)
      updateNote(updated)
      setNoteToRename(undefined)
      setError(undefined)
    } catch { setError('Could not rename the Note. Try again.') }
    finally { setSaving(false) }
  }

  async function deleteNote(note: Note) {
    try {
      await window.citadex.workspace.deleteNote(note.id)
      setNotes(items => items.filter(item => item.id !== note.id))
      setOpenedNote(current => current?.id === note.id ? undefined : current)
      if (lastNote.current?.id === note.id) lastNote.current = undefined
      showToast({ message: 'Note moved to Trash', action: 'Undo', onAction: () => { void restoreNote(note.id) } })
    } catch { showToast({ message: 'Could not move the Note to Trash. Try again.', tone: 'danger' }) }
  }

  async function restoreNote(id: string) {
    try {
      await window.citadex.workspace.restoreTrashItem(id)
      const restored = await window.citadex.workspace.getNote(id)
      if (restored) {
        setNotes(items => items.some(item => item.id === restored.id) ? items : [restored, ...items])
        lastNote.current = restored
      }
    } catch { showToast({ message: 'Could not restore the Note. Try again.', tone: 'danger' }) }
  }

  useEffect(() => {
    let active = true
    void window.citadex.workspace.listNotes(notebook.id).then(items => { if (active) setNotes(items) })
      .catch(() => { if (active) showToast({ message: 'Could not load Notes. Reopen this Notebook to try again.', tone: 'danger' }) })
    return () => { active = false }
  }, [notebook.id, showToast])

  function chooseStudioCollapsed(collapsed: boolean) {
    setStudioChoice(collapsed)
    try { localStorage.setItem(studioStorageKey, collapsed ? 'collapsed' : 'expanded') } catch { /* Keep the current choice if storage is unavailable. */ }
  }

  function chooseSourcesCollapsed(collapsed: boolean) {
    setSourcesChoice(collapsed)
    try { localStorage.setItem(sourcesStorageKey, collapsed ? 'collapsed' : 'expanded') } catch { /* Keep the current choice if storage is unavailable. */ }
  }

  useEffect(() => {
    let active = true
    void window.citadex.workspace.listChats(notebook.id).then(async (items) => {
      if (!active) return
      if (items.length) {
        setChats(items)
        setChat(items[0])
      } else {
        const created = await window.citadex.workspace.createChat(notebook.id)
        if (active) { setChats([created]); setChat(created) }
      }
    })
    return () => { active = false }
  }, [notebook.id])

  useEffect(() => {
    if (!searchingLibrary) return
    let active = true
    if (!libraryQuery.trim()) {
      void window.citadex.library.recentLibrarySources(notebook.id, 6).then(items => {
        if (active) setLibraryResults(items)
      }).catch(() => { if (active) setLibraryResults([]) })
      return () => { active = false }
    }
    void window.citadex.library.searchLibrary(notebook.id, libraryQuery).then(items => {
      if (active) setLibraryResults(items)
    }).catch(() => { if (active) setLibraryResults([]) })
    return () => { active = false }
  }, [libraryQuery, notebook.id, searchingLibrary])

  useEffect(() => {
    let active = true
    const unsubscribe = window.citadex.library.onStateChange(updated => {
      if (!updated.notebookIds.includes(notebook.id)) return
      setSources(items => items.some(item => item.id === updated.id)
        ? items.map(item => item.id === updated.id ? updated : item)
        : [...items, updated])
      if (updated.state === 'ready') {
        void window.citadex.library.listNotebookSources(notebook.id).then(listed => {
          if (active) setSources(items => items.map(item => ({ ...item, possibleDuplicate: listed.find(row => row.id === item.id)?.possibleDuplicate })))
        }).catch(() => { if (active) setError('Could not refresh Possible duplicates. Reopen this Notebook to try again.') })
      }
    })
    void window.citadex.library.listNotebookSources(notebook.id).then(items => {
      if (active) setSources(current => [...new Map([...items, ...current].map(item => [item.id, item])).values()])
    })
    return () => { active = false; unsubscribe() }
  }, [notebook.id])

  const chatId = chat?.id
  useEffect(() => {
    if (!chatId) return
    let active = true
    setPendingAnswer(undefined)
    setMessages([])
    void window.citadex.chat.messages(chatId).then(items => { if (active) setMessages(items) })
    return () => { active = false }
  }, [chatId])

  useEffect(() => {
    if (openedSource) return
    if (chatLog.current) chatLog.current.scrollTop = chatScrollPosition.current
  }, [openedSource])

  useEffect(() => {
    const unsubscribe = window.citadex.chat.onProgress((event: ChatProgress) => {
      if (event.chatId !== chatId) return
      setPendingAnswer(current => {
        if (!current) return current
        if (event.type === 'finding') return { ...current, state: 'steps', steps: [{ label: 'Finding passages', status: 'running' }] }
        if (event.type === 'writing') return { ...current, state: 'steps', steps: [{ label: 'Finding passages', status: 'done' }, { label: 'Writing', status: 'running' }] }
        if (event.type === 'checking') return { ...current, state: 'steps', steps: [{ label: 'Finding passages', status: 'done' }, { label: 'Writing', status: 'done' }, { label: `Checking ${event.count} claims`, status: 'running' }] }
        if (event.type === 'waiting') return { ...current, state: 'waiting', waitingFor: event.message }
        if (event.type === 'failed') return { ...current, state: 'failed', error: event.message }
        return current
      })
    })
    return unsubscribe
  }, [chatId])

  useEffect(() => {
    if (!chatId) return
    let active = true
    void window.citadex.workspace.chatSourceSelection(chatId).then(selection => { if (active) setSelectedSources(selection) })
    return () => { active = false }
  }, [chatId, sources.length])

  function chooseChat(item: Chat) {
    setChat(item)
    setPendingAnswer(undefined)
  }

  const openSource = useCallback(async (sourceId: string, page?: number, quote?: string) => {
    try {
      const data = await window.citadex.library.viewerSource(sourceId)
      if (chatLog.current) chatScrollPosition.current = chatLog.current.scrollTop
      setOpenedSource({ data, sourceId, page, quote })
    } catch {
      if (chatLog.current) chatScrollPosition.current = chatLog.current.scrollTop
      setOpenedSource({ data: unavailableSource(), unavailable: true, sourceId, page, quote })
    }
  }, [])

  function renderNoteCitation(id: string) {
    const index = openedNoteCitations.findIndex(citation => citation.id === id)
    const data = openedNoteCitations[index]?.data
    if (!data) return '[source unavailable]'
    const page = data.location.type === 'page' ? `p. ${data.location.number}`
      : data.location.type === 'slide' ? `Slide ${data.location.number}`
        : data.location.type === 'sheet' ? `Sheet ${data.location.number}` : `Document ${data.location.number}`
    return <CitationChip citation={{ id, n: index + 1, sourceTitle: data.sourceTitle, quote: data.quote, page, yourNote: data.yourNote, figureId: data.figureId }} onOpen={() => { void openSource(data.sourceId, data.location.number, data.quote) }} />
  }

  const openAtSourceId = openAt?.sourceId
  const openAtPage = openAt?.page
  const openAtQuote = openAt?.quote
  useEffect(() => {
    if (!openAtSourceId) return
    let active = true
    void window.citadex.library.viewerSource(openAtSourceId).then(data => {
      if (active) setOpenedSource({ data, sourceId: openAtSourceId, page: openAtPage, quote: openAtQuote })
    }).catch(() => {
      if (active) setOpenedSource({ data: unavailableSource(), unavailable: true, sourceId: openAtSourceId, page: openAtPage, quote: openAtQuote })
    })
    return () => { active = false }
  }, [openAtPage, openAtQuote, openAtSourceId])

  async function changeSourceSelection(sourceId: string, checked: boolean) {
    if (!chat) return
    const next = checked ? [...selectedSources, sourceId] : selectedSources.filter(id => id !== sourceId)
    setSelectedSources(next)
    await window.citadex.workspace.setChatSourceSelection(chat.id, next)
  }

  async function importPaths(paths: string[], notebookOnly = keepNotebookOnly): Promise<SourceImportOutcome[]> {
    if (!paths.length) return []
    const outcomes = await window.citadex.library.import(notebook.id, paths, { notebookOnly })
    setSkippedFiles(outcomes.flatMap((outcome: SourceImportOutcome, index) => {
      if (outcome.outcome === 'duplicate') showToast({ message: outcome.message ?? 'Already in your Library · added to this Notebook' })
      if (outcome.outcome !== 'skipped' && outcome.outcome !== 'failed') return []
      return [{ name: paths[index]?.split(/[\\/]/).pop() ?? 'Unknown file', reason: outcome.reason ?? 'Could not add this file.' }]
    }))
    setSources(items => {
      const byId = new Map(items.map(item => [item.id, item]))
      for (const outcome of outcomes) if (outcome.source && !byId.has(outcome.source.id)) byId.set(outcome.source.id, outcome.source)
      return [...byId.values()]
    })
    return outcomes
  }

  async function browseFiles() { await importPaths(await window.citadex.library.browseFiles()) }
  async function browseFolder() { await importPaths(await window.citadex.library.browseFolder()) }
  async function retrySource(sourceId: string) {
    const updated = await window.citadex.library.retry(sourceId)
    setSources(items => items.map(item => item.id === updated.id ? updated : item))
  }

  async function enrichSource(source: Source) {
    try {
      await window.citadex.library.enrichNow(source.id)
      showToast({ message: `Enriching ${source.title} in the background` })
    } catch { showToast({ message: `Could not enrich ${source.title}. Try again.`, tone: 'danger' }) }
  }

  async function rereadSource(source: Source) {
    try {
      const updated = await window.citadex.library.reread(source.id)
      setSources(items => items.map(item => item.id === updated.id ? updated : item))
      showToast({ message: 'Source re-read' })
    } catch (failure) {
      if (source.notebookOnly && failure instanceof Error && failure.message.startsWith("Can't find")) {
        setOpenedSource({ data: { kind: 'missing', title: source.title, fileName: source.originalFilename, message: failure.message }, sourceId: source.id })
      } else showToast({ message: 'Could not re-read this Source', tone: 'danger' })
    }
  }

  async function locateSource(source: Source, allowChanged = false) {
    const paths = await window.citadex.library.browseFiles()
    const filePath = paths[0]
    if (!filePath) return
    try {
      const updated = await window.citadex.library.locate(source.id, filePath, allowChanged)
      setSources(items => items.map(item => item.id === updated.id ? updated : item))
      setSourceToLocate(undefined)
      setChangedLocatePath(undefined)
      setOpenedSource(undefined)
      showToast({ message: 'File located' })
    } catch (failure) {
      if (!allowChanged && failure instanceof Error && failure.message.includes('changed')) { setSourceToLocate(source); setChangedLocatePath(filePath) }
      else showToast({ message: 'Could not locate this file', tone: 'danger' })
    }
  }

  async function addSourceToLibrary(source: Source) {
    try {
      const updated = await window.citadex.library.addToLibrary(source.id)
      setSources(items => items.map(item => item.id === source.id ? updated : item))
      showToast({ message: updated.id === source.id ? 'Added to your Library' : 'Already in your Library · added to this Notebook' })
    } catch { showToast({ message: 'Could not add this Source to your Library', tone: 'danger' }) }
  }

  async function rereadLocatedFile() {
    if (!sourceToLocate || !changedLocatePath) return
    try {
      const located = await window.citadex.library.locate(sourceToLocate.id, changedLocatePath, true)
      const updated = await window.citadex.library.reread(located.id)
      setSources(items => items.map(item => item.id === updated.id ? updated : item))
      setSourceToLocate(undefined)
      setChangedLocatePath(undefined)
      setOpenedSource(undefined)
      showToast({ message: 'Source re-read' })
    } catch { showToast({ message: 'Could not re-read this Source', tone: 'danger' }) }
  }

  async function saveSourceTitle() {
    if (!sourceToRename) return
    try {
      const updated = await window.citadex.library.rename(sourceToRename.id, sourceTitle)
      setSources(items => items.map(item => item.id === updated.id ? updated : item))
      setSourceToRename(undefined)
      showToast({ message: 'Source title saved' })
    } catch { setError('Could not rename the Source. Try again.') }
  }

  async function addLibrarySource(source: Source) {
    try {
      const added = await window.citadex.library.addToNotebook(notebook.id, source.id)
      setSources(items => items.some(item => item.id === added.id) ? items : [...items, added])
      setLibraryResults(items => items.filter(item => item.id !== added.id))
      showToast({ message: 'Added to this Notebook' })
    } catch { showToast({ message: 'Could not add this Source', tone: 'danger' }) }
  }

  async function removeSource(source: Source) {
    try {
      const { orphaned } = await window.citadex.library.removeFromNotebook(notebook.id, source.id)
      setSources(items => items.filter(item => item.id !== source.id))
      setSelectedSources(items => items.filter(id => id !== source.id))
      if (orphaned && !source.notebookOnly && await window.citadex.settings.get('library.askAboutOrphans') !== 'false') {
        setDontAskAgain(false)
        setOrphanError(undefined)
        setOrphanedSource(source)
      } else showToast({ message: source.notebookOnly ? 'Sent to Trash' : 'Removed from this Notebook' })
    } catch { showToast({ message: 'Could not remove the Source from this Notebook. Try again.', tone: 'danger' }) }
  }

  async function resolveOrphan(moveToTrash: boolean) {
    if (!orphanedSource || savingOrphan) return
    setSavingOrphan(true)
    setOrphanError(undefined)
    try {
      if (dontAskAgain) await window.citadex.settings.set('library.askAboutOrphans', 'false')
      if (moveToTrash) await window.citadex.library.deleteFromLibrary(orphanedSource.id)
      setOrphanedSource(undefined)
    } catch { setOrphanError('Could not save your choice. Try again.') }
    finally { setSavingOrphan(false) }
  }

  async function saveNotebookTitle() {
    if (!title.trim()) { setError('Enter a Notebook title'); return }
    setError(undefined)
    setSaving(true)
    try {
      const updated = await window.citadex.workspace.rename(notebook.id, { title })
      setNotebook(updated)
      onRename(updated)
      setRenaming(false)
    } catch { setError('Could not rename the Notebook. Try again.') }
    finally { setSaving(false) }
  }

  async function createChat() {
    const created = await window.citadex.workspace.createChat(notebook.id)
    setChats(items => [created, ...items])
    setChat(created)
    setPendingAnswer(undefined)
  }

  async function saveChatTitle() {
    if (!chatToRename || !chatTitle.trim()) { setError('Enter a Chat title'); return }
    setSaving(true)
    try {
      const updated = await window.citadex.workspace.renameChat(chatToRename.id, { title: chatTitle })
      setChats(items => items.map(item => item.id === updated.id ? updated : item))
      if (chat?.id === updated.id) setChat(updated)
      setChatToRename(undefined)
      setError(undefined)
    } catch { setError('Could not rename the Chat. Try again.') }
    finally { setSaving(false) }
  }

  async function deleteChat(target: Chat) {
    await window.citadex.workspace.deleteChat(target.id)
    const remaining = chats.filter(item => item.id !== target.id)
    if (remaining.length) {
      setChats(remaining)
      if (chat?.id === target.id) { setChat(remaining[0]); setPendingAnswer(undefined) }
    } else {
      const next = await window.citadex.workspace.createChat(notebook.id)
      setChats([next])
      setChat(next)
      setPendingAnswer(undefined)
    }
    setChatToDelete(undefined)
  }

  async function sendQuestion(text: string) {
    if (!chat || pendingAnswer && pendingAnswer.state !== 'failed') return
    const trimmed = text.trim()
    setPendingAnswer({ question: trimmed, state: 'steps', steps: [{ label: 'Finding passages', status: 'running' }] })
    try {
      const answer = await window.citadex.chat.ask(chat.id, trimmed)
      setMessages(items => [...items, { ...answer, id: `${answer.id}-question`, role: 'user', text: trimmed }, answer])
      setPendingAnswer(undefined)
      const updated = await window.citadex.workspace.listChats(notebook.id).then(items => items.find(item => item.id === chat.id))
      if (updated) {
        setChats(items => items.map(item => item.id === updated.id ? updated : item))
        setChat(current => current?.id === updated.id ? updated : current)
      }
    } catch (failure) {
      setPendingAnswer(current => current ? { ...current, state: 'failed', error: failure instanceof Error ? failure.message : String(failure) } : current)
    }
  }

  const conversation = (
      <section className="flex h-full min-h-72 min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-bg min-panel-stack:min-h-0" aria-label={openedSource ? 'Source viewer' : openedPodcast ? 'Podcast' : openedSlides ? 'Slides' : openedVideo ? 'Video' : 'Chat'} data-area="conversation-panel">
        {openedSource && viewerData ? <SourceViewer backLabel={openedSlides ? 'Back to slides' : openedVideo ? 'Back to video' : openedPodcast ? 'Back to podcast' : undefined} title={viewerData.title} kind={viewerData.kind} sourceId={openedSource.sourceId} enrichment={sources.find(item => item.id === openedSource.sourceId)?.enrichment} onBack={() => setOpenedSource(undefined)} page={openedSource.page} quote={openedSource.quote} file={viewerData.kind === 'pdf' ? viewerData.url : undefined} blocks={viewerData.kind === 'text' ? viewerData.blocks : undefined} missingMessage={viewerData.kind === 'missing' ? viewerData.message : undefined} onLocate={viewerData.kind === 'missing' && sources.find(item => item.id === openedSource.sourceId)?.notebookOnly ? () => { const item = sources.find(source => source.id === openedSource.sourceId); if (item) void locateSource(item) } : undefined} onRemove={viewerData.kind === 'missing' && sources.find(item => item.id === openedSource.sourceId)?.notebookOnly ? () => { const item = sources.find(source => source.id === openedSource.sourceId); if (item) { void removeSource(item); setOpenedSource(undefined) } } : undefined} /> : openedPodcast ? <PodcastView key={openedPodcast.id} podcast={openedPodcast} actions={artifactMenu(openedPodcast)} sources={sources} onOpenSource={(id, page, quote) => void openSource(id, page, quote)} onBack={() => setOpenedPodcast(undefined)} /> : openedSlides ? <SlidesView key={openedSlides.id} artifact={openedSlides} sources={sources} onMakeVideo={() => { setVideoDeck(artifacts.find(item => item.id === openedSlides.id) ?? openedSlides); setVideoOpen(true) }} onOpenSource={(id, page, quote) => void openSource(id, page, quote)} onBack={() => setOpenedSlides(undefined)} /> : openedVideo ? <VideoView key={openedVideo.id} video={openedVideo} sources={sources} onOpenSource={(id, page, quote) => void openSource(id, page, quote)} onBack={() => setOpenedVideo(undefined)} /> : <>
        <PanelHeader headingId="chat-header-title" dataArea="chat-header" title={<TruncatedText className="block min-w-0" text={chat?.title ?? 'Chat'} />} />
        <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <div ref={chatLog} role="log" aria-label="Chat messages" data-area="messages" className="min-h-0 flex-1 overflow-y-auto">
          <div className={`mx-auto flex min-h-full w-full max-w-measure flex-col gap-4 ${messages.length || pendingAnswer ? '' : 'justify-center'}`}>
            {messages.map(message => message.role === 'user'
              ? <ChatMessage key={message.id} role="question" text={message.text} />
              : <ChatMessage key={message.id} role="answer" state="done" units={toChatUnits(message)} removed={toRemovedUnits(message)} onOpen={citation => { const stored = citation as Citation & { sourceId: string; pageNumber: number }; void openSource(stored.sourceId, stored.pageNumber, stored.quote) }} actions={<Menu label="Save to note" trigger={<Button variant="ghost" size="sm" icon="note">Save to note</Button>} items={[
                { label: 'New note', onSelect: () => { void saveAnswer(message.id) } },
                { type: 'separator' },
                { type: 'header', label: 'Add to a note' },
                ...[...notes].sort((a, b) => b.updated.localeCompare(a.updated) || b.created.localeCompare(a.created)).slice(0, 8).map(note => ({ label: note.title, onSelect: () => { void saveAnswer(message.id, note.id) } })),
              ]} />} />)}
            {pendingAnswer ? <>
              <ChatMessage role="question" text={pendingAnswer.question} />
              <ChatMessage role="answer" state={pendingAnswer.state} steps={pendingAnswer.steps} waitingFor={pendingAnswer.waitingFor} error={pendingAnswer.error} onRetry={() => void sendQuestion(pendingAnswer.question)} />
            </> : messages.length ? null : sources.length > 0 ? <p className="m-0 text-center text-body text-ink-muted">Ask a question about your Sources.</p> : <EmptyState icon="book" title="Start a Chat" action={<Button variant="tonal" onClick={() => { setSkippedFiles([]); setAddingSources(true) }}>Add sources</Button>}>Add sources, then ask a question about them.</EmptyState>}
          </div>
        </div>
        <div role="group" aria-label="Chat composer" className="mx-auto w-full max-w-measure shrink-0">
          <fieldset disabled={Boolean(pendingAnswer && pendingAnswer.state !== 'failed')} className="m-0 min-w-0 border-0 p-0">
            <Composer placeholder="Ask a question about your Sources" meta={`${selectedSources.length} ${selectedSources.length === 1 ? 'source' : 'sources'}`} onSend={(text) => { void sendQuestion(text) }} onSettings={false} />
          </fieldset>
        </div>
        </div>
        </>}
      </section>
  )
  const sourcesPanel = (
      <div className="flex h-full min-h-0 min-w-0 flex-col"><Panel title="Sources" area="sources-panel" side="left" width="100%" collapsed={sourcesCollapsed} onExpand={() => chooseSourcesCollapsed(false)} onCollapse={panelLayout === 'stacked' ? undefined : () => chooseSourcesCollapsed(true)} rail={[{ icon: 'plus', label: 'Add sources', onClick: () => { setSkippedFiles([]); setAddingSources(true) } }]} scrollable={false} actions={<Button size="sm" onClick={() => { setSkippedFiles([]); setAddingSources(true) }}>Add sources</Button>}>
          <ResizableSplit storageKey={`notebook.${notebook.id}.sources-chats`} top={<PanelSection area="notebook-sources" scrollable title="Notebook Sources" action={<Button variant="ghost" size="sm" onClick={() => { setLibraryQuery(''); setSearchingLibrary(true) }}>Search your Library</Button>}>{sources.length ? <div className="-mx-3 flex flex-col">{sources.map(item => <SourceRow key={item.id} name={item.title} icon={item.type === 'pptx' ? 'slides' : item.type === 'xlsx' ? 'spreadsheet' : 'doc'} status={item.state} progress={item.progress} enriching={item.enrichment?.state === 'running' ? { step: item.enrichment.step, done: item.enrichment.done, total: item.enrichment.total } : undefined} enrichmentQueued={item.enrichment?.state === 'queued'} error={item.error ?? undefined} onRetry={() => void retrySource(item.id)} onOpen={() => void openSource(item.id)} checked={selectedSources.includes(item.id)} disabledReason={item.state === 'ready' ? undefined : 'Available when reading finishes'} onChange={checked => void changeSourceSelection(item.id, checked)} yourNote={item.yourNote} notebookOnly={item.notebookOnly} path={item.storedPath} changedOnDisk={item.changedOnDisk} missingOnDisk={item.missingOnDisk} possibleDuplicate={item.possibleDuplicate} onCompareDuplicate={() => void duplicateCompare.open(item.id)} actions={<Menu label={`More options for ${item.title}`} triggerIcon="more" triggerContext={item.title} align="end" triggerRef={node => { if (node) sourceTags.triggers.current.set(item.id, node); else sourceTags.triggers.current.delete(item.id) }} onCloseAutoFocus={event => { sourceTags.onMenuCloseAutoFocus(event); bibliographic.onMenuCloseAutoFocus(event); libraryDeletion.onMenuCloseAutoFocus(event); notebookTransfer.onMenuCloseAutoFocus(event); duplicateCompare.onMenuCloseAutoFocus(event) }} items={[
            ...(item.type === 'pdf' && (!item.enrichment || item.enrichment.state === 'failed') ? [{ label: item.enrichment?.state === 'failed' ? 'Enrich again' : 'Enrich now', onSelect: () => void enrichSource(item) }] : []),
            { label: 'Rename', onSelect: () => { setSourceTitle(item.userTitle ?? item.title); setSourceToRename(item) } },
            ...(item.possibleDuplicate ? [{ label: 'Compare possible duplicate', onSelect: () => void duplicateCompare.open(item.id, sourceTags.triggers.current.get(item.id)) }] : []),
            { label: 'Bibliographic details', onSelect: () => void bibliographic.open(item.id, sourceTags.triggers.current.get(item.id)) },
            { label: 'Tags', onSelect: () => void sourceTags.open(item.id) },
            { label: 'Copy to Notebook', onSelect: () => void notebookTransfer.openCopy(item.id, sourceTags.triggers.current.get(item.id)) },
            { label: 'Move to Notebook', onSelect: () => void notebookTransfer.openMove(item.id, notebook.id, sourceTags.triggers.current.get(item.id)) },
            ...(item.notebookOnly && item.missingOnDisk ? [{ label: 'Locate file', onSelect: () => void locateSource(item) }] : []),
            ...(item.notebookOnly && item.changedOnDisk && !item.missingOnDisk ? [{ label: 'Re-read', onSelect: () => void rereadSource(item) }] : []),
            ...(item.notebookOnly ? [{ label: 'Add to Library', onSelect: () => void addSourceToLibrary(item) }] : []),
            { type: 'separator' },
            { label: 'Remove from Notebook', onSelect: () => void removeSource(item) },
            ...(!item.notebookOnly ? [{ label: 'Delete from Library', danger: true, onSelect: () => void libraryDeletion.open(item, sourceTags.triggers.current.get(item.id)) }] : []),
          ]} />} />)}</div> : <p className="m-0 text-meta text-ink-muted">No Sources yet.</p>}</PanelSection>} bottom={<PanelSection area="chats-list" scrollable title="Chats" action={<Button variant="ghost" size="sm" onClick={() => void createChat()}>New chat</Button>}>
          <List density="compact" aria-label="Chats">{chats.map(item => <ListRow density="compact" current={chat?.id === item.id} key={item.id} title={item.title} onOpen={() => void chooseChat(item)} trailing={<Menu label={`More options for ${item.title}`} triggerIcon="more" triggerContext={item.title} align="end" items={[{ label: 'Rename', onSelect: () => { setChatTitle(item.title); setChatToRename(item); setError(undefined) } }, { type: 'separator' }, { label: 'Delete', danger: true, onSelect: () => setChatToDelete(item) }]} />} />)}</List>
        </PanelSection>} />
      </Panel></div>
  )
  // A finished Deep Dive is its podcast row, and a finished video format is a new version inside its video.
  const visibleJobs = jobs.filter(job => job.state !== 'cancelled' && !((job.type === 'deep-dive' || job.type === 'video-format') && job.state === 'done'))
  const studioPanel = (
      <div className="flex h-full min-h-0 min-w-0 flex-col"><Panel title="Studio" area="studio-panel" side="right" width="100%" collapsed={studioCollapsed} onExpand={() => chooseStudioCollapsed(false)} onCollapse={panelLayout === 'stacked' ? undefined : () => chooseStudioCollapsed(true)}>
        <PanelSection area="studio-tools" label="Studio tools"><StudioGrid><StudioTile {...deepDiveTool} description="A conversation between Hosts about your Sources." disabledReason={sources.length ? undefined : 'Add a Source first.'} onClick={() => setDeepDiveOpen(true)} /><StudioTile {...slidesTool} description="A slide deck from your Sources." disabledReason={sources.length ? undefined : 'Add a Source first.'} onClick={() => setSlidesOpen(true)} /><StudioTile {...videoTool} description="A whiteboard video explaining your Sources." disabledReason={sources.length ? undefined : 'Add a Source first.'} onClick={() => setVideoOpen(true)} /></StudioGrid></PanelSection>
        <PanelSection area="artifacts-list" title="Artifacts" action={<Button variant="ghost" size="sm" onClick={() => void createNote()}>Add note</Button>}>
          {(notes.length > 0 || artifacts.length > 0) && <div className="-ml-3 flex flex-col">{[...notes, ...artifacts].sort((a, b) => b.created.localeCompare(a.created)).map(note => 'kind' in note ? note.kind === 'podcast' ? <OutputRow key={note.id} title={note.title} meta={`${new Date(note.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${Math.round(note.durationSeconds / 60)} min`} icon={deepDiveTool.icon} color={deepDiveTool.color} job={{ state: 'done' }} onOpen={() => void openPodcast(note.id)} actions={artifactMenu(note, 'xs')} /> : note.kind === 'video' ? <OutputRow key={note.id} title={note.title} meta={`${new Date(note.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${Math.round(note.durationSeconds / 60)} min`} icon={videoTool.icon} color={videoTool.color} job={{ state: 'done' }} onOpen={() => void openVideo(note.id)} actions={artifactMenu(note, 'xs')} /> : <OutputRow key={note.id} title={note.title} meta={`${new Date(note.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${note.sourceIds.length} ${note.sourceIds.length === 1 ? 'Source' : 'Sources'}`} icon={slidesTool.icon} color={slidesTool.color} job={{ state: 'done' }} onOpen={() => void openSlides(note.id)} actions={artifactMenu(note, 'xs')} /> : <OutputRow key={note.id} title={note.title} meta={`Edited ${new Date(note.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`} icon="note" color="slate" job={{ state: 'done' }} onOpen={() => void openNote(note.id)} actions={<Menu label={`More options for ${note.title}`} triggerIcon="more" triggerContext={note.title} triggerSize="xs" align="end" onOpenChange={open => { if (open) void loadNoteSource(note.id) }} items={[{ label: 'Rename', onSelect: () => { setNoteTitle(note.title); setNoteToRename(note); setError(undefined) } }, { label: noteSources[note.id] ? 'Update Source' : 'Turn into a Source', disabled: noteSources[note.id] === undefined, onSelect: () => void saveNoteSource(note.id) }, { type: 'separator' }, { label: 'Delete', danger: true, onSelect: () => void deleteNote(note) }]} />} />)}</div>}
          {visibleJobs.length ? <div className="-ml-3 flex flex-col">{visibleJobs.map(job => job.state !== 'cancelled' && <OutputRow key={job.id} title={job.title} icon={toolForJobType(job.type).icon} color={toolForJobType(job.type).color}
          meta={job.state === 'failed' ? job.error ?? 'This job stopped. Try again.' : job.state === 'done' ? 'Ready' : job.step}
          job={job.state === 'running' ? { state: 'running', step: `${job.step} · step ${job.stageIndex} of ${job.stageCount}`, progress: job.progress ?? undefined }
            : job.state === 'waiting' ? { state: 'waiting', step: job.step } : job.state === 'paused' ? { state: 'paused' } : { state: job.state }}
          onJobAction={action => void queueActions.onAction(job.id, action)} />)}</div>
          : jobsError ? <Alert tone="danger" title="Could not load jobs">Reopen this Notebook to try again.</Alert>
          : (!notes.length && !artifacts.length) && <p className="m-0 text-meta text-ink-muted">Artifacts you create will appear here.</p>}</PanelSection>
      </Panel></div>
  )

  async function exportBibtex() {
    try {
      const result = await window.citadex.library.exportBibtex({ notebookId: notebook.id })
      if (!result) return
      const fileName = result.path.split(/[\\/]/).at(-1) ?? result.path
      showToast({ message: `Exported ${result.count} ${result.count === 1 ? 'Source' : 'Sources'} to ${fileName}` })
    } catch {
      showToast({ message: 'Could not export BibTeX. Try again.', tone: 'danger' })
    }
  }

  return <div className="flex min-h-screen min-w-0 flex-col min-panel-stack:h-screen min-panel-stack:min-h-0 min-panel-stack:overflow-hidden">
    <header className="app-bar shrink-0" data-area="notebook-header">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={onBack} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <h1 className="notebook-title cx-text-page-title m-0 min-w-0"><TruncatedText className="block min-w-0" text={notebook.title} /></h1>
          {notebook.tags.map(tag => <Tag key={tag}>{tag}</Tag>)}
        </div>
      </div>
      <div className="app-bar-end">
        <QueueButton />
        <Menu label={`More options for ${notebook.title}`} triggerIcon="more" triggerContext={notebook.title} align="end" triggerRef={node => { if (node) notebookTags.triggers.current.set(notebook.id, node); else notebookTags.triggers.current.delete(notebook.id) }} onCloseAutoFocus={notebookTags.onMenuCloseAutoFocus} items={[
          { label: 'Export BibTeX', onSelect: () => void exportBibtex() },
          { label: 'Rename', onSelect: () => { setTitle(notebook.title); setError(undefined); setRenaming(true) } },
          { label: 'Tags', onSelect: () => void notebookTags.open(notebook.id) },
          { type: 'separator' },
          { label: 'Delete', danger: true, onSelect: () => setConfirmDelete(true) },
        ]} />
      </div>
    </header>
    <main className="flex min-h-0 flex-1 flex-col p-4 min-panel-stack:overflow-hidden min-panel-stack:p-6" aria-label={notebook.title} data-area="notebook">
      <ResizableSplit orientation="horizontal" storageKey="notebook-panel-widths" left={sourcesPanel} right={studioPanel} leftCollapsed={sourcesCollapsed} rightCollapsed={studioCollapsed}>
        <div className={`grid h-full min-h-0 min-w-0 gap-4 ${openedNote && panelLayout === 'expanded' ? 'grid-cols-2' : ''}`}>
          {(!openedNote || panelLayout === 'expanded') && conversation}
          {openedNote && <section aria-label="Note" className="h-full min-h-0 min-w-0 overflow-y-auto rounded-2xl border border-line bg-bg">
            <div className={`flex p-4 ${panelLayout === 'expanded' ? 'justify-end' : 'justify-start'}`}><IconButton icon={panelLayout === 'expanded' ? 'close' : 'arrow-left'} label={panelLayout === 'expanded' ? 'Close note' : 'Back to the Chat'} onClick={() => setOpenedNote(undefined)} /></div>
            <NoteEditor key={`${openedNote.id}-${noteEditorVersion}`} autoFocus markdown={openedNote.markdown} title={openedNote.title} onTitleChange={title => { void window.citadex.workspace.renameNote(openedNote.id, title).then(updateNote) }} onSave={markdown => saveNote(openedNote, markdown)} renderCitation={renderNoteCitation} />
          </section>}
        </div>
      </ResizableSplit>
    </main>
    <TagPicker {...sourceTags.picker} />
    <TagPicker {...notebookTags.picker} />
    {libraryDeletion.dialog}
    {duplicateCompare.dialog}
    {notebookTransfer.dialog}
    {orphanedSource && <Dialog size="sm" open title="This Source isn't in any Notebook now" onClose={savingOrphan ? undefined : () => setOrphanedSource(undefined)} footer={<>
      <Button variant="ghost" disabled={savingOrphan} onClick={() => void resolveOrphan(true)}>Move to Trash</Button>
      <Button data-autofocus variant="primary" loading={savingOrphan} onClick={() => void resolveOrphan(false)}>Keep in Library</Button>
    </>}>
      <p className="m-0 text-body">Keep it in your Library, or move it to Trash?</p>
      <Checkbox checked={dontAskAgain} disabled={savingOrphan} onChange={setDontAskAgain}>Don't ask again</Checkbox>
      {orphanError && <p role="alert" className="m-0 text-meta text-danger">{orphanError}</p>}
    </Dialog>}
    {bibliographic.fields && <Dialog size="lg" open title="Bibliographic details" onClose={bibliographic.saving ? undefined : bibliographic.close} footer={<>
      <Button variant="ghost" disabled={bibliographic.saving} onClick={bibliographic.close}>Cancel</Button>
      <Button variant="primary" loading={bibliographic.saving} onClick={() => void bibliographic.save()}>Save details</Button>
    </>}>
      <DetailsFields {...bibliographic.fields} />
      {bibliographic.error && <p role="alert" className="m-0 text-meta text-danger">{bibliographic.error}</p>}
    </Dialog>}
    {addingSources && <Dialog size="lg" open title="Add sources" onClose={() => setAddingSources(false)} footer={<Button variant="primary" onClick={() => setAddingSources(false)}>Done</Button>}>
      <Dropzone accept=".pdf,.docx,.pptx,.xlsx" hint="PDF, DOCX, PPTX or XLSX" onFiles={files => { void importPaths(files.map(file => window.citadex.library.getPathForFile(file))) }} />
      <div className="flex flex-wrap gap-2"><Button variant="tonal" onClick={() => void browseFiles()}>Browse files</Button><Button variant="tonal" onClick={() => void browseFolder()}>Browse folder</Button></div>
      <Checkbox checked={keepNotebookOnly} onChange={setKeepNotebookOnly}>Keep in this Notebook only (don't add to the Library)</Checkbox>
      {skippedFiles.length > 0 && <div role="alert" className="flex flex-col gap-2 rounded-lg border border-line bg-surface-1 p-4"><h3 className="m-0 text-label font-semibold">Skipped files</h3><ul className="m-0 list-disc pl-5 text-meta text-ink-muted">{skippedFiles.map((file, index) => <li key={`${file.name}-${index}`}><span className="font-medium text-ink">{file.name}</span> · {file.reason}</li>)}</ul></div>}
    </Dialog>}
    {queueActions.cancelDialog}
    {deepDiveOpen && <DeepDiveSheet notebookId={notebook.id} sources={sources} onClose={() => setDeepDiveOpen(false)} onRetrySource={id => void retrySource(id)} />}
    {videoOpen && <VideoSheet notebookId={notebook.id} sources={sources} initialDeck={videoDeck ? { kind: 'artifact', id: videoDeck.id } : undefined} deckArtifact={videoDeck} onImport={(paths, notebookOnly) => importPaths(paths, notebookOnly)} onClose={() => { setVideoOpen(false); setVideoDeck(undefined) }} onRetrySource={id => void retrySource(id)} />}
    {slidesOpen && <SlidesSheet notebookId={notebook.id} sources={sources} onClose={() => setSlidesOpen(false)} onRetrySource={id => void retrySource(id)} />}
    {searchingLibrary && <Dialog size="lg" open title="Search your Library" onClose={() => setSearchingLibrary(false)}>
      <SearchField autoFocus data-autofocus className="w-full max-w-none" label="Search your Library" value={libraryQuery} onChange={setLibraryQuery} />
      <p className="m-0 text-meta text-ink-muted">Search by title or tag.</p>
      {!libraryQuery.trim() && <h3 className="m-0 field-label text-ink-muted">Recently added</h3>}
      {libraryResults.length ? <div className="@container/library-row"><List aria-label="Library Sources">{libraryResults.map(item => <ListRow key={item.id} title={item.title} trailing={<>
        <TagSummary tags={item.tags} />
        <Button size="sm" onClick={() => void addLibrarySource(item)}>Add</Button>
      </>} />)}</List></div> : <p className="m-0 text-meta text-ink-muted">{libraryQuery.trim() ? 'No matching Sources.' : 'Your Library has no other Sources yet.'}</p>}
    </Dialog>}
    {sourceToLocate && changedLocatePath && <Dialog size="sm" open alert title="This file has changed" onClose={() => { setSourceToLocate(undefined); setChangedLocatePath(undefined) }} footer={<><Button variant="ghost" onClick={() => { setSourceToLocate(undefined); setChangedLocatePath(undefined) }}>Cancel</Button><Button variant="primary" onClick={() => void rereadLocatedFile()}>Re-read</Button></>}><p className="m-0 text-body">The selected file is different. Re-read it to update this Notebook-only Source.</p></Dialog>}
    {sourceToRename && <Dialog size="sm" open title="Rename Source" onClose={() => setSourceToRename(undefined)} footer={<>
      <Button variant="ghost" onClick={() => setSourceToRename(undefined)}>Cancel</Button>
      <Button variant="primary" onClick={() => void saveSourceTitle()}>Save source title</Button>
    </>}><TextField label="Source title" value={sourceTitle} onChange={event => setSourceTitle(event.currentTarget.value)} /></Dialog>}
    {renaming && <Dialog size="sm" open title="Rename Notebook" onClose={saving ? undefined : () => setRenaming(false)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setRenaming(false)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveNotebookTitle()}>Save notebook</Button>
    </>}>
      <TextField label="Title" disabled={saving} error={error} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
    </Dialog>}
    {chatToRename && <Dialog size="sm" open title="Rename Chat" onClose={saving ? undefined : () => setChatToRename(undefined)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setChatToRename(undefined)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveChatTitle()}>Save chat</Button>
    </>}><TextField label="Title" disabled={saving} error={error} value={chatTitle} onChange={event => setChatTitle(event.currentTarget.value)} /></Dialog>}
    {noteToRename && <Dialog size="sm" open title="Rename note" onClose={saving ? undefined : () => setNoteToRename(undefined)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setNoteToRename(undefined)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveNoteTitle()}>Save</Button>
    </>}><TextField label="Note title" disabled={saving} error={error} value={noteTitle} onChange={event => setNoteTitle(event.currentTarget.value)} /></Dialog>}
    {artifactToRename && <Dialog size="sm" open title={`Rename ${artifactNoun(artifactToRename)}`} onClose={saving ? undefined : () => setArtifactToRename(undefined)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setArtifactToRename(undefined)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveArtifactTitle()}>Save</Button>
    </>}><TextField label={`${capitalized(artifactNoun(artifactToRename))} title`} disabled={saving} error={error} value={artifactTitle} onChange={event => setArtifactTitle(event.currentTarget.value)} /></Dialog>}
    {artifactToDelete && <Dialog size="sm" open title={`Move ${artifactNoun(artifactToDelete)} to Trash`} onClose={saving ? undefined : () => setArtifactToDelete(undefined)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setArtifactToDelete(undefined)}>Cancel</Button>
      <Button variant="danger" loading={saving} onClick={() => void deleteArtifact(artifactToDelete)}>Move to Trash</Button>
    </>}><p className="m-0 text-body">This {artifactNoun(artifactToDelete)} will stay in Trash for 30 days.</p>{error && <Alert tone="danger" title="Could not move to Trash">{error}</Alert>}</Dialog>}
    {chatToDelete && <Dialog size="sm" open title="Move Chat to Trash" onClose={() => setChatToDelete(undefined)} footer={<><Button variant="ghost" onClick={() => setChatToDelete(undefined)}>Cancel</Button><Button variant="danger" onClick={() => void deleteChat(chatToDelete)}>Move to Trash</Button></>}><p className="m-0 text-body">This Chat will stay in Trash for 30 days.</p></Dialog>}
    {confirmDelete && <Dialog size="sm" open title="Move Notebook to Trash" onClose={() => setConfirmDelete(false)} footer={<><Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button><Button variant="danger" onClick={() => { void window.citadex.workspace.deleteNotebook(notebook.id).then(onDelete) }}>Move to Trash</Button></>}><p className="m-0 text-body">This Notebook will stay in Trash for 30 days.</p></Dialog>}
  </div>
}

export function NotebookScreen(props: NotebookScreenProps) {
  return <ToastProvider><NotebookView {...props} /></ToastProvider>
}

function toChatUnits(message: StoredChatMessage): ChatUnit[] {
  const numbers = new Map<string, number>()
  let nextNumber = 1
  return message.units.map(unit => ({
    text: unit.text,
    citations: unit.citations.map(citation => {
      const identity = `${citation.sourceId}:${citation.location.type}:${citation.location.number}:${citation.passage.text}`
      if (!numbers.has(identity)) numbers.set(identity, nextNumber++)
      const location = citation.location.type === 'page' ? `p. ${citation.location.number}`
        : citation.location.type === 'slide' ? `Slide ${citation.location.number}`
          : citation.location.type === 'sheet' ? `Sheet ${citation.location.number}` : `Document ${citation.location.number}`
      return { id: identity, n: numbers.get(identity)!, quote: citation.quote, sourceTitle: citation.sourceTitle, yourNote: citation.yourNote, figureId: citation.figureId, page: location, sourceId: citation.sourceId, pageNumber: citation.location.number }
    }),
  }))
}

function toRemovedUnits(message: StoredChatMessage) {
  return message.cutUnits.map(unit => ({
    text: unit.text,
    reason: message.report?.units.find(check => check.original.id === unit.id)?.attempts.at(-1)?.checks.find(check => check.check === 'semantic')?.reason ?? 'No supporting passage was found.',
  }))
}

