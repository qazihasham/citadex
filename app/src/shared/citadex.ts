import type { ChatMessage, ChatProgress } from './chat'
import type { JobsApi } from './jobs'
import type { Unit, VerificationReport } from '../main/grounding'
import type { ArtifactSnapshot, ArtifactTheme, IllustrationStyle } from './artifact-themes'
import type { SlidesArtifact } from './slides'
import type { VideoArtifact } from './video'

export const closeWarningChannels = { request: 'window:close-warning', resolve: 'window:close-warning-resolve' } as const

export interface Role {
  id: string
  name: string
  instructions: string
  predefined: boolean
  matchesDefaults?: boolean
}

export interface PodcastLineUpSnapshot {
  hosts: { slot: HostSlot; voiceId: string; voiceName: string; roleId: string; roleName: string; roleInstructions: string }[]
}

export interface Artifact {
  id: string
  notebookId: string
  kind: 'podcast' | 'slides' | 'video'
  title: string
  created: string
  durationSeconds: number
  sourceIds: string[]
}

export interface Podcast extends Artifact {
  lineUp: PodcastLineUpSnapshot
  audioUrl: string
  lines: { slot: HostSlot; voiceName: string; start: number; end: number; units: Unit[] }[]
  report: VerificationReport
}

export interface RoleInput {
  name: string
  instructions: string
}

export interface RoleUsage {
  slot: HostSlot
  fallbackRole: Pick<Role, 'id' | 'name'>
}

export type HostSlot = 1 | 2 | 3 | 4
export type HostCount = 2 | 3 | 4

export interface HostCountOption {
  hosts: HostCount
  allowed: boolean
  reason?: string
}

export interface Voice {
  id: string
  name: string
  description: string
  previewUrl: string
}

export interface DefaultHost {
  slot: HostSlot
  voiceId: string
  roleId: string
}

export type DefaultHostInput = Partial<Pick<DefaultHost, 'voiceId' | 'roleId'>>

export interface DefaultLineUp {
  hostCount: HostCount
  effectiveHostCount: HostCount
  hosts: DefaultHost[]
}

export interface LineUp {
  listVoices(): Voice[]
  getDefaultLineUp(): DefaultLineUp
  hostCountOptions(): HostCountOption[]
  setDefaultHostCount(hostCount: HostCount): void
  setDefaultHost(slot: HostSlot, input: DefaultHostInput): void
  listRoles(): Role[]
  rolesUsage(id: string): RoleUsage[]
  addRole(input: RoleInput): Role
  updateRole(id: string, input: RoleInput): Role
  deleteRole(id: string): void
  restoreRoleDefault(id: string): Role
  restoreAllDefaults(): void
}

export interface Settings {
  get(key: string): string | null
  set(key: string, value: string): void
  videoDefaults(): VideoDefaults
  slidesDefaults(): SlidesDefaults
}

export type VideoDefaults = { presenterVoiceId: string; lengthMinutes: number; format: '16:9' | '9:16'; teachingStyle: 'Simple' | 'Standard' | 'Expert' }
export type SlidesDefaults = { instructions: string; slideCount: 8 | 12 | 20 }

export interface SetupPaths { storageRoot: string; appDataRoot: string; modelsRoot: string; doclingProject: string }
export interface SetupCheck { title: string; status: 'waiting' | 'running' | 'passed' | 'failed'; detail: string; fix?: string }
export interface SetupApi {
  paths(): Promise<SetupPaths>
  check(paths: SetupPaths): Promise<SetupCheck[]>
  complete(paths: SetupPaths, createStorageRoot: boolean): Promise<void>
  illustrationModelsAvailable(): Promise<boolean>
}

export interface IllustrationModelProgress { path: string; receivedBytes: number; totalBytes: number }

export interface Notebook {
  id: string
  title: string
  projectId: string | null
  created: string
  lastOpened: string | null
  lastActivity: string
  sourceCount: number
  tags: string[]
}

export interface Chat {
  id: string
  notebookId: string
  title: string
  created: string
  lastActivity: string
}

export interface Note {
  id: string
  notebookId: string
  title: string
  customTitle: boolean
  markdown: string
  created: string
  updated: string
}

export interface NoteCitation {
  figureId?: string
  yourNote?: boolean
  sourceId: string
  sourceTitle: string
  location: { type: 'page' | 'slide' | 'sheet' | 'document'; number: number }
  passage: { page: number; text: string }
  quote: string
}

