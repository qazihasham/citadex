// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Citadex, DefaultLineUp, Notebook } from '../../shared/citadex'
import type { Job } from '../../shared/jobs'
import { App } from './App'

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const notebooks: Notebook[] = []
  const projects: import('../../shared/citadex').Project[] = []
  vi.stubGlobal('citadex', {
    artifactThemes: { list: vi.fn(async () => []), get: vi.fn(async () => null), update: vi.fn(), restore: vi.fn(), restoreIllustrationPalette: vi.fn(), create: vi.fn(), rename: vi.fn(), delete: vi.fn(), getDefault: vi.fn(), setDefault: vi.fn(), listStyles: vi.fn(async () => []), getStyle: vi.fn(async () => null), updateStyle: vi.fn(), restoreStyle: vi.fn(), createStyle: vi.fn(), renameStyle: vi.fn(), deleteStyle: vi.fn(), snapshot: vi.fn(), canDrawSample: vi.fn(async () => ({ available: false, reason: "No Illustration model" })), drawSample: vi.fn(async () => "") },
    artifacts: {
      list: vi.fn(async () => []), getPodcast: vi.fn(), getSlides: vi.fn(), exportSlides: vi.fn(), getVideo: vi.fn(), exportVideo: vi.fn(), rename: vi.fn(), trash: vi.fn(), onChanged: vi.fn(() => () => {}),
    },
    duplicates: { forSource: vi.fn(async () => null), keepBoth: vi.fn(async () => {}), replace: vi.fn(async () => {}) },
    setup: {
      paths: vi.fn(async () => ({ storageRoot: 'D:/Citadex', appDataRoot: 'C:/Citadex', modelsRoot: 'C:/Citadex/models', doclingProject: 'D:/Desktop/Local NotebookLM/spikes/parse' })),
      check: vi.fn(async () => [
        { title: 'Graphics card', status: 'passed' as const, detail: '12,282 MiB VRAM' },
        { title: 'Disk space', status: 'passed' as const, detail: 'Enough free space' },
        { title: 'Model files', status: 'passed' as const, detail: '5 of 5 files checked' },
        { title: 'llama-server', status: 'passed' as const, detail: 'Ready' },
        { title: 'audio.cpp', status: 'passed' as const, detail: 'Ready' },
        { title: 'Docling', status: 'passed' as const, detail: 'Ready' },
      ]),
      complete: vi.fn(async () => {}), illustrationModelsAvailable: vi.fn(async () => false),
    },
    illustrationModels: { zImageAvailable: vi.fn(async () => false), select: vi.fn(async () => {}), downloadZImage: vi.fn(async () => {}), cancelDownload: vi.fn(async () => {}), deleteZImage: vi.fn(async () => {}), onProgress: vi.fn(() => () => {}) },
    chat: { ask: vi.fn(), messages: vi.fn(async () => []), onProgress: vi.fn(() => () => {}) },
    library: { enrichNow: vi.fn(async () => {}), figures: vi.fn(async () => []), import: vi.fn(async () => []), importBibtex: vi.fn(async () => null), browseFiles: vi.fn(async () => []), browseFolder: vi.fn(async () => []), getPathForFile: vi.fn(() => ''), listNotebookSources: vi.fn(async () => []), listLibrary: vi.fn(async () => []), rename: vi.fn(), searchLibrary: vi.fn(async () => []), recentLibrarySources: vi.fn(async () => []), addToNotebook: vi.fn(), copyToNotebooks: vi.fn(), copyManyToNotebooks: vi.fn(), moveToNotebook: vi.fn(), addToLibraryAndCopy: vi.fn(), addToLibraryAndMove: vi.fn(), sourceUsage: vi.fn(async () => ({ notebooks: [] })), usageOfMany: vi.fn(async () => ({ sourceCount: 0, notebooks: [] })), deleteFromLibrary: vi.fn(), deleteManyFromLibrary: vi.fn(), removeFromNotebook: vi.fn(), retry: vi.fn(), reread: vi.fn(), locate: vi.fn(), addToLibrary: vi.fn(), details: vi.fn(), setDetails: vi.fn(), exportBibtex: vi.fn(async () => null), viewerSource: vi.fn(async () => ({ kind: 'missing' as const, title: 'Source', fileName: 'source.pdf', message: "Can't find source.pdf" })), onStateChange: vi.fn(() => () => {}) },
    workspace: { turnNoteIntoSource: vi.fn(), updateNoteSource: vi.fn(), noteSource: vi.fn(async () => null),
      create: vi.fn(async (input: { title: string }) => {
        const notebook = { id: 'notebook-1', title: input.title, projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] }
        notebooks.unshift(notebook)
        return notebook
      }),
      list: vi.fn(async () => [...notebooks]),
      recentNotebooks: vi.fn(async () => [...notebooks]),
      rename: vi.fn(async (id: string, input: { title: string }) => {
        const current = notebooks.find((item) => item.id === id) ?? { id, title: 'Draft', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] }
        const notebook = { ...current, title: input.title, lastActivity: '2026-03-18T12:00:00.000Z' }
        const index = notebooks.findIndex((item) => item.id === id)
        if (index < 0) notebooks.push(notebook)
        else notebooks.splice(index, 1, notebook)
        return notebook
      }),
      open: vi.fn(async (id: string) => {
        const current = notebooks.find((item) => item.id === id) ?? { id, title: 'Cognitive science', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] }
        const notebook = { ...current, lastOpened: '2026-03-18T12:00:00.000Z' }
        const index = notebooks.findIndex((item) => item.id === id)
        if (index < 0) notebooks.push(notebook)
        else notebooks.splice(index, 1, notebook)
        return notebook
      }),
      listProjects: vi.fn(async () => [...projects]),
      createProject: vi.fn(async (input: { name: string; color: import('../../shared/citadex').ProjectColor }) => { const item = { id: 'project-1', ...input, created: '2026-03-18T12:00:00.000Z' }; projects.push(item); return item }),
      renameProject: vi.fn(async (id: string, input: { name: string }) => { const item = projects.find(project => project.id === id)!; item.name = input.name; return item }),
      changeProjectColor: vi.fn(async (id: string, color: import('../../shared/citadex').ProjectColor) => { const item = projects.find(project => project.id === id)!; item.color = color; return item }),
      moveToProject: vi.fn(async (id: string, projectId: string | null) => { const item = notebooks.find(notebook => notebook.id === id)!; item.projectId = projectId; return item }),
      deleteProject: vi.fn(async (id: string, choice: import('../../shared/citadex').ProjectDeleteChoice) => { const index = projects.findIndex(project => project.id === id); projects.splice(index, 1); if (choice === 'delete-notebooks') for (let i = notebooks.length - 1; i >= 0; i--) if (notebooks[i].projectId === id) notebooks.splice(i, 1) }),
      deleteNotebook: vi.fn(async (id: string) => { const index = notebooks.findIndex(item => item.id === id); if (index >= 0) notebooks.splice(index, 1) }),
      trash: vi.fn(async () => []), restoreTrashItem: vi.fn(async () => { throw new Error('No trashed Notebook') }),
      deleteForever: vi.fn(async () => {}), emptyTrash: vi.fn(async () => {}),
      listChats: vi.fn(async () => []), createChat: vi.fn(async (notebookId: string) => ({ id: 'chat-1', notebookId, title: 'New chat', created: '2026-03-18T12:00:00.000Z', lastActivity: '2026-03-18T12:00:00.000Z' })),
      renameChat: vi.fn(async (id: string, input: { title: string }) => ({ id, notebookId: 'notebook-1', title: input.title, created: '2026-03-18T12:00:00.000Z', lastActivity: '2026-03-18T12:00:00.000Z' })),
      setFirstQuestion: vi.fn(async (id: string, question: string) => ({ id, notebookId: 'notebook-1', title: question, created: '2026-03-18T12:00:00.000Z', lastActivity: '2026-03-18T12:00:00.000Z' })),
      deleteChat: vi.fn(async () => {}), listNotes: vi.fn(async () => []), createNote: vi.fn(), getNote: vi.fn(), saveNote: vi.fn(), renameNote: vi.fn(), saveAnswerToNewNote: vi.fn(), appendAnswerToNote: vi.fn(), noteCitation: vi.fn(), deleteNote: vi.fn(async () => {}), chatSourceSelection: vi.fn(async () => []), setChatSourceSelection: vi.fn(async () => {}), studioSourceSelection: vi.fn(async () => []), setStudioSourceSelection: vi.fn(async () => {}), selectNewSourceInAllChats: vi.fn(async () => {}),
    },
    voices: { list: vi.fn(async () => [
      { id: 'david', name: 'David', description: 'Friendly', previewUrl: 'citadex-media://voices/david/preview.wav' },
      { id: 'siren', name: 'Siren', description: 'Warm', previewUrl: 'citadex-media://voices/siren/preview.wav' },
      { id: 'ryan', name: 'Ryan', description: 'Steady', previewUrl: 'citadex-media://voices/ryan/preview.wav' },
      { id: 'lauren', name: 'Lauren', description: 'Articulate', previewUrl: 'citadex-media://voices/lauren/preview.wav' },
    ]) },
    lineUp: {
      getDefault: vi.fn(async (): Promise<DefaultLineUp> => ({ hostCount: 2, effectiveHostCount: 2, hosts: [
        { slot: 1, voiceId: 'david', roleId: 'lead' },
        { slot: 2, voiceId: 'siren', roleId: 'curious-co-host' },
        { slot: 3, voiceId: 'ryan', roleId: 'skeptic' },
        { slot: 4, voiceId: 'lauren', roleId: 'practitioner' },
      ] })),
      hostCountOptions: vi.fn(async () => [{ hosts: 2 as const, allowed: true }, { hosts: 3 as const, allowed: true }, { hosts: 4 as const, allowed: true }]),
      setHostCount: vi.fn(), setHost: vi.fn(),
    },
    settings: {
      get: vi.fn(async () => 'From the bridge'),
      set: vi.fn(async () => {}),
      videoDefaults: vi.fn(async () => ({ presenterVoiceId: 'ryan', lengthMinutes: 10, format: '16:9' as const, teachingStyle: 'Standard' as const })),
      slidesDefaults: vi.fn(async () => ({ instructions: '', slideCount: 12 as const })),
    },
    roles: {
      list: vi.fn(async () => [
        { id: 'lead', name: 'Lead', instructions: 'Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts.', predefined: true, matchesDefaults: true },
        { id: 'curious-co-host', name: 'Curious co-host', instructions: 'Ask questions.', predefined: true },
        { id: 'skeptic', name: 'Skeptic', instructions: 'Question evidence.', predefined: true },
        { id: 'practitioner', name: 'Practitioner', instructions: 'Connect to practice.', predefined: true },
        { id: 'connector', name: 'Connector', instructions: 'Connect Sources.', predefined: true },
        { id: 'summariser', name: 'Summariser', instructions: 'Recap key points.', predefined: true },
      ]),
      add: vi.fn(async (input) => ({ id: 'user-role', ...input, name: input.name.trim(), predefined: false, matchesDefaults: false })),
      update: vi.fn(async (id, input) => ({ id, ...input, name: input.name.trim(), predefined: true, matchesDefaults: false })),
      delete: vi.fn(async () => {}),
      usage: vi.fn(async () => []),
      restoreDefault: vi.fn(async (id) => ({ id, name: 'Lead', instructions: 'Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts.', predefined: true, matchesDefaults: true })),
      restoreAll: vi.fn(async () => {}),
    },
    tags: { list: vi.fn(async () => []), create: vi.fn(), rename: vi.fn(), delete: vi.fn(async () => {}), usage: vi.fn(async () => 0), sourceTags: vi.fn(async () => []), setSourceTags: vi.fn(async () => {}), addTagToSources: vi.fn(async () => {}), removeTagFromSources: vi.fn(async () => {}), notebookTags: vi.fn(async () => []), setNotebookTags: vi.fn(async () => {}) },
    jobs: { list: vi.fn(async () => []), cancel: vi.fn(async () => {}), retry: vi.fn(), onStateChange: vi.fn(() => () => {}), startDeepDive: vi.fn(), startSlides: vi.fn(), startVideo: vi.fn(), startSlidesVideo: vi.fn(), startDeckVideo: vi.fn(), startVideoFormat: vi.fn(),
      listAll: vi.fn(async () => []), queueState: vi.fn(async () => ({ paused: false })), move: vi.fn(), runNext: vi.fn(), pause: vi.fn(), resume: vi.fn(),
      pauseQueue: vi.fn(async () => {}), resumeQueue: vi.fn(async () => {}), remove: vi.fn(async () => {}), undoRemove: vi.fn(), onQueueChange: vi.fn(() => () => {}) },
    closeWarning: { onRequest: vi.fn(() => () => {}), resolve: vi.fn() },
  } satisfies Citadex)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.history.replaceState({}, '', '/')
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function rolesSection() {
  return within(screen.getByRole('region', { name: 'Roles' }))
}

