import type { ArtifactSnapshot } from './artifact-themes'
import type { Artifact } from './citadex'
import type { Deck } from './deck'
import type { VerificationReport } from '../main/grounding'

export type SlidesInput = {
  sourceIds: string[]
  slideCount: 8 | 12 | 20
  focus?: string
  slideInstructions?: string
  snapshot: ArtifactSnapshot
}

export type SlidesJobInput = Omit<SlidesInput, 'snapshot' | 'slideInstructions'> & {
  slideInstructions: string
  themeId: string
  illustrationStyleId: string
}

export interface SlidesArtifact extends Artifact {
  kind: 'slides'
  deck: Deck
  settings: SlidesInput
  report: VerificationReport
}
