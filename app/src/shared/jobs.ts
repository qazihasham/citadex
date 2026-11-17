export type JobState = 'queued' | 'running' | 'waiting' | 'paused' | 'failed' | 'cancelled' | 'done'

export interface QueueState { paused: boolean }

export interface JobStage {
  name: string
  step: string
  state: JobState
  progress: number | null
  outputPath: string | null
  error: string | null
  startedAt: string | null
  finishedAt: string | null
}

export interface Job {
  id: string
  notebookId: string
  notebookName: string
  queueOrder: number
  removed: boolean
  type: string
  title: string
  input: unknown
  state: JobState
  error: string | null
  stages: JobStage[]
  currentStage: string
  step: string
  stageIndex: number
  stageCount: number
  progress: number | null
}

export interface JobsApi {
  listAll(): Promise<Job[]>
  queueState(): Promise<QueueState>
  /** Zero-based position among queued and paused Jobs. */
  move(id: string, toIndex: number): Promise<Job>
  runNext(id: string): Promise<Job>
  pause(id: string): Promise<Job>
  resume(id: string): Promise<Job>
  pauseQueue(): Promise<void>
  resumeQueue(): Promise<void>
  remove(id: string): Promise<void>
  undoRemove(id: string): Promise<Job>
  onQueueChange(listener: (state: QueueState) => void): () => void
  list(notebookId: string): Promise<Job[]>
  cancel(id: string): Promise<void>
  retry(id: string): Promise<Job>
  onStateChange(listener: (job: Job) => void): () => void
  startDemo?(notebookId: string): Promise<Job>
  startDeepDive(notebookId: string, input: DeepDiveInput): Promise<Job>
  startSlides(notebookId: string, input: SlidesJobInput): Promise<Job>
  startVideo(notebookId: string, input: VideoJobInput): Promise<Job>
  startSlidesVideo(notebookId: string, input: SlidesVideoInput): Promise<Job>
  /** Make video from a Slides Artifact of the Notebook, keeping its deck exactly. */
  startDeckVideo(notebookId: string, input: DeckVideoInput): Promise<Job>
  /** Makes the other format of a saved video, inside the same Artifact. */
  startVideoFormat(notebookId: string, input: VideoFormatJobInput): Promise<Job>
}

export const jobsChannels = {
  listAll: 'jobs:list-all', queueState: 'jobs:queue-state', move: 'jobs:move', runNext: 'jobs:run-next',
  pause: 'jobs:pause', resume: 'jobs:resume', pauseQueue: 'jobs:pause-queue', resumeQueue: 'jobs:resume-queue',
  remove: 'jobs:remove', undoRemove: 'jobs:undo-remove', queueChanged: 'jobs:queue-changed',
  list: 'jobs:list', cancel: 'jobs:cancel', retry: 'jobs:retry',
  stateChanged: 'jobs:state-changed', startDemo: 'jobs:start-demo', startDeepDive: 'jobs:start-deep-dive', startSlides: 'jobs:start-slides', startVideo: 'jobs:start-video', startSlidesVideo: 'jobs:start-slides-video', startDeckVideo: 'jobs:start-deck-video', startVideoFormat: 'jobs:start-video-format',
} as const
import type { DeepDiveInput } from './deep-dive'
import type { SlidesJobInput } from './slides'
import type { DeckVideoInput, SlidesVideoInput, VideoFormatJobInput, VideoJobInput } from './video'