async function openSettingsVoices(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.click(screen.getByRole('button', { name: 'Voices' }))
}

test('shows Citadex Notebook as the page title', () => {
  render(<App />)

  const title = screen.getByRole('link', { name: 'Citadex Notebook home' })
  expect(title).toBeDefined()
  expect(screen.getByRole('heading', { name: 'Projects' }).classList.contains('cx-text-page-title')).toBe(true)
  expect(screen.getByRole('heading', { name: 'Notebooks' }).classList.contains('cx-text-page-title')).toBe(true)
})

test('opens the live Queue Sheet with Running, Queued and Finished Jobs', async () => {
  const user = userEvent.setup()
  const job = (id: string, title: string, state: 'running' | 'queued' | 'failed') => ({
    id, title, state, type: 'deep-dive', notebookId: 'notebook-1', notebookName: 'Research', queueOrder: 0,
    removed: false, input: {}, error: state === 'failed' ? 'Engine stopped' : null, stages: [], currentStage: '',
    step: 'Writing script', stageIndex: 0, stageCount: 1, progress: null,
  })
  vi.mocked(window.citadex.jobs.listAll).mockResolvedValue([
    job('running-job', 'Running audio', 'running'),
    job('queued-job', 'Queued audio', 'queued'),
    job('failed-job', 'Failed audio', 'failed'),
  ])
  render(<App />)

  const queueButton = await screen.findByRole('button', { name: 'Queue, 2 Jobs' })
  await user.click(queueButton)

  expect(screen.getByRole('dialog', { name: 'Queue' })).toBeDefined()
  expect(screen.getByText('Running')).toBeDefined()
  expect(screen.getByText('Queued')).toBeDefined()
  expect(screen.getByText('Finished')).toBeDefined()
  expect(screen.getByText('Running audio')).toBeDefined()
  expect(screen.getByText('Queued audio')).toBeDefined()
  expect(screen.getByText('Failed audio')).toBeDefined()
})

