import type { Artifact, VideoDefaults } from './citadex'
import type { NarrationTiming } from '../main/video-audio'
import type { SlidesInput } from './slides'
import type { Deck } from './deck'
import type { Unit, VerificationReport } from '../main/grounding'

export type VideoInput = Omit<SlidesInput, 'slideCount'> & VideoDefaults & { showCitations: boolean }
export type VideoCue = { type: 'laser' | 'emphasis' | 'highlight'; spanId: string; phrase?: string; lineRange?: { start: number; end: number } }
export type VideoSentence = Unit & { cues: VideoCue[]; revealSpanIds: string[] }
export type VideoNarration = { slideIndex: number; sentences: VideoSentence[] }
export type VideoScript = {
  deck: Deck
  settings: VideoInput
  narration: VideoNarration[]
  chapters: { slideIndex: number; title: string; sentenceIds: string[] }[]
  wordCount: number
  estimatedMinutes: number
  report: VerificationReport
}

/** What the renderer sends to start a Video Job; main adds the Artifact theme snapshot. */
export type VideoJobInput = VideoDefaults & { sourceIds: string[]; focus?: string; slideInstructions: string; themeId: string; illustrationStyleId: string; showCitations: boolean }

/** A rendered video: the script the narration came from, and one MP4 per format (a path to the file in the Artifact folder). */
export interface VideoArtifact extends Artifact {
  kind: 'video'
  script: VideoScript
  timings: NarrationTiming[]
  report: VerificationReport
  formats: { landscape?: string; portrait?: string }
}