export interface TrashItem { id: string; kind: string; title: string; deletedAt: string; expiresAt: string; parentNotebookId?: string | null }
export type SourceState = 'queued' | 'reading' | 'indexing' | 'ready' | 'failed'
export interface SourceEnrichment {
  state: 'queued' | 'running' | 'done' | 'failed'
  step: string | null
  done: number | null
  total: number | null
}
export interface SourceFigure { id: string; sourceId: string; sortOrder: number; page: number; bbox: number[]; caption: string; description?: string | null; imagePath: string; src: string }
export interface Source {
  enrichment?: SourceEnrichment | null
  yourNote?: boolean
  id: string; sha256: string; originalFilename: string; storedPath: string; type: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'note'; progress?: { current: number; total: number }
  /** Highest page (PDF) or slide (PPTX) number read; absent until the Source has been read. */
  pageCount?: number
  notebookOnly?: boolean; fileSize?: number; modifiedTime?: number; changedOnDisk?: boolean
  missingOnDisk: boolean
  userTitle: string | null; aiTitle?: string | null; parserTitle: string | null; propertyTitle: string | null; title: string; state: SourceState; error: string | null; created: string
}
export interface SourceStateChange extends Source { notebookIds: string[] }
export type SourceImportOutcome = { outcome: 'added' | 'duplicate' | 'skipped' | 'failed'; source?: Source; reason?: string; message?: string }
export interface LibraryListOptions { sort?: 'title' | 'added'; query?: string; inNoNotebook?: boolean; tagId?: string }
export type NotebookOnlyResult<T> = ({ ok: true } & T) | { ok: false; code: 'notebook-only' }
export type BibliographicType = 'article' | 'conference paper' | 'book' | 'chapter' | 'thesis' | 'report' | 'preprint' | 'other'
export type BibliographicOrigin = 'user' | 'bibtex' | 'pdf' | 'ai'
export interface BibliographicFields {
  type: BibliographicType | ''
  authors: { given: string; family: string }[]
  year: string; venue: string; volume: string; issue: string; pages: string; doi: string; url: string; citationKey: string
}
export type BibliographicField = keyof BibliographicFields
export type BibliographicDetailsInput = Partial<BibliographicFields>
export interface BibliographicDetails {
  fields: BibliographicFields
  origins: Partial<Record<BibliographicField, BibliographicOrigin>>
  aiPages: Partial<Record<BibliographicField, 1 | 2>>
}
export type NotebookSource = Source & { possibleDuplicate: boolean; yourNote: boolean }
export type LibrarySource = NotebookSource & { notebookCount: number; tags: string[]; authorsShort: string; year: string }
export type LibrarySearchSource = Source & { tags: string[] }
export interface DuplicateSource { id: string; title: string; details: BibliographicDetails; notebooks: string[]; added: string }
export interface DuplicatePair { newer: DuplicateSource; older: DuplicateSource }
export interface Duplicates {
  forSource(sourceId: string): DuplicatePair | null
  keepBoth(newerId: string, olderId: string): void
  replace(newerId: string, olderId: string): void
}
export interface BibtexImportReport { matched: number; imported: number; skipped: { key: string; title: string; reason: string }[] }
export type TagKind = 'source' | 'notebook'
export interface Tag { id: string; name: string }
export interface TagWithUsage extends Tag { usageCount: number }
export interface Tags {
  list(kind: TagKind): TagWithUsage[]
  create(kind: TagKind, name: string): Tag
  rename(id: string, name: string): Tag
  delete(id: string): void
  usage(id: string): number
  sourceTags(sourceId: string): Tag[]
  notebookTags(notebookId: string): Tag[]
  setSourceTags(sourceId: string, tagIds: string[]): void
  addTagToSources(tagId: string, sourceIds: string[]): void
  removeTagFromSources(tagId: string, sourceIds: string[]): void
  setNotebookTags(notebookId: string, tagIds: string[]): void
}

export type ProjectColor = 'project-ruby' | 'project-copper' | 'project-bronze' | 'project-moss' | 'project-pine' | 'project-ocean' | 'project-violet' | 'project-plum' | 'project-wine' | 'project-cocoa'
export interface Project { id: string; name: string; color: ProjectColor; created: string }
export type ProjectDeleteChoice = 'delete-notebooks' | 'ungroup'

export interface NotebookInput {
  title: string
}

