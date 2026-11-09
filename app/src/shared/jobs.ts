export type JobState = 'queued' | 'running' | 'waiting' | 'failed' | 'cancelled' | 'done'

export interface JobStage {
  name: string
  step: string
  state: JobState
  progress: number | null
  outputPath: string | null
  error: string | null
}

export interface Job {
  id: string
  notebookId: string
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
  list(notebookId: string): Promise<Job[]>
  cancel(id: string): Promise<void>
  retry(id: string): Promise<Job>
  onStateChange(listener: (job: Job) => void): () => void
  startDemo?(notebookId: string): Promise<Job>
  startDeepDive(notebookId: string, input: DeepDiveInput): Promise<Job>
}

export const jobsChannels = {
  list: 'jobs:list', cancel: 'jobs:cancel', retry: 'jobs:retry',
  stateChanged: 'jobs:state-changed', startDemo: 'jobs:start-demo', startDeepDive: 'jobs:start-deep-dive',
} as const
import type { DeepDiveInput } from './deep-dive'