test('the Queue button toggles the Queue Sheet and sits on every screen app bar', async () => {
  const user = userEvent.setup()
  render(<App />)
  const queueButton = () => screen.getByRole('button', { name: 'Queue' })
  const toggleOnThisScreen = async () => {
    expect(queueButton().getAttribute('aria-expanded')).toBe('false')
    expect(queueButton().getAttribute('aria-controls')).toBe('queue-sheet')
    await user.click(queueButton())
    expect(await screen.findByRole('dialog', { name: 'Queue' })).toBeDefined()
    expect(document.getElementById('queue-sheet')).toBe(screen.getByRole('dialog', { name: 'Queue' }))
    expect(queueButton().getAttribute('aria-expanded')).toBe('true')
    expect(queueButton().classList.contains('bg-surface-3')).toBe(true)
    await user.click(queueButton())
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Queue' })).toBeNull())
    expect(queueButton().getAttribute('aria-expanded')).toBe('false')
  }

  await screen.findByRole('heading', { name: 'Notebooks' })
  await toggleOnThisScreen()

  await user.click(screen.getByRole('button', { name: 'Settings' }))
  expect(await screen.findByRole('heading', { name: 'Settings' })).toBeDefined()
  await toggleOnThisScreen()
  await user.click(screen.getByRole('button', { name: 'Back' }))

  await user.click(await screen.findByRole('button', { name: 'Trash' }))
  expect(await screen.findByRole('heading', { name: 'Trash', level: 1 })).toBeDefined()
  await toggleOnThisScreen()
  await user.click(screen.getByRole('button', { name: 'Back to Home' }))

  await user.click(await screen.findByRole('button', { name: 'New notebook' }))
  await user.click(within(screen.getByRole('dialog', { name: 'New notebook' })).getByRole('button', { name: 'Create notebook' }))
  expect(await screen.findByRole('heading', { name: 'Untitled notebook', level: 1 })).toBeDefined()
  await toggleOnThisScreen()

  await user.click(queueButton())
  await user.click(await screen.findByRole('button', { name: 'Open Queue manager' }))
  expect(screen.getByRole('main', { name: '' }).getAttribute('data-area')).toBe('queue')
  await toggleOnThisScreen()
})

