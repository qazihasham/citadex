import type { VideoDefaults } from './citadex'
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
