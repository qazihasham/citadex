import { libraryChannels, lineUpChannels, rolesChannels, settingsChannels, setupChannels, tagsChannels, voicesChannels, workspaceChannels, type HostCount, type HostSlot, type LibraryListOptions, type LineUp, type ProjectColor, type ProjectDeleteChoice, type RoleInput, type Settings, type TagKind, type Tags, type Workspace } from '../shared/citadex'
import type { SetupService } from './setup-service'
import { validateSetupPaths } from './setup-service'
import type { Library } from './library'
import { NotebookOnlySourceError } from './library'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { chatChannels, type ChatPipeline } from '../shared/chat'
import { jobsChannels, type Job } from '../shared/jobs'
import { DEEP_DIVE_MINUTES, type DeepDiveInput } from '../shared/deep-dive'
import type { Jobs } from './jobs'
import { bibliographicFields } from './bibliography'
import type { BibliographicFieldsPartial } from './bibliography'
import { duplicatesChannels, type Duplicates } from '../shared/citadex'
import { artifactsChannels } from '../shared/citadex'
import type { Artifacts } from './artifacts'
import type { SlidesInput, SlidesJobInput } from '../shared/slides'
import type { DeckVideoInput, SlidesVideoInput, SlidesVideoSettings, VideoFormatJobInput, VideoInput, VideoJobInput } from '../shared/video'
import { artifactThemeChannels } from '../shared/artifact-themes'
import type { ArtifactThemes } from './artifact-themes'
import { drawIllustration, type IllustrationEngine } from './illustration-engine'
import type { EngineScheduler } from './engine-scheduler'

export const illustrationSampleSubject = 'A small paper boat sailing beneath a crescent moon'

export function registerSlidesExportHandlers(ipcMain: IpcMainLike, exporter: (id: string, format: 'pptx' | 'pdf') => Promise<string | null>): void {
  ipcMain.handle(artifactsChannels.exportSlides, (_event, ...args) => {
    const [id, format] = args
    if (args.length !== 2 || typeof id !== 'string' || !id.trim() || (format !== 'pptx' && format !== 'pdf')) throw new TypeError('Artifact id and export format are invalid')
    return exporter(id, format)
  })
}

export function registerVideoExportHandlers(ipcMain: IpcMainLike, exporter: (id: string, format: 'landscape' | 'portrait') => Promise<string | null>): void {
  ipcMain.handle(artifactsChannels.exportVideo, (_event, ...args) => {
    const [id, format] = args
    if (args.length !== 2 || typeof id !== 'string' || !id.trim() || (format !== 'landscape' && format !== 'portrait')) throw new TypeError('Artifact id and video format are invalid')
    return exporter(id, format)
  })
}

export function registerIllustrationHandlers(ipcMain: IpcMainLike, store: ArtifactThemes, scheduler: EngineScheduler, engine: IllustrationEngine): void {
  const themeId = (value: unknown) => { if (typeof value !== 'string' || !value.trim()) throw new TypeError('Artifact theme id must be a non-empty string'); return value }
  ipcMain.handle(artifactThemeChannels.drawSample, async (_event, value) => {
    const snapshot = store.snapshot(themeId(value))
    const png = await drawIllustration({ subject: illustrationSampleSubject, styleSheet: snapshot.style.sheet ?? '', palette: snapshot.theme.illustrationPalette, seed: 220 }, scheduler, engine)
    return `data:image/png;base64,${png.toString('base64')}`
  })
}

export function registerArtifactsHandlers(ipcMain: IpcMainLike, artifacts: Artifacts): void {
  for (const [method, action] of [
    ['list', (id: string) => artifacts.listArtifacts(id)],
    ['getPodcast', (id: string) => artifacts.getPodcast(id)],
    ['getSlides', (id: string) => artifacts.getSlides(id)],
    ['getVideo', (id: string) => artifacts.getVideo(id)],
    ['trash', (id: string) => artifacts.trashArtifact(id)],
  ] as const) {
    ipcMain.handle(artifactsChannels[method], (_event, ...args) => {
      if (args.length !== 1 || typeof args[0] !== 'string' || !args[0].trim()) throw new TypeError('Artifact or Notebook id must be a non-empty string')
      return action(args[0])
    })
  }
  ipcMain.handle(artifactsChannels.rename, (_event, ...args) => {
    const [id, title] = args
    if (args.length !== 2 || typeof id !== 'string' || !id.trim() || typeof title !== 'string' || !title.trim()) throw new TypeError('Artifact id and title must be non-empty strings')
    return artifacts.renameArtifact(id, title)
  })
}

export function registerDuplicatesHandlers(ipcMain: IpcMainLike, duplicates: Duplicates): void {
  ipcMain.handle(duplicatesChannels.forSource, (_event, ...args) => {
    const [sourceId] = args
    if (args.length !== 1 || typeof sourceId !== 'string' || !sourceId.trim()) throw new TypeError('Source id must be a non-empty string')
    return duplicates.forSource(sourceId)
  })
  for (const method of ['keepBoth', 'replace'] as const) {
    ipcMain.handle(duplicatesChannels[method], (_event, ...args) => {
      const [newerId, olderId] = args
      if (args.length !== 2 || typeof newerId !== 'string' || !newerId.trim() || typeof olderId !== 'string' || !olderId.trim() || newerId === olderId) throw new TypeError('Two distinct Source ids must be non-empty strings')
      return duplicates[method](newerId, olderId)
    })
  }
}