export interface Workspace {
  turnNoteIntoSource(noteId: string): Promise<Source>
  updateNoteSource(noteId: string): Promise<Source>
  noteSource(noteId: string): Source | null
  create(title: string): Notebook
  list(): Notebook[]
  recentNotebooks(): Notebook[]
  recordActivity(id: string): Notebook
  rename(id: string, title: string): Notebook
  open(id: string): Notebook
  listProjects(): Project[]
  createProject(name: string, color?: ProjectColor): Project
  renameProject(id: string, name: string): Project
  changeProjectColor(id: string, color: ProjectColor): Project
  moveToProject(notebookId: string, projectId: string | null): Notebook
  deleteProject(id: string, choice: ProjectDeleteChoice): void
  deleteNotebook(id: string): void
  trash(): TrashItem[]
  restoreTrashItem(id: string): Notebook | null
  deleteForever(id: string): void
  emptyTrash(): void
  purgeExpired(): number
  listChats(notebookId: string): Chat[]
  createChat(notebookId: string): Chat
  renameChat(id: string, title: string): Chat
  setFirstQuestion(id: string, question: string): Chat
  deleteChat(id: string): void
  listNotes(notebookId: string): Note[]
  createNote(notebookId: string): Note
  getNote(id: string): Note | null
  saveNote(id: string, markdown: string): Note
  renameNote(id: string, title: string): Note
  saveAnswerToNewNote(messageId: string): Note
  appendAnswerToNote(messageId: string, noteId: string): Note
  noteCitation(id: string): NoteCitation | null
  deleteNote(id: string): void
  chatSourceSelection(chatId: string): string[]
  setChatSourceSelection(chatId: string, sourceIds: string[]): void
  studioSourceSelection(notebookId: string): string[]
  setStudioSourceSelection(notebookId: string, sourceIds: string[]): void
  selectNewSourceInAllChats(notebookId: string, sourceId: string): void
}