test('updates the App bar badge when a Job state event arrives', async () => {
  let onStateChange: ((job: Job) => void) | undefined
  vi.mocked(window.citadex.jobs.listAll).mockResolvedValue([])
  vi.mocked(window.citadex.jobs.onStateChange).mockImplementation(listener => { onStateChange = listener; return () => {} })
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Queue' })).toBeDefined()

  act(() => onStateChange?.({
    id: 'live-job', title: 'Live audio', state: 'queued', type: 'deep-dive', notebookId: 'notebook-1', notebookName: 'Research',
    queueOrder: 0, removed: false, input: {}, error: null, stages: [], currentStage: '', step: '', stageIndex: 0, stageCount: 1, progress: null,
  }))

  expect(screen.getByRole('button', { name: 'Queue, 1 Job' })).toBeDefined()
  act(() => onStateChange?.({ ...queuedJob('live-job', 'Live audio', 0), removed: true }))
  expect(screen.getByRole('button', { name: 'Queue' })).toBeDefined()
  act(() => onStateChange?.(queuedJob('live-job', 'Live audio', 0)))
  expect(screen.getByRole('button', { name: 'Queue, 1 Job' })).toBeDefined()
  act(() => onStateChange?.({ ...queuedJob('live-job', 'Live audio', 0), state: 'cancelled' }))
  expect(screen.getByRole('button', { name: 'Queue' })).toBeDefined()
})

test('asks before closing while a Job is running', async () => {
  const user = userEvent.setup()
  render(<App />)
  const listener = vi.mocked(window.citadex.closeWarning.onRequest).mock.calls[0][0]
  listener('Deep Dive Audio')

  expect(await screen.findByText('Deep Dive Audio is still being made. Close anyway? It continues next time you open Citadex.')).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep open' }))
  await user.click(screen.getByRole('button', { name: 'Keep open' }))
  expect(window.citadex.closeWarning.resolve).toHaveBeenCalledWith(false)
})

test('pauses the Queue and opens the Queue manager from the Sheet', async () => {
  const user = userEvent.setup()
  let emitQueue!: (state: { paused: boolean }) => void
  vi.mocked(window.citadex.jobs.onQueueChange).mockImplementation(listener => { emitQueue = listener; return () => {} })
  vi.mocked(window.citadex.jobs.pauseQueue).mockImplementation(async () => { emitQueue({ paused: true }) })
  vi.mocked(window.citadex.jobs.resumeQueue).mockImplementation(async () => { emitQueue({ paused: false }) })
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Queue' }))
  await user.click(screen.getByRole('button', { name: 'Pause queue' }))
  expect(window.citadex.jobs.pauseQueue).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('button', { name: 'Resume queue' }))
  expect(window.citadex.jobs.resumeQueue).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: 'Pause queue' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Open Queue manager' }))
  expect(screen.getByRole('main', { name: '' }).getAttribute('data-area')).toBe('queue')
  await user.click(screen.getByRole('button', { name: 'Back to Home' }))
  expect(screen.getByRole('heading', { name: 'Notebooks' })).toBeDefined()
})

test('runs Job actions from the Queue Sheet, including removal Undo and confirmed cancel', async () => {
  const user = userEvent.setup()
  const job = (id: string, title: string, state: 'running' | 'queued' | 'failed') => ({
    id, title, state, type: 'deep-dive', notebookId: 'notebook-1', notebookName: 'Research', queueOrder: state === 'queued' ? 0 : 1,
    removed: false, input: {}, error: state === 'failed' ? 'Engine stopped' : null, stages: [], currentStage: '',
    step: 'Writing script', stageIndex: 0, stageCount: 1, progress: null,
  })
  const running = job('running-job', 'Running audio', 'running')
  const queued = job('queued-job', 'Queued audio', 'queued')
  const failed = job('failed-job', 'Failed audio', 'failed')
  vi.mocked(window.citadex.jobs.listAll).mockResolvedValue([running, queued, failed])
  vi.mocked(window.citadex.jobs.undoRemove).mockResolvedValue(queued)
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Queue, 2 Jobs' }))

  await user.click(screen.getByRole('button', { name: 'More options for Queued audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove' }))
  expect(window.citadex.jobs.remove).toHaveBeenCalledWith('queued-job')
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(window.citadex.jobs.undoRemove).toHaveBeenCalledWith('queued-job')

  await user.click(screen.getByRole('button', { name: 'Retry Failed audio' }))
  expect(window.citadex.jobs.retry).toHaveBeenCalledWith('failed-job')
  await user.click(screen.getByRole('button', { name: 'More options for Running audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Cancel' }))
  const cancelDialog = await screen.findByRole('alertdialog', { name: 'Cancel this Deep Dive Audio?' })
  expect(within(cancelDialog).getByText('Work done so far is discarded.')).toBeDefined()
  expect(window.citadex.jobs.cancel).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Cancel Deep Dive Audio' }))
  expect(window.citadex.jobs.cancel).toHaveBeenCalledWith('running-job')
})

test('pauses and resumes individual Jobs and sends queue reordering through the Jobs API', async () => {
  const user = userEvent.setup()
  const job = (id: string, state: 'queued' | 'paused') => ({
    id, title: `${state} audio`, state, type: 'deep-dive', notebookId: 'notebook-1', notebookName: 'Research',
    queueOrder: state === 'queued' ? 0 : 1, removed: false, input: {}, error: null, stages: [], currentStage: '',
    step: '', stageIndex: 0, stageCount: 1, progress: null,
  })
  const queued = job('queued-job', 'queued')
  const paused = job('paused-job', 'paused')
  let emitJob!: (job: Job) => void
  vi.mocked(window.citadex.jobs.listAll).mockResolvedValue([queued, paused])
  vi.mocked(window.citadex.jobs.onStateChange).mockImplementation(listener => { emitJob = listener; return () => {} })
  vi.mocked(window.citadex.jobs.pause).mockImplementation(async () => {
    const updated: Job = { ...queued, state: 'paused' }
    emitJob(updated)
    return updated
  })
  vi.mocked(window.citadex.jobs.resume).mockImplementation(async () => {
    const updated: Job = { ...paused, state: 'queued', queueOrder: 0 }
    emitJob(updated)
    return updated
  })
  vi.mocked(window.citadex.jobs.move).mockImplementation(async () => {
    emitJob({ ...queued, state: 'paused', queueOrder: 1 })
    const updated: Job = { ...paused, queueOrder: 0 }
    emitJob(updated)
    return updated
  })
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Queue, 2 Jobs' }))

  await user.click(screen.getByRole('button', { name: 'More options for queued audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Pause' }))
  expect(window.citadex.jobs.pause).toHaveBeenCalledWith('queued-job')
  expect(screen.getByRole('button', { name: 'Resume queued audio' })).toBeDefined()

  await user.click(screen.getByRole('button', { name: 'More options for paused audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Move up' }))
  expect(window.citadex.jobs.move).toHaveBeenCalledWith('paused-job', 0)
  await user.click(screen.getByRole('button', { name: 'Resume paused audio' }))
  expect(window.citadex.jobs.resume).toHaveBeenCalledWith('paused-job')
  expect(screen.queryByRole('button', { name: 'Resume paused audio' })).toBeNull()
})