export function registerJobsHandlers(ipcMain: IpcMainLike, jobs: Pick<Jobs, 'list' | 'cancel' | 'retry' | 'enqueue' | 'listAll' | 'queueState' | 'move' | 'runNext' | 'pause' | 'resume' | 'pauseQueue' | 'resumeQueue' | 'remove' | 'undoRemove'>, startDemo?: (notebookId: string) => Job, isNotebookSource?: (notebookId: string, sourceId: string) => boolean, lineUp?: Pick<LineUp, 'hostCountOptions' | 'listVoices' | 'listRoles'>, artifactThemes?: Pick<ArtifactThemes, 'snapshot' | 'getDefaultTheme'>, isReadyDeckSource?: (notebookId: string, sourceId: string) => boolean, videoFormats?: Artifacts['videoFormats'], isSlidesArtifact?: (notebookId: string, artifactId: string) => boolean): void {
  const register = (channel: string, action: (id: string) => unknown) => {
    ipcMain.handle(channel, (_event, ...args) => {
      const [id] = args
      if (args.length !== 1 || typeof id !== 'string' || !id.trim()) throw new TypeError('Job or Notebook id must be a non-empty string')
      return action(id)
    })
  }
  register(jobsChannels.list, id => jobs.list(id))
  register(jobsChannels.cancel, id => jobs.cancel(id))
  register(jobsChannels.retry, id => jobs.retry(id))
  for (const method of ['pause', 'resume', 'runNext', 'remove', 'undoRemove'] as const) register(jobsChannels[method], id => jobs[method](id))
  for (const method of ['listAll', 'queueState', 'pauseQueue', 'resumeQueue'] as const) {
    ipcMain.handle(jobsChannels[method], (_event, ...args) => {
      if (args.length) throw new TypeError('This Queue action takes no arguments')
      return jobs[method]()
    })
  }
  ipcMain.handle(jobsChannels.move, (_event, ...args) => {
    const [id, toIndex] = args
    if (args.length !== 2 || typeof id !== 'string' || !id.trim() || typeof toIndex !== 'number' || !Number.isInteger(toIndex) || toIndex < 0) throw new TypeError('Job id and Queue index are invalid')
    return jobs.move(id, toIndex)
  })
  if (startDemo) register(jobsChannels.startDemo, startDemo)
  if (isNotebookSource && artifactThemes) ipcMain.handle(jobsChannels.startSlides, (_event, ...args) => {
    const [notebookId, rawInput] = args
    if (args.length !== 2 || typeof notebookId !== 'string' || !notebookId.trim()) throw new TypeError('Notebook id must be non-empty')
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) throw new TypeError('Slides input is invalid')
    const input = rawInput as Partial<SlidesJobInput>
    const allowedKeys = new Set(['sourceIds', 'slideCount', 'focus', 'slideInstructions', 'themeId', 'illustrationStyleId'])
    if (Object.keys(rawInput).some(key => !allowedKeys.has(key))) throw new TypeError('Slides input contains an unsupported field')
    if (![8, 12, 20].includes(input.slideCount as number)) throw new TypeError('Slide count is invalid')
    if (!Array.isArray(input.sourceIds) || input.sourceIds.length === 0 || input.sourceIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Slides Sources are invalid')
    if (input.sourceIds.some(id => !isNotebookSource(notebookId, id))) throw new TypeError('Every Source must belong to the Notebook')
    if (input.focus !== undefined && (typeof input.focus !== 'string' || input.focus.length > 2000)) throw new TypeError('Slides Focus is invalid')
    if (typeof input.slideInstructions !== 'string' || input.slideInstructions.length > 2000) throw new TypeError('Slide instructions are invalid')
    if (typeof input.themeId !== 'string' || !input.themeId.trim() || typeof input.illustrationStyleId !== 'string' || !input.illustrationStyleId.trim()) throw new TypeError('Slides Artifact theme and Illustration style are required')
    const snapshot = artifactThemes.snapshot(input.themeId, input.illustrationStyleId)
    const focus = typeof input.focus === 'string' ? input.focus.trim() : ''
    const jobInput: SlidesInput = { sourceIds: input.sourceIds, slideCount: input.slideCount as SlidesInput['slideCount'], ...(focus ? { focus } : {}), slideInstructions: input.slideInstructions, snapshot }
    return jobs.enqueue({ notebookId, type: 'slides', title: 'Slides', input: jobInput })
  })
  if (isNotebookSource && artifactThemes) ipcMain.handle(jobsChannels.startVideo, (_event, ...args) => {
    const [notebookId, rawInput] = args
    if (args.length !== 2 || typeof notebookId !== 'string' || !notebookId.trim()) throw new TypeError('Notebook id must be non-empty')
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) throw new TypeError('Video input is invalid')
    const input = rawInput as Partial<VideoJobInput>
    const allowedKeys = new Set(['sourceIds', 'focus', 'slideInstructions', 'themeId', 'illustrationStyleId', 'lengthMinutes', 'format', 'teachingStyle', 'presenterVoiceId', 'showCitations', 'showLaser'])
    if (Object.keys(rawInput).some(key => !allowedKeys.has(key))) throw new TypeError('Video input contains an unsupported field')
    if (typeof input.lengthMinutes !== 'number' || !Number.isInteger(input.lengthMinutes) || input.lengthMinutes < 1 || input.lengthMinutes > 60) throw new TypeError('Video length must be a whole number of minutes from 1 to 60')
    if (input.format !== '16:9' && input.format !== '9:16') throw new TypeError('Video format is invalid')
    if (input.teachingStyle !== 'Simple' && input.teachingStyle !== 'Standard' && input.teachingStyle !== 'Expert') throw new TypeError('Teaching style is invalid')
    if (typeof input.showCitations !== 'boolean') throw new TypeError('Show citations must be true or false')
    if (typeof input.showLaser !== 'boolean') throw new TypeError('Show the laser pointer must be true or false')
    if (typeof input.presenterVoiceId !== 'string' || !input.presenterVoiceId.trim()) throw new TypeError('Presenter voice is invalid')
    if (!Array.isArray(input.sourceIds) || input.sourceIds.length === 0 || input.sourceIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Video Sources are invalid')
    if (input.sourceIds.some(id => !isNotebookSource(notebookId, id))) throw new TypeError('Every Source must belong to the Notebook')
    if (input.focus !== undefined && (typeof input.focus !== 'string' || input.focus.length > 2000)) throw new TypeError('Video Focus is invalid')
    if (typeof input.slideInstructions !== 'string' || input.slideInstructions.length > 2000) throw new TypeError('Slide instructions are invalid')
    if (typeof input.themeId !== 'string' || !input.themeId.trim() || typeof input.illustrationStyleId !== 'string' || !input.illustrationStyleId.trim()) throw new TypeError('Video Artifact theme and Illustration style are required')
    const snapshot = artifactThemes.snapshot(input.themeId, input.illustrationStyleId)
    const focus = typeof input.focus === 'string' ? input.focus.trim() : ''
    const jobInput: VideoInput = { sourceIds: input.sourceIds, ...(focus ? { focus } : {}), slideInstructions: input.slideInstructions, snapshot, lengthMinutes: input.lengthMinutes, format: input.format, teachingStyle: input.teachingStyle, presenterVoiceId: input.presenterVoiceId, showCitations: input.showCitations, showLaser: input.showLaser }
    return jobs.enqueue({ notebookId, type: 'video', title: 'Video', input: jobInput })
  })
  if (isNotebookSource && isReadyDeckSource && artifactThemes) ipcMain.handle(jobsChannels.startSlidesVideo, (_event, ...args) => {
    const [notebookId, rawInput] = args
    if (args.length !== 2 || typeof notebookId !== 'string' || !notebookId.trim()) throw new TypeError('Notebook id must be non-empty')
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) throw new TypeError('Slides to video input is invalid')
    const input = rawInput as Partial<SlidesVideoInput>
    const allowedKeys = new Set(['deckSourceId', 'sourceIds', 'focus', 'lengthMinutes', 'format', 'teachingStyle', 'presenterVoiceId', 'showCitations', 'showLaser'])
    if (Object.keys(rawInput).some(key => !allowedKeys.has(key))) throw new TypeError('Slides to video input contains an unsupported field')
    if (typeof input.lengthMinutes !== 'number' || !Number.isInteger(input.lengthMinutes) || input.lengthMinutes < 1 || input.lengthMinutes > 60) throw new TypeError('Video length must be a whole number of minutes from 1 to 60')
    if (input.format !== '16:9' && input.format !== '9:16') throw new TypeError('Video format is invalid')
    if (input.teachingStyle !== 'Simple' && input.teachingStyle !== 'Standard' && input.teachingStyle !== 'Expert') throw new TypeError('Teaching style is invalid')
    if (typeof input.showCitations !== 'boolean') throw new TypeError('Show citations must be true or false')
    if (typeof input.showLaser !== 'boolean') throw new TypeError('Show the laser pointer must be true or false')
    if (typeof input.presenterVoiceId !== 'string' || !input.presenterVoiceId.trim()) throw new TypeError('Presenter voice is invalid')
    if (typeof input.deckSourceId !== 'string' || !input.deckSourceId.trim() || !isReadyDeckSource(notebookId, input.deckSourceId)) throw new TypeError('The deck must be a ready PDF or PPTX Source in the Notebook')
    // The other ticked Sources may be none; the deck is the video's own Source and is never listed again.
    if (!Array.isArray(input.sourceIds) || input.sourceIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Video Sources are invalid')
    if (input.sourceIds.some(id => !isNotebookSource(notebookId, id))) throw new TypeError('Every Source must belong to the Notebook')
    if (input.focus !== undefined && (typeof input.focus !== 'string' || input.focus.length > 2000)) throw new TypeError('Video Focus is invalid')
    const focus = typeof input.focus === 'string' ? input.focus.trim() : ''
    const deckSourceId = input.deckSourceId
    const jobInput: SlidesVideoSettings = { deckSourceId, sourceIds: input.sourceIds.filter(id => id !== deckSourceId), ...(focus ? { focus } : {}),
      snapshot: artifactThemes.snapshot(artifactThemes.getDefaultTheme().id), lengthMinutes: input.lengthMinutes, format: input.format,
      teachingStyle: input.teachingStyle, presenterVoiceId: input.presenterVoiceId, showCitations: input.showCitations, showLaser: input.showLaser }
    return jobs.enqueue({ notebookId, type: 'slides-video', title: 'Video', input: jobInput })
  })
  if (isSlidesArtifact) ipcMain.handle(jobsChannels.startDeckVideo, (_event, ...args) => {
    const [notebookId, rawInput] = args
    if (args.length !== 2 || typeof notebookId !== 'string' || !notebookId.trim()) throw new TypeError('Notebook id must be non-empty')
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) throw new TypeError('Make video input is invalid')
    const input = rawInput as Partial<DeckVideoInput>
    // The deck's theme, Illustrations, Sources and Focus are the Slides Artifact's own, so none of them is sent.
    const allowedKeys = new Set(['slidesArtifactId', 'lengthMinutes', 'format', 'teachingStyle', 'presenterVoiceId', 'showCitations', 'showLaser'])
    if (Object.keys(rawInput).some(key => !allowedKeys.has(key))) throw new TypeError('Make video input contains an unsupported field')
    if (typeof input.lengthMinutes !== 'number' || !Number.isInteger(input.lengthMinutes) || input.lengthMinutes < 1 || input.lengthMinutes > 60) throw new TypeError('Video length must be a whole number of minutes from 1 to 60')
    if (input.format !== '16:9' && input.format !== '9:16') throw new TypeError('Video format is invalid')
    if (input.teachingStyle !== 'Simple' && input.teachingStyle !== 'Standard' && input.teachingStyle !== 'Expert') throw new TypeError('Teaching style is invalid')
    if (typeof input.showCitations !== 'boolean') throw new TypeError('Show citations must be true or false')
    if (typeof input.showLaser !== 'boolean') throw new TypeError('Show the laser pointer must be true or false')
    if (typeof input.presenterVoiceId !== 'string' || !input.presenterVoiceId.trim()) throw new TypeError('Presenter voice is invalid')
    if (typeof input.slidesArtifactId !== 'string' || !input.slidesArtifactId.trim() || !isSlidesArtifact(notebookId, input.slidesArtifactId)) throw new TypeError('The Artifact must be a Slides Artifact in this Notebook')
    const jobInput: DeckVideoInput = { slidesArtifactId: input.slidesArtifactId, lengthMinutes: input.lengthMinutes, format: input.format, teachingStyle: input.teachingStyle,
      presenterVoiceId: input.presenterVoiceId, showCitations: input.showCitations, showLaser: input.showLaser }
    return jobs.enqueue({ notebookId, type: 'deck-video', title: 'Video', input: jobInput })
  })
  if (videoFormats) ipcMain.handle(jobsChannels.startVideoFormat,(_event, ...args) => {
    const [notebookId, rawInput] = args
    if (args.length !== 2 || typeof notebookId !== 'string' || !notebookId.trim()) throw new TypeError('Notebook id must be non-empty')
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) throw new TypeError('Video format input is invalid')
    const input = rawInput as Partial<VideoFormatJobInput>
    if (Object.keys(rawInput).some(key => key !== 'artifactId' && key !== 'format')) throw new TypeError('Video format input contains an unsupported field')
    if (typeof input.artifactId !== 'string' || !input.artifactId.trim()) throw new TypeError('Video id must be a non-empty string')
    if (input.format !== '16:9' && input.format !== '9:16') throw new TypeError('Video format is invalid')
    // The video must be one of this Notebook's, and lack the format asked for.
    const saved = videoFormats(notebookId, input.artifactId)
    if (!saved) throw new TypeError('This video was not found in this Notebook')
    if (saved[input.format === '16:9' ? 'landscape' : 'portrait']) throw new TypeError(`This video already has a ${input.format} version`)
    const artifactId = input.artifactId
    const format = input.format
    const active = ['queued', 'running', 'waiting', 'paused']
    if (jobs.list(notebookId).some(job => job.type === 'video-format' && !job.removed && active.includes(job.state)
      && (job.input as Partial<VideoFormatJobInput>).artifactId === artifactId && (job.input as Partial<VideoFormatJobInput>).format === format)) throw new TypeError('This version is already being made')
    const jobInput: VideoFormatJobInput = { artifactId, format }
    return jobs.enqueue({ notebookId, type: 'video-format', title: 'Video', input: jobInput })
  })
  if (isNotebookSource) ipcMain.handle(jobsChannels.startDeepDive, (_event, ...args) => {
    const [notebookId, rawInput] = args
    if (args.length !== 2 || typeof notebookId !== 'string' || !notebookId.trim()) throw new TypeError('Notebook id must be a non-empty string')
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) throw new TypeError('Deep Dive input is invalid')
    const input = rawInput as Partial<DeepDiveInput>
    if (!DEEP_DIVE_MINUTES.includes(input.minutes as DeepDiveInput['minutes'])) throw new TypeError('Deep Dive duration is invalid')
    if (!Array.isArray(input.sourceIds) || input.sourceIds.length === 0 || input.sourceIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Deep Dive Sources are invalid')
    if (input.focus !== undefined && (typeof input.focus !== 'string' || input.focus.length > 2000)) throw new TypeError('Deep Dive Focus is invalid')
    const focus = typeof input.focus === 'string' ? input.focus.trim() : ''
    if (input.sourceIds.some(id => !isNotebookSource(notebookId, id))) throw new TypeError('Every Source must belong to the Notebook')
    if (!lineUp) throw new TypeError('Deep Dive Line-up validation is unavailable')
    const rawLineUp = input.lineUp
    if (!rawLineUp || typeof rawLineUp !== 'object' || !Array.isArray(rawLineUp.hosts)) throw new TypeError('Deep Dive Line-up is invalid')
    const hosts = rawLineUp.hosts as unknown[]
    const hostCount = hosts.length as HostCount
    if (hosts.length < 2 || hosts.length > 4 || !lineUp.hostCountOptions().some(option => option.hosts === hostCount && option.allowed)) throw new TypeError('Deep Dive Host count is not available on this GPU')
    const voices = lineUp.listVoices()
    const roles = lineUp.listRoles()
    const usedVoiceIds = new Set<string>()
    const storedHosts = Array.from(hosts, (host, index) => {
      if (typeof host !== 'object' || host === null || Array.isArray(host)
        || !('slot' in host) || host.slot !== index + 1 || !('voiceId' in host) || typeof host.voiceId !== 'string' || !host.voiceId.trim()
        || !('roleId' in host) || typeof host.roleId !== 'string' || !host.roleId.trim()) throw new TypeError('Deep Dive Line-up Hosts are invalid')
      if (usedVoiceIds.has(host.voiceId)) throw new TypeError('A Voice can appear only once in a Line-up')
      usedVoiceIds.add(host.voiceId)
      const voice = voices.find(item => item.id === host.voiceId)
      if (!voice) throw new TypeError('Deep Dive Voice was not found')
      const role = roles.find(item => item.id === host.roleId)
      if (!role) throw new TypeError('Deep Dive Role was not found')
      return { slot: host.slot, voiceId: voice.id, voiceName: voice.name, roleId: role.id, roleName: role.name, roleInstructions: role.instructions }
    })
    return jobs.enqueue({ notebookId, type: 'deep-dive', title: `Deep Dive · ${input.minutes} min`, input: {
      minutes: input.minutes, sourceIds: input.sourceIds, ...(focus ? { focus } : {}), lineUp: { hosts: storedHosts },
    } })
  })
}

