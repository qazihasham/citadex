import type { Artifact, VideoDefaults } from './citadex'
import type { NarrationTiming } from '../main/video-audio'
import type { SlidesInput } from './slides'
import type { Deck } from './deck'
import type { Unit, VerificationReport } from '../main/grounding'
import type { ArtifactSnapshot } from './artifact-themes'

export type VideoInput = Omit<SlidesInput, 'slideCount'> & VideoDefaults & { showCitations: boolean; /** Absent in videos saved before the setting: counts as on. */ showLaser?: boolean }
export type VideoCue = { type: 'laser' | 'emphasis' | 'highlight'; spanId: string; phrase?: string; lineRange?: { start: number; end: number } }
export type VideoSentence = Unit & { cues: VideoCue[]; revealSpanIds: string[] }
export type VideoNarration = { slideIndex: number; sentences: VideoSentence[] }
export type VideoScript = {
  deck: Deck
  /** The Video Job's input, or Slides to video's. */
  settings: VideoInput | SlidesVideoSettings
  narration: VideoNarration[]
  chapters: { slideIndex: number; title: string; sentenceIds: string[] }[]
  wordCount: number
  estimatedMinutes: number
  report: VerificationReport
  /** Things the Job did not block on but the owner should know, e.g. a deck with too many pages for the length. */
  warnings?: string[]
}

/** What the renderer sends to start a Video Job; main adds the Artifact theme snapshot. */
export type VideoJobInput = VideoDefaults & { sourceIds: string[]; focus?: string; slideInstructions: string; themeId: string; illustrationStyleId: string; showCitations: boolean; showLaser: boolean }

/**
 * What the renderer sends to start a Slides to video Job: the deck Source, the Notebook's other ticked Sources (may be empty)
 * and the video settings. There is no Artifact theme or Illustration choice in this mode.
 */
export type SlidesVideoInput = VideoDefaults & { deckSourceId: string; sourceIds: string[]; focus?: string; showCitations: boolean; showLaser: boolean }
/** What the Slides to video Job holds: main adds the default Artifact theme's snapshot, used for the Sources card. */
export type SlidesVideoSettings = SlidesVideoInput & { snapshot: ArtifactSnapshot }

/**
 * What starts a Make video Job from a Slides Artifact: the Artifact (of the Notebook) and the video choices. The deck is kept exactly,
 * so there is no theme, Illustration, Source or Focus choice here: they are the Slides Artifact's own.
 */
export type DeckVideoInput = VideoDefaults & { slidesArtifactId: string; showCitations: boolean; showLaser: boolean }

/** What starts a Video format Job: a saved video of the Notebook, and the format it does not have yet. */
export type VideoFormatJobInput = { artifactId: string; format: VideoInput['format'] }

/** A rendered video: the script the narration came from, and one MP4 per format (a path to the file in the Artifact folder). */
export interface VideoArtifact extends Artifact {
  kind: 'video'
  script: VideoScript
  timings: NarrationTiming[]
  report: VerificationReport
  formats: { landscape?: string; portrait?: string }
}