export interface Citadex {
  closeWarning: {
    onRequest(listener: (title: string) => void): () => void
    resolve(shouldClose: boolean): void
  }
  artifacts: {
    list(notebookId: string): Promise<Artifact[]>
    getPodcast(id: string): Promise<Podcast>
    getSlides(id: string): Promise<SlidesArtifact>
    exportSlides(id: string, format: 'pptx' | 'pdf'): Promise<string | null>
    getVideo(id: string): Promise<VideoArtifact>
    /** Copies the saved MP4 to a file the owner picks; null when they cancel the dialog. */
    exportVideo(id: string, format: 'landscape' | 'portrait'): Promise<string | null>
    rename(id: string, title: string): Promise<void>
    trash(id: string): Promise<void>
    onChanged(listener: (notebookId: string) => void): () => void
  }
  duplicates: { [Method in keyof Duplicates]: (...args: Parameters<Duplicates[Method]>) => Promise<ReturnType<Duplicates[Method]>> }
  jobs: JobsApi
  setup: SetupApi
  illustrationModels: {
    zImageAvailable(): Promise<boolean>
    select(model: 'flux2-klein' | 'z-image-turbo'): Promise<void>
    downloadZImage(): Promise<void>
    cancelDownload(): Promise<void>
    deleteZImage(): Promise<void>
    onProgress(listener: (progress: IllustrationModelProgress) => void): () => void
  }
  chat: {
    ask(chatId: string, question: string): Promise<ChatMessage>
    messages(chatId: string): Promise<ChatMessage[]>
    onProgress(listener: (event: ChatProgress) => void): () => void
  }
  library: {
    enrichNow(sourceId: string): Promise<void>
    figures(sourceId: string): Promise<SourceFigure[]>
    import(notebookId: string, filePaths: string[], options?: { notebookOnly?: boolean }): Promise<SourceImportOutcome[]>
    browseFiles(): Promise<string[]>
    browseFolder(): Promise<string[]>
    getPathForFile(file: File): string
    listNotebookSources(notebookId: string): Promise<NotebookSource[]>
    listLibrary(options: LibraryListOptions): Promise<LibrarySource[]>
    rename(sourceId: string, title: string): Promise<Source>
    searchLibrary(notebookId: string, query: string): Promise<LibrarySearchSource[]>
    recentLibrarySources(notebookId: string, limit: number): Promise<LibrarySearchSource[]>
    addToNotebook(notebookId: string, sourceId: string): Promise<Source>
    copyToNotebooks(sourceId: string, notebookIds: string[]): Promise<NotebookOnlyResult<{ sourceId: string; added: string[] }>>
    copyManyToNotebooks(sourceIds: string[], notebookIds: string[]): Promise<void>
    moveToNotebook(sourceId: string, fromNotebookId: string, toNotebookId: string): Promise<NotebookOnlyResult<{ sourceId: string; orphaned: boolean }>>
    addToLibraryAndCopy(sourceId: string, notebookIds: string[]): Promise<{ sourceId: string; added: string[] }>
    addToLibraryAndMove(sourceId: string, fromNotebookId: string, toNotebookId: string): Promise<{ sourceId: string; orphaned: boolean }>
    sourceUsage(sourceId: string): Promise<{ notebooks: { id: string; title: string }[] }>
    usageOfMany(sourceIds: string[]): Promise<{ sourceCount: number; notebooks: { id: string; title: string }[] }>
    deleteFromLibrary(sourceId: string): Promise<void>
    deleteManyFromLibrary(sourceIds: string[]): Promise<void>
    removeFromNotebook(notebookId: string, sourceId: string): Promise<{ orphaned: boolean }>
    retry(sourceId: string): Promise<Source>
    reread(sourceId: string): Promise<Source>
    locate(sourceId: string, filePath: string, allowChanged?: boolean): Promise<Source>
    addToLibrary(sourceId: string): Promise<Source>
    viewerSource(sourceId: string): Promise<ViewerSource>
    details(sourceId: string): Promise<BibliographicDetails>
    setDetails(sourceId: string, partial: BibliographicDetailsInput): Promise<BibliographicDetails>
    exportBibtex(selection: { sourceIds: string[] } | { notebookId: string } | { all: true }): Promise<{ path: string; count: number } | null>
    importBibtex(): Promise<BibtexImportReport | null>
    onStateChange(listener: (source: SourceStateChange) => void): () => void
  }
  workspace: {
    create(input: NotebookInput): Promise<Notebook>
    list(): Promise<Notebook[]>
    recentNotebooks(): Promise<Notebook[]>
    rename(id: string, input: NotebookInput): Promise<Notebook>
    open(id: string): Promise<Notebook>
    listProjects(): Promise<Project[]>
    createProject(input: { name: string; color: ProjectColor }): Promise<Project>
    renameProject(id: string, input: { name: string }): Promise<Project>
    changeProjectColor(id: string, color: ProjectColor): Promise<Project>
    moveToProject(notebookId: string, projectId: string | null): Promise<Notebook>
    deleteProject(id: string, choice: ProjectDeleteChoice): Promise<void>
    deleteNotebook(id: string): Promise<void>
    trash(): Promise<TrashItem[]>
    restoreTrashItem(id: string): Promise<Notebook | null>
    deleteForever(id: string): Promise<void>
    emptyTrash(): Promise<void>
    listChats(notebookId: string): Promise<Chat[]>
    createChat(notebookId: string): Promise<Chat>
    renameChat(id: string, input: { title: string }): Promise<Chat>
    setFirstQuestion(id: string, question: string): Promise<Chat>
    deleteChat(id: string): Promise<void>
    listNotes(notebookId: string): Promise<Note[]>
    createNote(notebookId: string): Promise<Note>
    getNote(id: string): Promise<Note | null>
    saveNote(id: string, markdown: string): Promise<Note>
    renameNote(id: string, title: string): Promise<Note>
    saveAnswerToNewNote(messageId: string): Promise<Note>
    appendAnswerToNote(messageId: string, noteId: string): Promise<Note>
    noteCitation(id: string): Promise<NoteCitation | null>
    turnNoteIntoSource(noteId: string): Promise<Source>
    updateNoteSource(noteId: string): Promise<Source>
    noteSource(noteId: string): Promise<Source | null>
    deleteNote(id: string): Promise<void>
    chatSourceSelection(chatId: string): Promise<string[]>
    setChatSourceSelection(chatId: string, sourceIds: string[]): Promise<void>
    studioSourceSelection(notebookId: string): Promise<string[]>
    setStudioSourceSelection(notebookId: string, sourceIds: string[]): Promise<void>
    selectNewSourceInAllChats(notebookId: string, sourceId: string): Promise<void>
  }
  voices: {
    list(): Promise<Voice[]>
  }
  lineUp: {
    getDefault(): Promise<DefaultLineUp>
    hostCountOptions(): Promise<HostCountOption[]>
    setHostCount(hostCount: HostCount): Promise<void>
    setHost(slot: HostSlot, input: DefaultHostInput): Promise<void>
  }
  roles: {
    list(): Promise<Role[]>
    add(input: RoleInput): Promise<Role>
    update(id: string, input: RoleInput): Promise<Role>
    delete(id: string): Promise<void>
    usage(id: string): Promise<RoleUsage[]>
    restoreDefault(id: string): Promise<Role>
    restoreAll(): Promise<void>
  }
  artifactThemes: {
    list(): Promise<ArtifactTheme[]>
    get(id: string): Promise<ArtifactTheme | null>
    update(id: string, changes: Partial<ArtifactTheme>): Promise<ArtifactTheme>
    restore(id: string): Promise<ArtifactTheme>
    restoreIllustrationPalette(themeId: string): Promise<ArtifactTheme>
    create(sourceId: string, name: string): Promise<ArtifactTheme>
    rename(id: string, name: string): Promise<ArtifactTheme>
    delete(id: string): Promise<void>
    getDefault(): Promise<ArtifactTheme>
    setDefault(id: string): Promise<void>
    listStyles(): Promise<IllustrationStyle[]>
    getStyle(id: string): Promise<IllustrationStyle | null>
    updateStyle(id: string, changes: Partial<IllustrationStyle>): Promise<IllustrationStyle>
    restoreStyle(id: string): Promise<IllustrationStyle>
    createStyle(sourceId: string, name: string): Promise<IllustrationStyle>
    renameStyle(id: string, name: string): Promise<IllustrationStyle>
    deleteStyle(id: string): Promise<void>
    snapshot(themeId: string, styleId?: string): Promise<ArtifactSnapshot>
    canDrawSample(): Promise<{ available: boolean; reason?: string }>
    drawSample(themeId: string): Promise<string>
  }
  tags: {
    list(kind: TagKind): Promise<TagWithUsage[]>
    create(kind: TagKind, name: string): Promise<Tag>
    rename(id: string, name: string): Promise<Tag>
    delete(id: string): Promise<void>
    usage(id: string): Promise<number>
    sourceTags(sourceId: string): Promise<Tag[]>
    setSourceTags(sourceId: string, tagIds: string[]): Promise<void>
    addTagToSources(tagId: string, sourceIds: string[]): Promise<void>
    removeTagFromSources(tagId: string, sourceIds: string[]): Promise<void>
    notebookTags(notebookId: string): Promise<Tag[]>
    setNotebookTags(notebookId: string, tagIds: string[]): Promise<void>
  }
  settings: {
    [Method in keyof Settings]: (...args: Parameters<Settings[Method]>) => Promise<ReturnType<Settings[Method]>>
  }
}