export interface LibraryFileDialogs {
  showOpenDialog(options: { properties: ('openFile' | 'multiSelections' | 'openDirectory')[]; filters?: { name: string; extensions: string[] }[] }): Promise<{ canceled: boolean; filePaths: string[] }>
  showSaveDialog?(options: { defaultPath: string; filters: { name: string; extensions: string[] }[] }): Promise<{ canceled: boolean; filePath?: string }>
}
export interface DirectoryReader {
  readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean; isFile(): boolean }[]
}

export function registerSetupHandlers(ipcMain: IpcMainLike, setup: SetupService): void {
  ipcMain.handle(setupChannels.paths, (_event, ...args) => {
    if (args.length) throw new TypeError('Setup paths does not accept arguments')
    return setup.paths()
  })
  ipcMain.handle(setupChannels.check, (_event, paths) => {
    validateSetupPaths(paths)
    return setup.check(paths)
  })
  ipcMain.handle(setupChannels.complete, (_event, paths, createStorageRoot) => {
    validateSetupPaths(paths)
    if (typeof createStorageRoot !== 'boolean') throw new TypeError('Storage folder confirmation must be a boolean')
    return setup.complete(paths, createStorageRoot)
  })
  ipcMain.handle(setupChannels.illustrationModelsAvailable, () => setup.illustrationModelsAvailable())
}

