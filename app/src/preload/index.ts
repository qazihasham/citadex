import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { chatChannels } from '../shared/chat'
import { jobsChannels } from '../shared/jobs'
import { closeWarningChannels } from '../shared/citadex'
import { artifactThemeChannels } from '../shared/artifact-themes'
import { duplicatesChannels } from '../shared/citadex'
import { artifactsChannels } from '../shared/citadex'
import type { SlidesJobInput } from '../shared/slides'
import type { DeckVideoInput, SlidesVideoInput, VideoFormatJobInput, VideoJobInput } from '../shared/video'
import { illustrationModelChannels, libraryChannels, lineUpChannels, rolesChannels, settingsChannels, setupChannels, tagsChannels, voicesChannels, workspaceChannels, type Citadex, type NotebookOnlyResult } from '../shared/citadex'

const citadex: Citadex = {
  closeWarning: {
    onRequest: listener => {
      const handler = (_event: Electron.IpcRendererEvent, title: string) => listener(title)
      ipcRenderer.on(closeWarningChannels.request, handler)
      return () => ipcRenderer.removeListener(closeWarningChannels.request, handler)
    },
    resolve: shouldClose => ipcRenderer.send(closeWarningChannels.resolve, shouldClose),
  },
  artifacts: {
    list: notebookId => ipcRenderer.invoke(artifactsChannels.list, notebookId),
    getPodcast: id => ipcRenderer.invoke(artifactsChannels.getPodcast, id),
    getSlides: id => ipcRenderer.invoke(artifactsChannels.getSlides, id),
    exportSlides: (id, format) => ipcRenderer.invoke(artifactsChannels.exportSlides, id, format),
    getVideo: id => ipcRenderer.invoke(artifactsChannels.getVideo, id),
    exportVideo: (id, format) => ipcRenderer.invoke(artifactsChannels.exportVideo, id, format),
    rename: (id, title) => ipcRenderer.invoke(artifactsChannels.rename, id, title),
    trash: id => ipcRenderer.invoke(artifactsChannels.trash, id),
    onChanged: listener => {
      const handler = (_event: Electron.IpcRendererEvent, notebookId: string) => listener(notebookId)
      ipcRenderer.on(artifactsChannels.changed, handler)
      return () => ipcRenderer.removeListener(artifactsChannels.changed, handler)
    },
  },
  duplicates: {
    forSource: sourceId => ipcRenderer.invoke(duplicatesChannels.forSource, sourceId),
    keepBoth: (newerId, olderId) => ipcRenderer.invoke(duplicatesChannels.keepBoth, newerId, olderId),
    replace: (newerId, olderId) => ipcRenderer.invoke(duplicatesChannels.replace, newerId, olderId),
  },
  jobs: {
    listAll: () => ipcRenderer.invoke(jobsChannels.listAll),
    queueState: () => ipcRenderer.invoke(jobsChannels.queueState),
    move: (id, toIndex) => ipcRenderer.invoke(jobsChannels.move, id, toIndex),
    runNext: id => ipcRenderer.invoke(jobsChannels.runNext, id),
    pause: id => ipcRenderer.invoke(jobsChannels.pause, id),
    resume: id => ipcRenderer.invoke(jobsChannels.resume, id),
    pauseQueue: () => ipcRenderer.invoke(jobsChannels.pauseQueue),
    resumeQueue: () => ipcRenderer.invoke(jobsChannels.resumeQueue),
    remove: id => ipcRenderer.invoke(jobsChannels.remove, id),
    undoRemove: id => ipcRenderer.invoke(jobsChannels.undoRemove, id),
    onQueueChange: listener => {
      const handler = (_event: Electron.IpcRendererEvent, state: Parameters<typeof listener>[0]) => listener(state)
      ipcRenderer.on(jobsChannels.queueChanged, handler)
      return () => ipcRenderer.removeListener(jobsChannels.queueChanged, handler)
    },
    list: notebookId => ipcRenderer.invoke(jobsChannels.list, notebookId),
    cancel: id => ipcRenderer.invoke(jobsChannels.cancel, id),
    retry: id => ipcRenderer.invoke(jobsChannels.retry, id),
    onStateChange: listener => {
      const handler = (_event: Electron.IpcRendererEvent, job: Parameters<typeof listener>[0]) => listener(job)
      ipcRenderer.on(jobsChannels.stateChanged, handler)
      return () => ipcRenderer.removeListener(jobsChannels.stateChanged, handler)
    },
    ...(import.meta.env.DEV ? { startDemo: (notebookId: string) => ipcRenderer.invoke(jobsChannels.startDemo, notebookId) } : {}),
    startDeepDive: (notebookId, input) => ipcRenderer.invoke(jobsChannels.startDeepDive, notebookId, input),
    startSlides: (notebookId: string, input: SlidesJobInput) => ipcRenderer.invoke(jobsChannels.startSlides, notebookId, input),
    startVideo: (notebookId: string, input: VideoJobInput) => ipcRenderer.invoke(jobsChannels.startVideo, notebookId, input),
    startSlidesVideo: (notebookId: string, input: SlidesVideoInput) => ipcRenderer.invoke(jobsChannels.startSlidesVideo, notebookId, input),
    startDeckVideo: (notebookId: string, input: DeckVideoInput) => ipcRenderer.invoke(jobsChannels.startDeckVideo, notebookId, input),
    startVideoFormat: (notebookId: string, input: VideoFormatJobInput) => ipcRenderer.invoke(jobsChannels.startVideoFormat, notebookId, input),
  },
  setup: {
    paths: () => ipcRenderer.invoke(setupChannels.paths),
    check: (paths) => ipcRenderer.invoke(setupChannels.check, paths),
    complete: (paths, createStorageRoot) => ipcRenderer.invoke(setupChannels.complete, paths, createStorageRoot),
    illustrationModelsAvailable: () => ipcRenderer.invoke(setupChannels.illustrationModelsAvailable),
  },
  illustrationModels: {
    zImageAvailable: () => ipcRenderer.invoke(illustrationModelChannels.zImageAvailable),
    select: model => ipcRenderer.invoke(illustrationModelChannels.select, model),
    downloadZImage: () => ipcRenderer.invoke(illustrationModelChannels.downloadZImage),
    cancelDownload: () => ipcRenderer.invoke(illustrationModelChannels.cancelDownload),
    deleteZImage: () => ipcRenderer.invoke(illustrationModelChannels.deleteZImage),
    onProgress: listener => {
      const handler = (_event: Electron.IpcRendererEvent, progress: Parameters<typeof listener>[0]) => listener(progress)
      ipcRenderer.on(illustrationModelChannels.progress, handler)
      return () => ipcRenderer.removeListener(illustrationModelChannels.progress, handler)
    },
  },
  chat: {
    ask: (chatId, question) => ipcRenderer.invoke(chatChannels.ask, chatId, question),
    messages: (chatId) => ipcRenderer.invoke(chatChannels.messages, chatId),
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: Parameters<typeof listener>[0]) => listener(progress)
      ipcRenderer.on(chatChannels.progress, handler)
      return () => ipcRenderer.removeListener(chatChannels.progress, handler)
    },
  },
  library: {
    enrichNow: sourceId => ipcRenderer.invoke(libraryChannels.enrichNow, sourceId),
    figures: sourceId => ipcRenderer.invoke(libraryChannels.figures, sourceId),
    import: (notebookId, filePaths, options) => ipcRenderer.invoke(libraryChannels.import, notebookId, filePaths, options),
    browseFiles: () => ipcRenderer.invoke(libraryChannels.browseFiles),
    browseFolder: () => ipcRenderer.invoke(libraryChannels.browseFolder),
    getPathForFile: (file) => webUtils.getPathForFile(file),
    listNotebookSources: (notebookId) => ipcRenderer.invoke(libraryChannels.listNotebookSources, notebookId),
    listLibrary: (options) => ipcRenderer.invoke(libraryChannels.listLibrary, options),
    rename: (sourceId, title) => ipcRenderer.invoke(libraryChannels.rename, sourceId, title),
    searchLibrary: (notebookId, query) => ipcRenderer.invoke(libraryChannels.searchLibrary, notebookId, query),
    recentLibrarySources: (notebookId, limit) => ipcRenderer.invoke(libraryChannels.recentLibrarySources, notebookId, limit),
    addToNotebook: (notebookId, sourceId) => ipcRenderer.invoke(libraryChannels.addToNotebook, notebookId, sourceId),
    copyToNotebooks: (sourceId, notebookIds): Promise<NotebookOnlyResult<{ sourceId: string; added: string[] }>> => ipcRenderer.invoke(libraryChannels.copyToNotebooks, sourceId, notebookIds),
    copyManyToNotebooks: (sourceIds, notebookIds) => ipcRenderer.invoke(libraryChannels.copyManyToNotebooks, sourceIds, notebookIds),
    moveToNotebook: (sourceId, fromNotebookId, toNotebookId): Promise<NotebookOnlyResult<{ sourceId: string; orphaned: boolean }>> => ipcRenderer.invoke(libraryChannels.moveToNotebook, sourceId, fromNotebookId, toNotebookId),
    addToLibraryAndCopy: (sourceId, notebookIds) => ipcRenderer.invoke(libraryChannels.addToLibraryAndCopy, sourceId, notebookIds),
    addToLibraryAndMove: (sourceId, fromNotebookId, toNotebookId) => ipcRenderer.invoke(libraryChannels.addToLibraryAndMove, sourceId, fromNotebookId, toNotebookId),
    removeFromNotebook: (notebookId, sourceId) => ipcRenderer.invoke(libraryChannels.removeFromNotebook, notebookId, sourceId),
    sourceUsage: sourceId => ipcRenderer.invoke(libraryChannels.sourceUsage, sourceId),
    usageOfMany: sourceIds => ipcRenderer.invoke(libraryChannels.usageOfMany, sourceIds),
    deleteFromLibrary: sourceId => ipcRenderer.invoke(libraryChannels.deleteFromLibrary, sourceId),
    deleteManyFromLibrary: sourceIds => ipcRenderer.invoke(libraryChannels.deleteManyFromLibrary, sourceIds),
    retry: (sourceId) => ipcRenderer.invoke(libraryChannels.retry, sourceId),
    reread: (sourceId) => ipcRenderer.invoke(libraryChannels.reread, sourceId),
    locate: (sourceId, filePath, allowChanged) => ipcRenderer.invoke(libraryChannels.locate, sourceId, filePath, allowChanged),
    addToLibrary: (sourceId) => ipcRenderer.invoke(libraryChannels.addToLibrary, sourceId),
    viewerSource: (sourceId) => ipcRenderer.invoke(libraryChannels.viewerSource, sourceId),
    details: (sourceId) => ipcRenderer.invoke(libraryChannels.details, sourceId),
    setDetails: (sourceId, partial) => ipcRenderer.invoke(libraryChannels.setDetails, sourceId, partial),
    exportBibtex: (selection) => ipcRenderer.invoke(libraryChannels.exportBibtex, selection),
    importBibtex: () => ipcRenderer.invoke(libraryChannels.importBibtex),
    onStateChange: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, source: Parameters<typeof listener>[0]) => listener(source)
      ipcRenderer.on(libraryChannels.stateChanged, handler)
      return () => ipcRenderer.removeListener(libraryChannels.stateChanged, handler)
    },
  },
  workspace: {
    create: (input) => ipcRenderer.invoke(workspaceChannels.create, input),
    list: () => ipcRenderer.invoke(workspaceChannels.list),
    recentNotebooks: () => ipcRenderer.invoke(workspaceChannels.recentNotebooks),
    rename: (id, input) => ipcRenderer.invoke(workspaceChannels.rename, id, input),
    open: (id) => ipcRenderer.invoke(workspaceChannels.open, id),
    listProjects: () => ipcRenderer.invoke(workspaceChannels.listProjects),
    createProject: (input) => ipcRenderer.invoke(workspaceChannels.createProject, input),
    renameProject: (id, input) => ipcRenderer.invoke(workspaceChannels.renameProject, id, input),
    changeProjectColor: (id, color) => ipcRenderer.invoke(workspaceChannels.changeProjectColor, id, color),
    moveToProject: (notebookId, projectId) => ipcRenderer.invoke(workspaceChannels.moveToProject, notebookId, projectId),
    deleteProject: (id, choice) => ipcRenderer.invoke(workspaceChannels.deleteProject, id, choice),
    deleteNotebook: (id) => ipcRenderer.invoke(workspaceChannels.deleteNotebook, id),
    trash: () => ipcRenderer.invoke(workspaceChannels.trash),
    restoreTrashItem: (id) => ipcRenderer.invoke(workspaceChannels.restoreTrashItem, id),
    deleteForever: (id) => ipcRenderer.invoke(workspaceChannels.deleteForever, id),
    emptyTrash: () => ipcRenderer.invoke(workspaceChannels.emptyTrash),
    listChats: (notebookId) => ipcRenderer.invoke(workspaceChannels.listChats, notebookId),
    createChat: (notebookId) => ipcRenderer.invoke(workspaceChannels.createChat, notebookId),
    renameChat: (id, input) => ipcRenderer.invoke(workspaceChannels.renameChat, id, input),
    setFirstQuestion: (id, question) => ipcRenderer.invoke(workspaceChannels.setFirstQuestion, id, question),
    deleteChat: (id) => ipcRenderer.invoke(workspaceChannels.deleteChat, id),
    listNotes: (notebookId) => ipcRenderer.invoke(workspaceChannels.listNotes, notebookId),
    createNote: (notebookId) => ipcRenderer.invoke(workspaceChannels.createNote, notebookId),
    getNote: (id) => ipcRenderer.invoke(workspaceChannels.getNote, id),
    saveNote: (id, markdown) => ipcRenderer.invoke(workspaceChannels.saveNote, id, markdown),
    renameNote: (id, title) => ipcRenderer.invoke(workspaceChannels.renameNote, id, title),
      saveAnswerToNewNote: (messageId) => ipcRenderer.invoke(workspaceChannels.saveAnswerToNewNote, messageId),
      appendAnswerToNote: (messageId, noteId) => ipcRenderer.invoke(workspaceChannels.appendAnswerToNote, messageId, noteId),
      noteCitation: (id) => ipcRenderer.invoke(workspaceChannels.noteCitation, id),
    turnNoteIntoSource: (noteId) => ipcRenderer.invoke(workspaceChannels.turnNoteIntoSource, noteId),
    updateNoteSource: (noteId) => ipcRenderer.invoke(workspaceChannels.updateNoteSource, noteId),
    noteSource: (noteId) => ipcRenderer.invoke(workspaceChannels.noteSource, noteId),
    deleteNote: (id) => ipcRenderer.invoke(workspaceChannels.deleteNote, id),
    chatSourceSelection: (chatId) => ipcRenderer.invoke(workspaceChannels.chatSourceSelection, chatId),
    setChatSourceSelection: (chatId, sourceIds) => ipcRenderer.invoke(workspaceChannels.setChatSourceSelection, chatId, sourceIds),
    studioSourceSelection: (notebookId) => ipcRenderer.invoke(workspaceChannels.studioSourceSelection, notebookId),
    setStudioSourceSelection: (notebookId, sourceIds) => ipcRenderer.invoke(workspaceChannels.setStudioSourceSelection, notebookId, sourceIds),
    selectNewSourceInAllChats: (notebookId, sourceId) => ipcRenderer.invoke(workspaceChannels.selectNewSourceInAllChats, notebookId, sourceId),
  },
  voices: {
    list: () => ipcRenderer.invoke(voicesChannels.list),
  },
  lineUp: {
    getDefault: () => ipcRenderer.invoke(lineUpChannels.getDefault),
    hostCountOptions: () => ipcRenderer.invoke(lineUpChannels.hostCountOptions),
    setHostCount: (hostCount) => ipcRenderer.invoke(lineUpChannels.setHostCount, hostCount),
    setHost: (slot, input) => ipcRenderer.invoke(lineUpChannels.setHost, slot, input),
  },
  roles: {
    list: () => ipcRenderer.invoke(rolesChannels.list),
    usage: (id) => ipcRenderer.invoke(rolesChannels.usage, id),
    add: (input) => ipcRenderer.invoke(rolesChannels.add, input),
    update: (id, input) => ipcRenderer.invoke(rolesChannels.update, id, input),
    delete: (id) => ipcRenderer.invoke(rolesChannels.delete, id),
    restoreDefault: (id) => ipcRenderer.invoke(rolesChannels.restoreDefault, id),
    restoreAll: () => ipcRenderer.invoke(rolesChannels.restoreAll),
  },
  artifactThemes: {
    list: () => ipcRenderer.invoke(artifactThemeChannels.listThemes),
    get: id => ipcRenderer.invoke(artifactThemeChannels.getTheme, id),
    update: (id, changes) => ipcRenderer.invoke(artifactThemeChannels.updateTheme, id, changes),
    restore: id => ipcRenderer.invoke(artifactThemeChannels.restoreTheme, id),
    restoreIllustrationPalette: themeId => ipcRenderer.invoke(artifactThemeChannels.restoreIllustrationPalette, themeId),
    create: (sourceId, name) => ipcRenderer.invoke(artifactThemeChannels.createTheme, sourceId, name),
    rename: (id, name) => ipcRenderer.invoke(artifactThemeChannels.renameTheme, id, name),
    delete: id => ipcRenderer.invoke(artifactThemeChannels.deleteTheme, id),
    getDefault: () => ipcRenderer.invoke(artifactThemeChannels.getDefaultTheme),
    setDefault: id => ipcRenderer.invoke(artifactThemeChannels.setDefaultTheme, id),
    listStyles: () => ipcRenderer.invoke(artifactThemeChannels.listStyles),
    getStyle: id => ipcRenderer.invoke(artifactThemeChannels.getStyle, id),
    updateStyle: (id, changes) => ipcRenderer.invoke(artifactThemeChannels.updateStyle, id, changes),
    restoreStyle: id => ipcRenderer.invoke(artifactThemeChannels.restoreStyle, id),
    createStyle: (sourceId, name) => ipcRenderer.invoke(artifactThemeChannels.createStyle, sourceId, name),
    renameStyle: (id, name) => ipcRenderer.invoke(artifactThemeChannels.renameStyle, id, name),
    deleteStyle: id => ipcRenderer.invoke(artifactThemeChannels.deleteStyle, id),
    snapshot: (themeId, styleId) => ipcRenderer.invoke(artifactThemeChannels.snapshot, themeId, styleId),
    canDrawSample: async () => {
      const available = await ipcRenderer.invoke(setupChannels.illustrationModelsAvailable)
      return available ? { available: true } : { available: false, reason: 'No Illustration model. Run Setup to check the model files.' }
    },
    drawSample: themeId => ipcRenderer.invoke(artifactThemeChannels.drawSample, themeId),
  },
  tags: {
    list: kind => ipcRenderer.invoke(tagsChannels.list, kind),
    create: (kind, name) => ipcRenderer.invoke(tagsChannels.create, kind, name),
    rename: (id, name) => ipcRenderer.invoke(tagsChannels.rename, id, name),
    delete: id => ipcRenderer.invoke(tagsChannels.delete, id),
    usage: id => ipcRenderer.invoke(tagsChannels.usage, id),
    sourceTags: sourceId => ipcRenderer.invoke(tagsChannels.sourceTags, sourceId),
    setSourceTags: (sourceId, tagIds) => ipcRenderer.invoke(tagsChannels.setSourceTags, sourceId, tagIds),
    addTagToSources: (tagId, sourceIds) => ipcRenderer.invoke(tagsChannels.addTagToSources, tagId, sourceIds),
    removeTagFromSources: (tagId, sourceIds) => ipcRenderer.invoke(tagsChannels.removeTagFromSources, tagId, sourceIds),
    notebookTags: notebookId => ipcRenderer.invoke(tagsChannels.notebookTags, notebookId),
    setNotebookTags: (notebookId, tagIds) => ipcRenderer.invoke(tagsChannels.setNotebookTags, notebookId, tagIds),
  },
  settings: {
    get: (key) => ipcRenderer.invoke(settingsChannels.get, key),
    set: (key, value) => ipcRenderer.invoke(settingsChannels.set, key, value),
    videoDefaults: () => ipcRenderer.invoke(settingsChannels.videoDefaults),
    slidesDefaults: () => ipcRenderer.invoke(settingsChannels.slidesDefaults),
  },
}

contextBridge.exposeInMainWorld('citadex', citadex)