export type ViewerSource =
  | { kind: 'pdf'; title: string; fileName: string; url: string }
  | { kind: 'text'; title: string; fileName: string; blocks: { location: string; text: string }[] }
  | { kind: 'missing'; title: string; fileName: string; message: string }

export const artifactsChannels = {
  exportSlides: 'artifacts:export-slides',
  exportVideo: 'artifacts:export-video',
  list: 'artifacts:list', getPodcast: 'artifacts:get-podcast', getSlides: 'artifacts:get-slides', getVideo: 'artifacts:get-video', rename: 'artifacts:rename', trash: 'artifacts:trash', changed: 'artifacts:changed',
} as const

export const settingsChannels = {
  get: 'settings:get',
  set: 'settings:set',
  videoDefaults: 'settings:video-defaults',
  slidesDefaults: 'settings:slides-defaults',
} as const

export const duplicatesChannels = {
  forSource: 'duplicates:for-source', keepBoth: 'duplicates:keep-both', replace: 'duplicates:replace',
} as const

export const setupChannels = { paths: 'setup:paths', check: 'setup:check', complete: 'setup:complete', illustrationModelsAvailable: 'setup:illustration-models-available' } as const
export const illustrationModelChannels = {
  zImageAvailable: 'illustration-models:z-image-available',
  select: 'illustration-models:select',
  downloadZImage: 'illustration-models:download-z-image',
  cancelDownload: 'illustration-models:cancel-download',
  deleteZImage: 'illustration-models:delete-z-image',
  progress: 'illustration-models:progress',
} as const