function queuedJob(id: string, title: string, queueOrder: number): Job {
  return {
    id, title, queueOrder, state: 'queued', type: 'deep-dive', notebookId: 'notebook-1', notebookName: 'Research',
    removed: false, input: {}, error: null, stages: [], currentStage: '', step: '', stageIndex: 0, stageCount: 1, progress: null,
  }
}

function queuedRowOrder() {
  return within(screen.getByRole('list', { name: 'Queued Jobs' })).getAllByRole('listitem').map(row =>
    within(row).getByRole('button', { name: /^Reorder / }).getAttribute('aria-label'))
}

test('Undo restores a removed Job to its original Queue position and preserves newer Job events', async () => {
  const user = userEvent.setup()
  const first = queuedJob('first', 'First audio', 0)
  const middle = queuedJob('middle', 'Middle audio', 1)
  const last = queuedJob('last', 'Last audio', 2)
  let emitJob!: (job: Job) => void
  vi.mocked(window.citadex.jobs.listAll).mockResolvedValue([first, middle, last])
  vi.mocked(window.citadex.jobs.onStateChange).mockImplementation(listener => { emitJob = listener; return () => {} })
  vi.mocked(window.citadex.jobs.remove).mockImplementation(async () => { emitJob({ ...middle, removed: true }) })
  vi.mocked(window.citadex.jobs.undoRemove).mockImplementation(async () => { emitJob(middle); return middle })
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Queue, 3 Jobs' }))

  await user.click(screen.getByRole('button', { name: 'More options for Middle audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Remove' }))
  expect(screen.queryByText('Middle audio')).toBeNull()
  act(() => emitJob({ ...last, state: 'paused' }))
  expect(screen.getByRole('button', { name: 'Resume Last audio' })).toBeDefined()
  await user.click(await screen.findByRole('button', { name: 'Undo' }))

  expect(queuedRowOrder()).toEqual(['Reorder First audio', 'Reorder Middle audio', 'Reorder Last audio'])
  expect(screen.getByRole('button', { name: 'Resume Last audio' })).toBeDefined()
})

test('a Queue move renders every affected Job in the order received from main-process events', async () => {
  const user = userEvent.setup()
  const first = queuedJob('first', 'First audio', 0)
  const middle = queuedJob('middle', 'Middle audio', 1)
  const last = queuedJob('last', 'Last audio', 2)
  let emitJob!: (job: Job) => void
  vi.mocked(window.citadex.jobs.listAll).mockResolvedValue([first, middle, last])
  vi.mocked(window.citadex.jobs.onStateChange).mockImplementation(listener => { emitJob = listener; return () => {} })
  vi.mocked(window.citadex.jobs.move).mockImplementation(async () => {
    emitJob({ ...first, queueOrder: 1 })
    emitJob({ ...middle, queueOrder: 2 })
    emitJob({ ...last, queueOrder: 0 })
    return { ...last, queueOrder: 0 }
  })
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Queue, 3 Jobs' }))

  await user.click(screen.getByRole('button', { name: 'More options for Last audio' }))
  await user.click(screen.getByRole('menuitem', { name: 'Run next' }))

  expect(window.citadex.jobs.move).toHaveBeenCalledWith('last', 0)
  expect(queuedRowOrder()).toEqual(['Reorder Last audio', 'Reorder First audio', 'Reorder Middle audio'])

  act(() => {
    emitJob({ ...middle, queueOrder: 0 })
    emitJob({ ...last, queueOrder: 1 })
    emitJob({ ...first, queueOrder: 2 })
  })
  expect(queuedRowOrder()).toEqual(['Reorder Middle audio', 'Reorder Last audio', 'Reorder First audio'])
})