export interface IpcMainLike {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void
}

export function registerChatHandlers(ipcMain: IpcMainLike, chat: ChatPipeline): void {
  ipcMain.handle(chatChannels.ask, (_event, chatId, question) => {
    if (typeof chatId !== 'string' || !chatId.trim() || typeof question !== 'string' || !question.trim()) throw new TypeError('Chat id and question must be non-empty strings')
    return chat.ask(chatId, question)
  })
  ipcMain.handle(chatChannels.messages, (_event, chatId) => {
    if (typeof chatId !== 'string' || !chatId.trim()) throw new TypeError('Chat id must be a non-empty string')
    return chat.messages(chatId)
  })
}

export function registerLibraryHandlers(ipcMain: IpcMainLike, library: Library, dialogs: LibraryFileDialogs, directories: DirectoryReader): void {
  for (const method of ['enrichNow', 'figures'] as const) ipcMain.handle(libraryChannels[method], (_event, ...args) => {
    if (args.length !== 1 || typeof args[0] !== 'string' || !args[0].trim()) throw new TypeError('Source id must be a non-empty string')
    return library[method](args[0])
  })
  ipcMain.handle(libraryChannels.importBibtex, async (_event, ...args) => {
    if (args.length) throw new TypeError('BibTeX import does not accept arguments')
    const result = await dialogs.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'BibTeX', extensions: ['bib'] }] })
    if (result.canceled || !result.filePaths[0]) return null
    return library.importBibtex(result.filePaths[0])
  })
  ipcMain.handle(libraryChannels.exportBibtex, async (_event, selection) => {
    if (!selection || typeof selection !== 'object' || Array.isArray(selection)) throw new TypeError('BibTeX export selection is invalid')
    const input = selection as Record<string, unknown>
    const keys = Object.keys(input)
    if (keys.length !== 1) throw new TypeError('Choose Sources, a Notebook, or the Library for BibTeX export')
    let sourceIds: string[]
    if (keys[0] === 'sourceIds' && Array.isArray(input.sourceIds) && input.sourceIds.every(id => typeof id === 'string' && id.trim())) sourceIds = input.sourceIds as string[]
    else if (keys[0] === 'notebookId' && typeof input.notebookId === 'string' && input.notebookId.trim()) sourceIds = library.listNotebookSources(input.notebookId).map(source => source.id)
    else if (keys[0] === 'all' && input.all === true) sourceIds = library.listLibrary({}).map(source => source.id)
    else throw new TypeError('BibTeX export selection is invalid')
    if (!dialogs.showSaveDialog || !library.exportBibtex) throw new Error('BibTeX export is unavailable')
    const result = await dialogs.showSaveDialog({ defaultPath: 'citadex.bib', filters: [{ name: 'BibTeX', extensions: ['bib'] }] })
    if (result.canceled || !result.filePath) return null
    writeFileSync(result.filePath, library.exportBibtex(sourceIds), 'utf8')
    return { path: result.filePath, count: sourceIds.length }
  })
  ipcMain.handle(libraryChannels.import, (_event, notebookId, filePaths, options) => {
    if (typeof notebookId !== 'string' || !Array.isArray(filePaths) || filePaths.some(path => typeof path !== 'string')
      || (options !== undefined && (typeof options !== 'object' || options === null || Array.isArray(options) || ('notebookOnly' in options && typeof options.notebookOnly !== 'boolean')))) throw new TypeError('Notebook id, file paths and import options are invalid')
    return library.intake(notebookId, filePaths, options as { notebookOnly?: boolean } | undefined)
  })
  ipcMain.handle(libraryChannels.listNotebookSources, (_event, notebookId) => {
    if (typeof notebookId !== 'string') throw new TypeError('Notebook id must be a string')
    return library.listNotebookSources(notebookId)
  })
  ipcMain.handle(libraryChannels.listLibrary, (_event, rawOptions) => {
    if (typeof rawOptions !== 'object' || rawOptions === null || Array.isArray(rawOptions)) throw new TypeError('Library listing options must be an object')
    const options = rawOptions as Record<string, unknown>
    if (options.sort !== undefined && options.sort !== 'title' && options.sort !== 'added') throw new TypeError('Library sort must be title or added')
    if (options.query !== undefined && typeof options.query !== 'string') throw new TypeError('Library title query must be a string')
    if (options.inNoNotebook !== undefined && typeof options.inNoNotebook !== 'boolean') throw new TypeError('In-no-Notebook filter must be a boolean')
    if (options.tagId !== undefined && typeof options.tagId !== 'string') throw new TypeError('Source tag id must be a string')
    return library.listLibrary(options as LibraryListOptions)
  })
  ipcMain.handle(libraryChannels.rename, (_event, sourceId, title) => {
    if (typeof sourceId !== 'string' || !sourceId.trim() || typeof title !== 'string') throw new TypeError('Source id and title must be strings')
    return library.rename(sourceId, title)
  })
  ipcMain.handle(libraryChannels.searchLibrary, (_event, notebookId, query) => {
    if (typeof notebookId !== 'string' || !notebookId.trim() || typeof query !== 'string') throw new TypeError('Notebook id and search query must be strings')
    return library.searchLibrary(notebookId, query)
  })
  ipcMain.handle(libraryChannels.recentLibrarySources, (_event, notebookId, limit) => {
    if (typeof notebookId !== 'string' || !notebookId.trim() || typeof limit !== 'number' || !Number.isFinite(limit)) throw new TypeError('Notebook id and limit must be valid')
    return library.recentLibrarySources(notebookId, limit)
  })
  ipcMain.handle(libraryChannels.addToNotebook, (_event, notebookId, sourceId) => {
    if (typeof notebookId !== 'string' || !notebookId.trim() || typeof sourceId !== 'string' || !sourceId.trim()) throw new TypeError('Notebook and Source ids must be strings')
    return library.addToNotebook(notebookId, sourceId)
  })
  ipcMain.handle(libraryChannels.copyToNotebooks, (_event, sourceId, notebookIds) => {
    if (typeof sourceId !== 'string' || !sourceId.trim() || !Array.isArray(notebookIds) || notebookIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Source id and Notebook ids must be valid')
    try {
      return { ok: true as const, ...library.copyToNotebooks(sourceId, notebookIds) }
    } catch (error) {
      if (error instanceof NotebookOnlySourceError) return { ok: false as const, code: 'notebook-only' as const }
      throw error
    }
  })
  ipcMain.handle(libraryChannels.copyManyToNotebooks, (_event, sourceIds, notebookIds) => {
    const validIds = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every(id => typeof id === 'string' && id.trim())
    if (!validIds(sourceIds) || !validIds(notebookIds)) throw new TypeError('Source and Notebook ids must be non-empty arrays of non-empty strings')
    return library.copyManyToNotebooks(sourceIds, notebookIds)
  })
  ipcMain.handle(libraryChannels.moveToNotebook, (_event, sourceId, fromNotebookId, toNotebookId) => {
    if (typeof sourceId !== 'string' || !sourceId.trim() || typeof fromNotebookId !== 'string' || !fromNotebookId.trim() || typeof toNotebookId !== 'string' || !toNotebookId.trim()) throw new TypeError('Source and Notebook ids must be valid')
    try {
      return { ok: true as const, ...library.moveToNotebook(sourceId, fromNotebookId, toNotebookId) }
    } catch (error) {
      if (error instanceof NotebookOnlySourceError) return { ok: false as const, code: 'notebook-only' as const }
      throw error
    }
  })
  ipcMain.handle(libraryChannels.addToLibraryAndCopy, (_event, sourceId, notebookIds) => {
    if (typeof sourceId !== 'string' || !sourceId.trim() || !Array.isArray(notebookIds) || notebookIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Source id and Notebook ids must be valid')
    return library.addToLibraryAndCopy(sourceId, notebookIds)
  })
  ipcMain.handle(libraryChannels.addToLibraryAndMove, (_event, sourceId, fromNotebookId, toNotebookId) => {
    if (typeof sourceId !== 'string' || !sourceId.trim() || typeof fromNotebookId !== 'string' || !fromNotebookId.trim() || typeof toNotebookId !== 'string' || !toNotebookId.trim()) throw new TypeError('Source and Notebook ids must be valid')
    return library.addToLibraryAndMove(sourceId, fromNotebookId, toNotebookId)
  })
  ipcMain.handle(libraryChannels.removeFromNotebook, (_event, notebookId, sourceId) => {
    if (typeof notebookId !== 'string' || !notebookId.trim() || typeof sourceId !== 'string' || !sourceId.trim()) throw new TypeError('Notebook and Source ids must be strings')
    return library.removeFromNotebook(notebookId, sourceId)
  })
  ipcMain.handle(libraryChannels.sourceUsage, (_event, sourceId) => {
    if (typeof sourceId !== 'string' || !sourceId.trim()) throw new TypeError('Source id must be a non-empty string')
    return library.sourceUsage(sourceId)
  })
  ipcMain.handle(libraryChannels.usageOfMany, (_event, sourceIds) => {
    if (!Array.isArray(sourceIds) || sourceIds.length === 0 || sourceIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Source ids must be a non-empty array of non-empty strings')
    return library.usageOfMany(sourceIds)
  })
  ipcMain.handle(libraryChannels.deleteFromLibrary, (_event, sourceId) => {
    if (typeof sourceId !== 'string' || !sourceId.trim()) throw new TypeError('Source id must be a non-empty string')
    return library.deleteFromLibrary(sourceId)
  })
  ipcMain.handle(libraryChannels.deleteManyFromLibrary, (_event, sourceIds) => {
    if (!Array.isArray(sourceIds) || sourceIds.length === 0 || sourceIds.some(id => typeof id !== 'string' || !id.trim())) throw new TypeError('Source ids must be a non-empty array of non-empty strings')
    return library.deleteManyFromLibrary(sourceIds)
  })
  ipcMain.handle(libraryChannels.retry, (_event, sourceId) => {
    if (typeof sourceId !== 'string') throw new TypeError('Source id must be a string')
    return library.retry(sourceId)
  })
  ipcMain.handle(libraryChannels.reread, (_event, sourceId) => {
    if (typeof sourceId !== 'string') throw new TypeError('Source id must be a string')
    return library.reread(sourceId)
  })
  ipcMain.handle(libraryChannels.locate, (_event, sourceId, filePath, allowChanged) => {
    if (typeof sourceId !== 'string' || typeof filePath !== 'string' || (allowChanged !== undefined && typeof allowChanged !== 'boolean')) throw new TypeError('Source id, file path and change choice are invalid')
    return library.locate(sourceId, filePath, allowChanged as boolean | undefined)
  })
  ipcMain.handle(libraryChannels.addToLibrary, (_event, sourceId) => {
    if (typeof sourceId !== 'string') throw new TypeError('Source id must be a string')
    return library.addToLibrary(sourceId)
  })
  ipcMain.handle(libraryChannels.viewerSource, (_event, sourceId) => {
    if (typeof sourceId !== 'string') throw new TypeError('Source id must be a string')
    return library.viewerSource(sourceId)
  })
  ipcMain.handle(libraryChannels.details, (_event, sourceId) => {
    if (typeof sourceId !== 'string' || !sourceId.trim()) throw new TypeError('Source id must be a non-empty string')
    return library.details(sourceId)
  })
  ipcMain.handle(libraryChannels.setDetails, (_event, sourceId, partial) => {
    if (typeof sourceId !== 'string' || !sourceId.trim() || !partial || typeof partial !== 'object' || Array.isArray(partial)) throw new TypeError('Source id and Bibliographic details must be valid')
    const fields = partial as Record<string, unknown>
    if (Object.keys(fields).some(field => !bibliographicFields.includes(field as typeof bibliographicFields[number]))) throw new TypeError('Bibliographic detail field is invalid')
    for (const [field, value] of Object.entries(fields)) {
      if (field === 'authors') {
        if (!Array.isArray(value) || value.some(author => !author || typeof author !== 'object' || Array.isArray(author)
          || typeof author.given !== 'string' || typeof author.family !== 'string')) throw new TypeError('Bibliographic authors are invalid')
      } else if (field === 'type') {
        if (typeof value !== 'string' || !['article', 'conference paper', 'book', 'chapter', 'thesis', 'report', 'preprint', 'other', ''].includes(value)) throw new TypeError('Bibliographic type is invalid')
      } else if (typeof value !== 'string') throw new TypeError('Bibliographic detail must be a string')
    }
    return library.setDetails(sourceId, partial as BibliographicFieldsPartial)
  })
  ipcMain.handle(libraryChannels.browseFiles, (_event, ...args) => {
    if (args.length) throw new TypeError('File dialog does not accept arguments')
    return dialogs.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Supported files', extensions: ['pdf', 'docx', 'pptx', 'xlsx'] }] })
      .then(result => result.canceled ? [] : result.filePaths)
  })
  ipcMain.handle(libraryChannels.browseFolder, (_event, ...args) => {
    if (args.length) throw new TypeError('Folder dialog does not accept arguments')
    return dialogs.showOpenDialog({ properties: ['openDirectory'] }).then(result => {
      if (result.canceled) return []
      const files: string[] = []
      const visit = (directory: string) => {
        for (const entry of directories.readdirSync(directory, { withFileTypes: true })) {
          const path = join(directory, entry.name)
          if (entry.isDirectory()) visit(path)
          else if (entry.isFile()) files.push(path)
        }
      }
      for (const directory of result.filePaths) visit(directory)
      return files.sort((a, b) => a.localeCompare(b))
    })
  })
}

export function registerSettingsHandlers(ipcMain: IpcMainLike, settings: Settings): void {
  ipcMain.handle(settingsChannels.get, (_event, key) => {
    if (typeof key !== 'string') throw new TypeError('Setting key must be a string')
    return settings.get(key)
  })
  ipcMain.handle(settingsChannels.set, (_event, key, value) => {
    if (typeof key !== 'string' || typeof value !== 'string') {
      throw new TypeError('Setting key and value must be strings')
    }
    settings.set(key, value)
  })
  ipcMain.handle(settingsChannels.videoDefaults, () => settings.videoDefaults())
  ipcMain.handle(settingsChannels.slidesDefaults, () => settings.slidesDefaults())
}

export function registerWorkspaceHandlers(ipcMain: IpcMainLike, workspace: Workspace): void {
  ipcMain.handle(workspaceChannels.list, () => workspace.list())
  ipcMain.handle(workspaceChannels.recentNotebooks, () => workspace.recentNotebooks())
  ipcMain.handle(workspaceChannels.create, (_event, input) => workspace.create(validateNotebookInput(input).title))
  ipcMain.handle(workspaceChannels.rename, (_event, id, input) => {
    if (typeof id !== 'string') throw new TypeError('Notebook id must be a string')
    return workspace.rename(id, validateNotebookInput(input).title)
  })
  ipcMain.handle(workspaceChannels.open, (_event, id) => {
    if (typeof id !== 'string') throw new TypeError('Notebook id must be a string')
    return workspace.open(id)
  })
  ipcMain.handle(workspaceChannels.listProjects, () => workspace.listProjects())
  ipcMain.handle(workspaceChannels.createProject, (_event, input) => { const value = projectInput(input); return workspace.createProject(value.name, value.color) })
  ipcMain.handle(workspaceChannels.renameProject, (_event, id, input) => { if (typeof id !== 'string') throw new TypeError('Project id must be a string'); return workspace.renameProject(id, projectName(input)) })
  ipcMain.handle(workspaceChannels.changeProjectColor, (_event, id, color) => { if (typeof id !== 'string') throw new TypeError('Project id must be a string'); return workspace.changeProjectColor(id, validateProjectColor(color)) })
  ipcMain.handle(workspaceChannels.moveToProject, (_event, notebookId, projectId) => { if (typeof notebookId !== 'string' || (projectId !== null && typeof projectId !== 'string')) throw new TypeError('Notebook and Project ids must be strings'); return workspace.moveToProject(notebookId, projectId) })
  ipcMain.handle(workspaceChannels.deleteProject, (_event, id, choice) => { if (typeof id !== 'string') throw new TypeError('Project id must be a string'); if (choice !== 'delete-notebooks' && choice !== 'ungroup') throw new TypeError('Invalid Project deletion choice'); return workspace.deleteProject(id, choice as ProjectDeleteChoice) })
  ipcMain.handle(workspaceChannels.deleteNotebook, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Notebook id must be a string'); return workspace.deleteNotebook(id) })
  ipcMain.handle(workspaceChannels.trash, () => workspace.trash())
  ipcMain.handle(workspaceChannels.restoreTrashItem, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Trash item id must be a string'); return workspace.restoreTrashItem(id) })
  ipcMain.handle(workspaceChannels.deleteForever, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Trash item id must be a string'); return workspace.deleteForever(id) })
  ipcMain.handle(workspaceChannels.emptyTrash, () => workspace.emptyTrash())
  ipcMain.handle(workspaceChannels.listChats, (_event, notebookId) => { if (typeof notebookId !== 'string') throw new TypeError('Notebook id must be a string'); return workspace.listChats(notebookId) })
  ipcMain.handle(workspaceChannels.createChat, (_event, notebookId) => { if (typeof notebookId !== 'string') throw new TypeError('Notebook id must be a string'); return workspace.createChat(notebookId) })
  ipcMain.handle(workspaceChannels.renameChat, (_event, id, input) => { if (typeof id !== 'string') throw new TypeError('Chat id must be a string'); return workspace.renameChat(id, chatTitle(input)) })
  ipcMain.handle(workspaceChannels.setFirstQuestion, (_event, id, question) => { if (typeof id !== 'string' || typeof question !== 'string') throw new TypeError('Chat id and question must be strings'); return workspace.setFirstQuestion(id, question) })
  ipcMain.handle(workspaceChannels.deleteChat, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Chat id must be a string'); return workspace.deleteChat(id) })
  ipcMain.handle(workspaceChannels.listNotes, (_event, notebookId) => { if (typeof notebookId !== 'string') throw new TypeError('Notebook id must be a string'); return workspace.listNotes(notebookId) })
  ipcMain.handle(workspaceChannels.createNote, (_event, notebookId) => { if (typeof notebookId !== 'string') throw new TypeError('Notebook id must be a string'); return workspace.createNote(notebookId) })
  ipcMain.handle(workspaceChannels.getNote, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Note id must be a string'); return workspace.getNote(id) })
  ipcMain.handle(workspaceChannels.saveNote, (_event, id, markdown) => { if (typeof id !== 'string' || typeof markdown !== 'string') throw new TypeError('Note id and Markdown must be strings'); return workspace.saveNote(id, markdown) })
  ipcMain.handle(workspaceChannels.renameNote, (_event, id, title) => { if (typeof id !== 'string' || typeof title !== 'string') throw new TypeError('Note id and title must be strings'); return workspace.renameNote(id, title) })
  ipcMain.handle(workspaceChannels.saveAnswerToNewNote, (_event, messageId) => { if (typeof messageId !== 'string') throw new TypeError('Answer id must be a string'); return workspace.saveAnswerToNewNote(messageId) })
  ipcMain.handle(workspaceChannels.appendAnswerToNote, (_event, messageId, noteId) => { if (typeof messageId !== 'string' || typeof noteId !== 'string') throw new TypeError('Answer and Note ids must be strings'); return workspace.appendAnswerToNote(messageId, noteId) })
  ipcMain.handle(workspaceChannels.noteCitation, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Note citation id must be a string'); return workspace.noteCitation(id) })
  for (const method of ['turnNoteIntoSource', 'updateNoteSource', 'noteSource'] as const) {
    ipcMain.handle(workspaceChannels[method], (_event, noteId) => {
      if (typeof noteId !== 'string' || !noteId.trim()) throw new TypeError('Note id must be a non-empty string')
      return workspace[method](noteId)
    })
  }
  ipcMain.handle(workspaceChannels.deleteNote, (_event, id) => { if (typeof id !== 'string') throw new TypeError('Note id must be a string'); return workspace.deleteNote(id) })
  ipcMain.handle(workspaceChannels.chatSourceSelection, (_event, chatId) => { if (typeof chatId !== 'string') throw new TypeError('Chat id must be a string'); return workspace.chatSourceSelection(chatId) })
  ipcMain.handle(workspaceChannels.setChatSourceSelection, (_event, chatId, sourceIds) => { if (typeof chatId !== 'string' || !Array.isArray(sourceIds) || sourceIds.some(id => typeof id !== 'string')) throw new TypeError('Chat and Source ids must be strings'); return workspace.setChatSourceSelection(chatId, sourceIds) })
  ipcMain.handle(workspaceChannels.studioSourceSelection, (_event, notebookId) => { if (typeof notebookId !== 'string') throw new TypeError('Notebook id must be a string'); return workspace.studioSourceSelection(notebookId) })
  ipcMain.handle(workspaceChannels.setStudioSourceSelection, (_event, notebookId, sourceIds) => { if (typeof notebookId !== 'string' || !Array.isArray(sourceIds) || sourceIds.some(id => typeof id !== 'string')) throw new TypeError('Notebook and Source ids must be strings'); return workspace.setStudioSourceSelection(notebookId, sourceIds) })
  ipcMain.handle(workspaceChannels.selectNewSourceInAllChats, (_event, notebookId, sourceId) => { if (typeof notebookId !== 'string' || typeof sourceId !== 'string') throw new TypeError('Notebook and Source ids must be strings'); return workspace.selectNewSourceInAllChats(notebookId, sourceId) })
}

function chatTitle(input: unknown): string { if (typeof input !== 'object' || input === null || Array.isArray(input) || !('title' in input) || typeof input.title !== 'string') throw new TypeError('Chat title must be a string'); return input.title }

const validProjectColors: ProjectColor[] = ['project-ruby', 'project-copper', 'project-bronze', 'project-moss', 'project-pine', 'project-ocean', 'project-violet', 'project-plum', 'project-wine', 'project-cocoa']
function validateProjectColor(value: unknown): ProjectColor { if (typeof value !== 'string' || !validProjectColors.includes(value as ProjectColor)) throw new TypeError('Invalid Project colour'); return value as ProjectColor }
function projectName(input: unknown): string { if (typeof input !== 'object' || input === null || Array.isArray(input) || !('name' in input) || typeof input.name !== 'string') throw new TypeError('Project name must be a string'); return input.name }
function projectInput(input: unknown): { name: string; color?: ProjectColor } { const name = projectName(input); if (typeof input !== 'object' || input === null || !('color' in input)) return { name }; return { name, color: validateProjectColor(input.color) } }

function validateNotebookInput(input: unknown): { title: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)
    || !('title' in input) || typeof input.title !== 'string') {
    throw new TypeError('Notebook title must be a string')
  }
  return { title: input.title }
}

export function registerRolesHandlers(ipcMain: IpcMainLike, lineUp: Pick<LineUp, 'listRoles' | 'rolesUsage' | 'addRole' | 'updateRole' | 'deleteRole' | 'restoreRoleDefault' | 'restoreAllDefaults'>): void {
  ipcMain.handle(rolesChannels.list, () => lineUp.listRoles())
  ipcMain.handle(rolesChannels.usage, (_event, id) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.rolesUsage(id)
  })
  ipcMain.handle(rolesChannels.add, (_event, input) => lineUp.addRole(validateRoleInput(input)))
  ipcMain.handle(rolesChannels.update, (_event, id, input) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.updateRole(id, validateRoleInput(input))
  })
  ipcMain.handle(rolesChannels.delete, (_event, id) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.deleteRole(id)
  })
  ipcMain.handle(rolesChannels.restoreDefault, (_event, id) => {
    if (typeof id !== 'string') throw new TypeError('Role id must be a string')
    return lineUp.restoreRoleDefault(id)
  })
  ipcMain.handle(rolesChannels.restoreAll, () => lineUp.restoreAllDefaults())
}

export function registerArtifactThemeHandlers(ipcMain: IpcMainLike, store: ArtifactThemes): void {
  const id = (value: unknown): string => { if (typeof value !== 'string' || !value.trim()) throw new TypeError('Id must be a non-empty string'); return value }
  const name = (value: unknown): string => { if (typeof value !== 'string' || !value.trim()) throw new TypeError('Name must be a non-empty string'); return value }
  const object = (value: unknown): Record<string, unknown> => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Changes must be an object'); return value as Record<string, unknown> }
  ipcMain.handle(artifactThemeChannels.listThemes, () => store.listThemes())
  ipcMain.handle(artifactThemeChannels.getTheme, (_event, themeId) => store.getTheme(id(themeId)))
  ipcMain.handle(artifactThemeChannels.updateTheme, (_event, themeId, changes) => store.updateTheme(id(themeId), object(changes)))
  ipcMain.handle(artifactThemeChannels.restoreTheme, (_event, themeId) => store.restoreTheme(id(themeId)))
  ipcMain.handle(artifactThemeChannels.restoreIllustrationPalette, (_event, themeId) => store.restoreIllustrationPalette(id(themeId)))
  ipcMain.handle(artifactThemeChannels.createTheme, (_event, sourceId, themeName) => store.createTheme(id(sourceId), name(themeName)))
  ipcMain.handle(artifactThemeChannels.renameTheme, (_event, themeId, themeName) => store.renameTheme(id(themeId), name(themeName)))
  ipcMain.handle(artifactThemeChannels.deleteTheme, (_event, themeId) => store.deleteTheme(id(themeId)))
  ipcMain.handle(artifactThemeChannels.getDefaultTheme, () => store.getDefaultTheme())
  ipcMain.handle(artifactThemeChannels.setDefaultTheme, (_event, themeId) => store.setDefaultTheme(id(themeId)))
  ipcMain.handle(artifactThemeChannels.listStyles, () => store.listStyles())
  ipcMain.handle(artifactThemeChannels.getStyle, (_event, styleId) => store.getStyle(id(styleId)))
  ipcMain.handle(artifactThemeChannels.updateStyle, (_event, styleId, changes) => store.updateStyle(id(styleId), object(changes)))
  ipcMain.handle(artifactThemeChannels.restoreStyle, (_event, styleId) => store.restoreStyle(id(styleId)))
  ipcMain.handle(artifactThemeChannels.createStyle, (_event, sourceId, styleName) => store.createStyle(id(sourceId), name(styleName)))
  ipcMain.handle(artifactThemeChannels.renameStyle, (_event, styleId, styleName) => store.renameStyle(id(styleId), name(styleName)))
  ipcMain.handle(artifactThemeChannels.deleteStyle, (_event, styleId) => store.deleteStyle(id(styleId)))
  ipcMain.handle(artifactThemeChannels.snapshot, (_event, themeId, styleId) => store.snapshot(id(themeId), styleId === undefined ? undefined : id(styleId)))
}

export function registerTagsHandlers(ipcMain: IpcMainLike, tags: Tags): void {
  const kind = (value: unknown): TagKind => {
    if (value !== 'source' && value !== 'notebook') throw new TypeError('Tag kind must be source or notebook')
    return value
  }
  const id = (value: unknown): string => {
    if (typeof value !== 'string') throw new TypeError('Tag or item id must be a string')
    return value
  }
  const ids = (value: unknown): string[] => {
    if (!Array.isArray(value) || value.some(entry => typeof entry !== 'string')) throw new TypeError('Tag ids must be an array of strings')
    return value
  }
  ipcMain.handle(tagsChannels.list, (_event, value) => tags.list(kind(value)))
  ipcMain.handle(tagsChannels.create, (_event, value, name) => {
    if (typeof name !== 'string') throw new TypeError('Tag name must be a string')
    return tags.create(kind(value), name)
  })
  ipcMain.handle(tagsChannels.rename, (_event, tagId, name) => {
    if (typeof name !== 'string') throw new TypeError('Tag name must be a string')
    return tags.rename(id(tagId), name)
  })
  ipcMain.handle(tagsChannels.delete, (_event, tagId) => tags.delete(id(tagId)))
  ipcMain.handle(tagsChannels.usage, (_event, tagId) => tags.usage(id(tagId)))
  ipcMain.handle(tagsChannels.sourceTags, (_event, sourceId) => tags.sourceTags(id(sourceId)))
  ipcMain.handle(tagsChannels.setSourceTags, (_event, sourceId, tagIds) => tags.setSourceTags(id(sourceId), ids(tagIds)))
  const sourceIds = (value: unknown): string[] => {
    if (!Array.isArray(value) || value.length === 0 || value.some(entry => typeof entry !== 'string' || !entry.trim())) throw new TypeError('Source ids must be a non-empty array of non-empty strings')
    return value
  }
  ipcMain.handle(tagsChannels.addTagToSources, (_event, tagId, values) => tags.addTagToSources(id(tagId), sourceIds(values)))
  ipcMain.handle(tagsChannels.removeTagFromSources, (_event, tagId, values) => tags.removeTagFromSources(id(tagId), sourceIds(values)))
  ipcMain.handle(tagsChannels.notebookTags, (_event, notebookId) => tags.notebookTags(id(notebookId)))
  ipcMain.handle(tagsChannels.setNotebookTags, (_event, notebookId, tagIds) => tags.setNotebookTags(id(notebookId), ids(tagIds)))
}

export function registerLineUpHandlers(ipcMain: IpcMainLike, lineUp: LineUp): void {
  ipcMain.handle(voicesChannels.list, () => lineUp.listVoices())
  ipcMain.handle(lineUpChannels.getDefault, () => lineUp.getDefaultLineUp())
  ipcMain.handle(lineUpChannels.hostCountOptions, () => lineUp.hostCountOptions())
  ipcMain.handle(lineUpChannels.setHostCount, (_event, hostCount) => {
    if (hostCount !== 2 && hostCount !== 3 && hostCount !== 4) throw new TypeError('Host count must be 2, 3 or 4')
    return lineUp.setDefaultHostCount(hostCount)
  })
  ipcMain.handle(lineUpChannels.setHost, (_event, slot, input) => {
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 1 || slot > 4) throw new TypeError('Host slot must be 1, 2, 3 or 4')
    if (typeof input !== 'object' || input === null || Array.isArray(input)
      || ('voiceId' in input && typeof input.voiceId !== 'string')
      || ('roleId' in input && typeof input.roleId !== 'string')) throw new TypeError('Voice and Role ids must be strings')
    return lineUp.setDefaultHost(slot as HostSlot, {
      ...('voiceId' in input ? { voiceId: input.voiceId as string } : {}),
      ...('roleId' in input ? { roleId: input.roleId as string } : {}),
    })
  })
}

function validateRoleInput(input: unknown): RoleInput {
  if (typeof input !== 'object' || input === null || Array.isArray(input)
    || !('name' in input) || typeof input.name !== 'string'
    || !('instructions' in input) || typeof input.instructions !== 'string') {
    throw new TypeError('Role name and instructions must be strings')
  }
  return { name: input.name, instructions: input.instructions }
}