export const libraryChannels = {
  enrichNow: 'library:enrich-now',
  figures: 'library:figures',
  import: 'library:import',
  browseFiles: 'library:browse-files',
  browseFolder: 'library:browse-folder',
  listNotebookSources: 'library:list-notebook-sources',
  listLibrary: 'library:list-library',
  rename: 'library:rename',
  searchLibrary: 'library:search-library',
  recentLibrarySources: 'library:recent-library-sources',
  addToNotebook: 'library:add-to-notebook',
  copyToNotebooks: 'library:copy-to-notebooks',
  copyManyToNotebooks: 'library:copy-many-to-notebooks',
  moveToNotebook: 'library:move-to-notebook',
  addToLibraryAndCopy: 'library:add-to-library-and-copy',
  addToLibraryAndMove: 'library:add-to-library-and-move',
  removeFromNotebook: 'library:remove-from-notebook',
  sourceUsage: 'library:source-usage',
  usageOfMany: 'library:usage-of-many',
  deleteFromLibrary: 'library:delete-from-library',
  deleteManyFromLibrary: 'library:delete-many-from-library',
  retry: 'library:retry',
  reread: 'library:reread',
  locate: 'library:locate',
  addToLibrary: 'library:add-to-library',
  viewerSource: 'library:viewer-source',
  details: 'library:details',
  setDetails: 'library:set-details',
  exportBibtex: 'library:export-bibtex',
  importBibtex: 'library:import-bibtex',
  stateChanged: 'library:state-changed',
} as const

export const workspaceChannels = {
  create: 'workspace:create',
  list: 'workspace:list',
  recentNotebooks: 'workspace:recent-notebooks',
  rename: 'workspace:rename',
  open: 'workspace:open',
  listProjects: 'workspace:list-projects', createProject: 'workspace:create-project', renameProject: 'workspace:rename-project',
  changeProjectColor: 'workspace:change-project-color', moveToProject: 'workspace:move-to-project', deleteProject: 'workspace:delete-project',
  deleteNotebook: 'workspace:delete-notebook', trash: 'workspace:trash', restoreTrashItem: 'workspace:restore-trash-item',
  deleteForever: 'workspace:delete-forever', emptyTrash: 'workspace:empty-trash',
  listChats: 'workspace:list-chats', createChat: 'workspace:create-chat', renameChat: 'workspace:rename-chat',
  setFirstQuestion: 'workspace:set-first-question', deleteChat: 'workspace:delete-chat',
  listNotes: 'workspace:list-notes', createNote: 'workspace:create-note', getNote: 'workspace:get-note',
  saveNote: 'workspace:save-note', renameNote: 'workspace:rename-note', deleteNote: 'workspace:delete-note',
  saveAnswerToNewNote: 'workspace:save-answer-to-new-note', appendAnswerToNote: 'workspace:append-answer-to-note', noteCitation: 'workspace:note-citation',
  turnNoteIntoSource: 'workspace:turn-note-into-source', updateNoteSource: 'workspace:update-note-source', noteSource: 'workspace:note-source',
  chatSourceSelection: 'workspace:chat-source-selection', setChatSourceSelection: 'workspace:set-chat-source-selection',
  studioSourceSelection: 'workspace:studio-source-selection', setStudioSourceSelection: 'workspace:set-studio-source-selection',
  selectNewSourceInAllChats: 'workspace:select-new-source-in-all-chats',
} as const

export const rolesChannels = {
  list: 'roles:list',
  usage: 'roles:usage',
  add: 'roles:add',
  update: 'roles:update',
  delete: 'roles:delete',
  restoreDefault: 'roles:restore-default',
  restoreAll: 'roles:restore-all',
} as const

export const tagsChannels = {
  list: 'tags:list', create: 'tags:create', rename: 'tags:rename', delete: 'tags:delete', usage: 'tags:usage',
  sourceTags: 'tags:source-tags', setSourceTags: 'tags:set-source-tags',
  addTagToSources: 'tags:add-tag-to-sources', removeTagFromSources: 'tags:remove-tag-from-sources',
  notebookTags: 'tags:notebook-tags', setNotebookTags: 'tags:set-notebook-tags',
} as const

export const voicesChannels = { list: 'voices:list' } as const

export const lineUpChannels = {
  getDefault: 'line-up:get-default',
  hostCountOptions: 'line-up:host-count-options',
  setHostCount: 'line-up:set-host-count',
  setHost: 'line-up:set-host',
} as const