test('Home creates, opens, renames and returns from a Notebook', async () => {
  const user = userEvent.setup()
  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Notebooks' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'No notebooks yet' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'New notebook' }))
  const createDialog = within(screen.getByRole('dialog', { name: 'New notebook' }))
  expect(createDialog.getByRole<HTMLInputElement>('textbox', { name: 'Title' }).value).toBe('Untitled notebook')
  await user.clear(createDialog.getByRole('textbox', { name: 'Title' }))
  await user.type(createDialog.getByRole('textbox', { name: 'Title' }), 'Cognitive science')
  await user.click(createDialog.getByRole('button', { name: 'Create notebook' }))

  expect(await screen.findByRole('heading', { name: 'Cognitive science', level: 1 })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to Home' }))
  expect(await within(screen.getByRole('region', { name: 'Notebooks' })).findByRole('link', { name: 'Open Cognitive science' })).toBeDefined()
  expect(window.citadex.workspace.create).toHaveBeenCalledWith({ title: 'Cognitive science' })
  expect(window.citadex.workspace.open).toHaveBeenCalledWith('notebook-1')
})

test('first launch opens Setup, then Home, and Settings can open Setup again', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.settings.get).mockImplementation(async key => key === 'setup.completedAt' ? null : 'From the bridge')
  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Setup' })).toBeDefined()
  await screen.findByText('5 of 5 files checked')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.click(screen.getByRole('button', { name: 'Finish Setup' }))
  expect(await screen.findByRole('heading', { name: 'Notebooks' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.click(screen.getByRole('button', { name: 'Run Setup again' }))
  expect(await screen.findByRole('heading', { name: 'Setup' })).toBeDefined()
})

test('Home remembers the list choice and renames a Notebook from its card menu', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.workspace.list).mockResolvedValueOnce([
    { id: 'notebook-1', title: 'Cognitive science', projectId: null, created: '2026-03-18T12:00:00.000Z', lastOpened: null, lastActivity: '2026-03-18T12:00:00.000Z', sourceCount: 0, tags: [] },
  ])
  render(<App />)

  await within(screen.getByRole('region', { name: 'Notebooks' })).findByRole('link', { name: 'Open Cognitive science' })
  await user.click(screen.getByRole('button', { name: 'List' }))
  expect(window.citadex.settings.set).toHaveBeenCalledWith('home.notebooksView', 'list')
  await user.click(within(screen.getByRole('region', { name: 'Notebooks' })).getByRole('button', { name: 'More options for Cognitive science' }))
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  const renameDialog = within(screen.getByRole('dialog', { name: 'Rename notebook' }))
  await user.clear(renameDialog.getByRole('textbox', { name: 'Title' }))
  await user.type(renameDialog.getByRole('textbox', { name: 'Title' }), 'Learning research')
  await user.click(renameDialog.getByRole('button', { name: 'Save notebook' }))
  expect(await within(screen.getByRole('region', { name: 'Notebooks' })).findByText('Learning research')).toBeDefined()
  expect(window.citadex.workspace.rename).toHaveBeenCalledWith('notebook-1', { title: 'Learning research' })

  await user.click(within(screen.getByRole('region', { name: 'Notebooks' })).getByRole('link', { name: 'Open Learning research' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Learning research' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'More options for Learning research' }))
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  const notebookDialog = within(screen.getByRole('dialog', { name: 'Rename Notebook' }))
  await user.clear(notebookDialog.getByRole('textbox', { name: 'Title' }))
  await user.type(notebookDialog.getByRole('textbox', { name: 'Title' }), 'Learning and memory')
  await user.click(notebookDialog.getByRole('button', { name: 'Save notebook' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Learning and memory' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Back to Home' }))
  expect(await within(screen.getByRole('region', { name: 'Notebooks' })).findByRole('link', { name: 'Open Learning and memory' })).toBeDefined()
})

test('Notebook list rows show their Project colour or the ungrouped colour', async () => {
  const timestamp = '2026-03-18T12:00:00.000Z'
  vi.mocked(window.citadex.workspace.listProjects).mockResolvedValueOnce([{ id: 'project-1', name: 'Research', color: 'project-ocean', created: timestamp }])
  vi.mocked(window.citadex.workspace.list).mockResolvedValueOnce([
    { id: 'notebook-1', title: 'Research notes', projectId: 'project-1', created: timestamp, lastOpened: null, lastActivity: timestamp, sourceCount: 0, tags: [] },
    { id: 'notebook-2', title: 'Other notes', projectId: null, created: timestamp, lastOpened: null, lastActivity: timestamp, sourceCount: 0, tags: [] },
  ])
  vi.mocked(window.citadex.settings.get).mockResolvedValueOnce('list')
  render(<App />)

  await screen.findByRole('link', { name: 'Open Research notes' })
  const rows = screen.getAllByRole('listitem')
  expect(rows[0].querySelector('.bg-project-ocean.size-12 svg')).not.toBeNull()
  expect(rows[1].querySelector('.bg-project-none.size-12 svg')).not.toBeNull()
})

test('Project pages put Back to Home, the title and Project actions in the header', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.workspace.listProjects).mockResolvedValueOnce([{ id: 'project-1', name: 'Research', color: 'project-ocean', created: '2026-03-18T12:00:00.000Z' }])
  render(<App />)
  await user.click(await screen.findByRole('link', { name: 'Open project Research' }))

  const header = within(screen.getByRole('banner'))
  expect(header.getByRole('heading', { name: 'Research', level: 1 })).toBeDefined()
  expect(header.getByRole('button', { name: 'Back to Home' }).querySelector('svg')).not.toBeNull()
  await user.click(header.getByRole('button', { name: 'More options for Research' }))
  expect(screen.getByRole('menuitem', { name: 'Change colour' })).toBeDefined()
  expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeDefined()
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Edit project' })).getByRole('button', { name: 'Cancel' }))
  await user.click(header.getByRole('button', { name: 'Back to Home' }))
  expect(await screen.findByRole('heading', { name: 'Projects' })).toBeDefined()
})

test('Home creates a Project with its next unused colour and lets you change it', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'New project' }))
  const dialog = within(screen.getByRole('dialog', { name: 'New project' }))
  const nameColumn = dialog.getByRole('textbox', { name: 'Name' }).parentElement?.parentElement
  expect(nameColumn?.classList.contains('flex-1')).toBe(true)
  expect(nameColumn?.classList.contains('min-w-0')).toBe(true)
  expect(dialog.getByRole('button', { name: 'Project colour: Ruby. Change' }).parentElement?.classList.contains('h-13')).toBe(true)
  await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'Research')
  expect(dialog.getByRole('button', { name: 'Project colour: Ruby. Change' })).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Create project' }))
  expect(await screen.findByRole('link', { name: 'Open project Research' })).toBeDefined()
  expect(window.citadex.workspace.createProject).toHaveBeenCalledWith({ name: 'Research', color: 'project-ruby' })
  await user.click(screen.getByRole('button', { name: 'More options for Research' }))
  await user.click(screen.getByRole('menuitem', { name: 'Change colour' }))
  const edit = within(screen.getByRole('dialog', { name: 'Edit project' }))
  expect(edit.getByRole('textbox', { name: 'Name' }).parentElement?.parentElement?.classList.contains('flex-1')).toBe(true)
  await user.click(edit.getByRole('button', { name: 'Project colour: Ruby. Change' }))
  await user.click(screen.getByRole('radio', { name: 'Ocean' }))
  await user.click(edit.getByRole('button', { name: 'Save project' }))
  expect(window.citadex.workspace.changeProjectColor).toHaveBeenCalledWith('project-1', 'project-ocean')
})

