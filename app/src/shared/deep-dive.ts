import type { PodcastLineUp } from './podcast-line-up'

export const DEEP_DIVE_MINUTES = [5, 10, 15, 20, 30] as const
export const DEFAULT_DEEP_DIVE_MINUTES = 10

export type DeepDiveInput = {
  minutes: (typeof DEEP_DIVE_MINUTES)[number]
  sourceIds: string[]
  lineUp: PodcastLineUp
  focus?: string
}