test('Home moves a Notebook to a Project and offers both deletion choices', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'New project' }))
  const createProject = within(screen.getByRole('dialog', { name: 'New project' }))
  await user.type(createProject.getByRole('textbox', { name: 'Name' }), 'Research')
  await user.click(createProject.getByRole('button', { name: 'Create project' }))
  await user.click(screen.getByRole('button', { name: 'New notebook' }))
  const notebookDialog = within(screen.getByRole('dialog', { name: 'New notebook' }))
  await user.click(notebookDialog.getByRole('button', { name: 'Create notebook' }))
  await user.click(await screen.findByRole('button', { name: 'Back to Home' }))
  await user.click(within(screen.getByRole('region', { name: 'Notebooks' })).getByRole('button', { name: 'More options for Untitled notebook' }))
  await user.click(screen.getByRole('menuitem', { name: /Move to project/ }))
  await user.click(within(screen.getByRole('dialog', { name: 'Move to project' })).getByRole('button', { name: 'Research' }))
  expect(window.citadex.workspace.moveToProject).toHaveBeenCalledWith('notebook-1', 'project-1')
  await user.click(screen.getByRole('button', { name: 'More options for Research' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const deleteDialog = within(screen.getByRole('dialog', { name: 'Delete Research' }))
  const keepNotebooks = deleteDialog.getByRole('button', { name: 'Keep Notebooks' })
  const deleteNotebooks = deleteDialog.getByRole('button', { name: 'Delete Notebooks' })
  expect(keepNotebooks.classList.contains('bg-warning-soft')).toBe(true)
  expect(keepNotebooks.classList.contains('text-warning')).toBe(true)
  expect(deleteNotebooks.classList.contains('bg-danger-fill')).toBe(true)
  expect(deleteNotebooks.classList.contains('text-on-primary')).toBe(true)
  expect(screen.getByRole('dialog', { name: 'Delete Research' }).classList.contains('max-w-dialog-md')).toBe(true)
  await user.click(deleteNotebooks)
  expect(window.citadex.workspace.deleteProject).toHaveBeenCalledWith('project-1', 'delete-notebooks')
})

test.each([true, false])('Home loads its saved view without the placeholder bridge check (DEV=%s)', async (dev) => {
  vi.stubEnv('DEV', dev)
  render(<App />)

  await screen.findByRole('heading', { name: 'No notebooks yet' })
  expect(screen.queryByText(/Setting check/)).toBeNull()
  expect(window.citadex.settings.set).not.toHaveBeenCalled()
  expect(window.citadex.settings.get).toHaveBeenCalledWith('setup.completedAt')
  expect(window.citadex.settings.get).toHaveBeenCalledWith('home.notebooksView')
})

test('opens the component gallery from its development query view', async () => {
  vi.stubEnv('DEV', true)
  window.history.replaceState({}, '', '/?view=gallery')
  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Component gallery' }, { timeout: 10_000 })).toBeDefined()
  for (const name of ['Icon', 'Spinner', 'Button', 'IconButton', 'Panel', 'PanelSection']) {
    expect(screen.getByRole('heading', { name })).toBeDefined()
  }
}, 10_000)

test('Settings lists Roles in bridge order with the first line of Role instructions and goes Back', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'Roles' })).toBeDefined()
  await rolesSection().findByText('Lead')
  const rows = within(rolesSection().getByRole('list')).getAllByRole('listitem')
  const names = ['Lead', 'Curious co-host', 'Skeptic', 'Practitioner', 'Connector', 'Summariser']
  expect(rows).toHaveLength(6)
  names.forEach((name, index) => expect(within(rows[index]).getByText(name)).toBeDefined())
  expect(within(rows[0]).getByText(/Guide the conversation:/)).toBeDefined()
  expect(screen.queryByText('Keep it grounded.')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByRole('link', { name: 'Citadex Notebook home' })).toBeDefined()
})

test('Add role opens a Dialog with a soft counter and Save adds the Role after the existing Roles', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'Add role' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Add role' }))
  expect(dialog.getByText('0 / 300')).toBeDefined()
  await user.type(dialog.getByRole('textbox', { name: 'Name' }), '  Historian  ')
  const instructions = 'a'.repeat(301) + '\nExplain the background.'
  await user.click(dialog.getByRole('textbox', { name: 'Instructions' }))
  await user.paste(instructions)
  expect(dialog.getByText('· Longer than recommended')).toBeDefined()
  await user.click(dialog.getByRole('button', { name: 'Save role' }))
  expect(await rolesSection().findByText('Historian')).toBeDefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.citadex.roles.add).toHaveBeenCalledWith({ name: '  Historian  ', instructions })
  const rows = within(rolesSection().getByRole('list')).getAllByRole('listitem')
  expect(within(rows[6]).getByText('Historian')).toBeDefined()
})

test('Edit role from a row saves its name and instructions in place', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  const row = rolesSection().getAllByRole('listitem')[0]
  await user.click(within(row).getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Edit role' }))
  expect(dialog.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('Lead')
  expect(dialog.getByRole<HTMLTextAreaElement>('textbox', { name: 'Instructions' }).value).toBe('Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts.')
  await user.clear(dialog.getByRole('textbox', { name: 'Name' }))
  await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'Guide')
  await user.clear(dialog.getByRole('textbox', { name: 'Instructions' }))
  await user.type(dialog.getByRole('textbox', { name: 'Instructions' }), 'Introduce the topic.')
  await user.click(dialog.getByRole('button', { name: 'Save role' }))
  expect(await rolesSection().findByText('Guide')).toBeDefined()
  expect(window.citadex.roles.update).toHaveBeenCalledWith('lead', { name: 'Guide', instructions: 'Introduce the topic.' })
  expect(within(rolesSection().getAllByRole('listitem')[0]).getByText('Introduce the topic.')).toBeDefined()
  expect(rolesSection().getAllByRole('listitem')).toHaveLength(6)
})

test('Cancel discards both added and edited Role drafts', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'Add role' }))
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Discard me')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText('Discard me')).toBeNull()
  await user.click(within(rolesSection().getAllByRole('listitem')[0]).getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
  await user.clear(screen.getByRole('textbox', { name: 'Name' }))
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Changed')
  await user.clear(screen.getByRole('textbox', { name: 'Instructions' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(rolesSection().getByText('Lead')).toBeDefined()
  expect(screen.getByText(/Guide the conversation:/)).toBeDefined()
  expect(window.citadex.roles.add).not.toHaveBeenCalled()
  expect(window.citadex.roles.update).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Add role' }))
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Instructions' }).value).toBe('')
})

test('Save rejects a whitespace-only Role name and leaves the draft open for correction', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'Add role' }))
  await user.type(screen.getByRole('textbox', { name: 'Name' }), '   ')
  await user.click(screen.getByRole('button', { name: 'Save role' }))
  expect(screen.getByText('Enter a Role name')).toBeDefined()
  expect(screen.getByRole('textbox', { name: 'Name' }).getAttribute('aria-invalid')).toBe('true')
  expect(window.citadex.roles.add).not.toHaveBeenCalled()
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Historian')
  await user.click(screen.getByRole('button', { name: 'Save role' }))
  expect(await rolesSection().findByText('Historian')).toBeDefined()
})

test('a failed save keeps the Role draft and allows retrying', async () => {
  const user = userEvent.setup()
  vi.mocked(window.citadex.roles.add).mockRejectedValueOnce(new Error('Disk full'))
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'Add role' }))
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Historian')
  await user.click(screen.getByRole('button', { name: 'Save role' }))
  expect(await screen.findByText('Could not save the Role. Try again.')).toBeDefined()
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('Historian')
  await user.click(screen.getByRole('button', { name: 'Save role' }))
  expect(await rolesSection().findByText('Historian')).toBeDefined()
  expect(rolesSection().getAllByRole('listitem')).toHaveLength(7)
})

test('Roles wait for loading before adding and report a failed list request', async () => {
  const user = userEvent.setup()
  let rejectList!: (reason: Error) => void
  vi.mocked(window.citadex.roles.list).mockReturnValueOnce(new Promise((_resolve, reject) => { rejectList = reject }))
  render(<App />)
  await openSettingsVoices(user)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add role' }).disabled).toBe(true)
  await act(async () => { rejectList(new Error('Could not read database')) })
  expect(await screen.findByText('Could not load Roles. Go Back and open Settings to try again.')).toBeDefined()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add role' }).disabled).toBe(true)
})

test('a pending save prevents cancelling or changing the Role draft until it finishes', async () => {
  const user = userEvent.setup()
  let finishSave!: (role: Awaited<ReturnType<Citadex['roles']['add']>>) => void
  vi.mocked(window.citadex.roles.add).mockReturnValueOnce(new Promise((resolve) => { finishSave = resolve }))
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'Add role' }))
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Historian')
  await user.click(screen.getByRole('button', { name: 'Save role' }))
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(true)
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).disabled).toBe(true)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Instructions' }).disabled).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: 'Add role' })).toBeDefined()
  await act(async () => { finishSave({ id: 'user-role', name: 'Historian', instructions: '', predefined: false }) })
  expect(await rolesSection().findByText('Historian')).toBeDefined()
})

test('Role menus show actions for their type and disable Restore default when unchanged', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  const leadRow = rolesSection().getAllByRole('listitem')[0]
  await user.click(within(leadRow).getByRole('button', { name: 'More options for Lead' }))
  const leadMenu = screen.getByRole('menu', { name: 'More options for Lead' })
  expect(within(leadMenu).getByRole('menuitem', { name: 'Edit' })).toBeDefined()
  expect(within(leadMenu).getByRole('menuitem', { name: 'Restore default' }).getAttribute('aria-disabled')).toBe('true')
  expect(within(leadMenu).getByRole('menuitem', { name: 'Delete' })).toBeDefined()
  await user.keyboard('{Escape}')

  vi.mocked(window.citadex.roles.list).mockResolvedValueOnce([
    { id: 'my-role', name: 'Historian', instructions: 'Explain the context.', predefined: false },
  ])
  await user.click(screen.getByRole('button', { name: 'Back' }))
  await openSettingsVoices(user)
  await rolesSection().findByText('Historian')
  await user.click(screen.getByRole('button', { name: 'More options for Historian' }))
  const userMenu = screen.getByRole('menu', { name: 'More options for Historian' })
  expect(within(userMenu).getByRole('menuitem', { name: 'Edit' })).toBeDefined()
  expect(within(userMenu).queryByRole('menuitem', { name: 'Restore default' })).toBeNull()
  expect(within(userMenu).getByRole('menuitem', { name: 'Delete' })).toBeDefined()
})

test('Delete asks for confirmation and Cancel keeps the Role', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'More options for Lead' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Delete Lead?' })
  expect(within(dialog).getByText('You can bring it back with Restore all defaults.')).toBeDefined()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(rolesSection().getByText('Lead')).toBeDefined()
  expect(window.citadex.roles.delete).not.toHaveBeenCalled()
})

test('Restore all asks for confirmation and refreshes Roles after restoring', async () => {
  const user = userEvent.setup()
  render(<App />)
  await openSettingsVoices(user)
  await rolesSection().findByText('Lead')
  await user.click(screen.getByRole('button', { name: 'Restore all defaults' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Restore all defaults?' })
  expect(within(dialog).getByText('The six Predefined Roles get their default names and instructions back, and any you deleted return. Your own Roles stay as they are.')).toBeDefined()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(window.citadex.roles.restoreAll).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Restore all defaults' }))
  await user.click(screen.getByRole('button', { name: 'Restore defaults' }))
  await rolesSection().findByText('Summariser')
  expect(window.citadex.roles.restoreAll).toHaveBeenCalledOnce()
  expect(window.citadex.roles.list).toHaveBeenCalledTimes(2)
})
