import { readFile } from 'node:fs/promises'
import type { Deck, DeckSlide } from '../shared/deck'
import type { DeckVideoInput, VideoInput } from '../shared/video'
import { videoTargets } from '../shared/video-targets'
import type { Artifacts } from './artifacts'
import type { JobType } from './jobs'
import type { SlidesStageDeps } from './slides-job'
import type { LedgerClaim } from './source-ledger'
import { createNarrationAudioStage, type NarrationAudioDeps } from './video-audio'
import { citationKey, resolveCitationSpans } from './video-narration'
import { createNarrationGroundingStage, createVideoNarrationStage, createVideoSaveStage } from './video-narration-stages'
import { createSaveVideoStage, createVideoRenderStage, type VideoRenderDeps } from './video-render-job'

export interface DeckVideoDeps extends Pick<SlidesStageDeps, 'database' | 'engine' | 'groundingEnabled'> {
  /** Where the Slides Artifact is read from. */
  artifacts: Pick<Artifacts, 'getSlides'>
  audio?: NarrationAudioDeps
  render?: VideoRenderDeps
}

/** Slides that only frame the talk: they cite Sources again, but the claims they repeat belong to the slides that first state them. */
const framing = ['Title', 'Recap', 'Closing', 'Sources']

/** The text of every unit a slide shows, by span id: its Targets (layout fields, bullets, Source lines) and its bullets. */
function unitTexts(slide: DeckSlide, slideIndex: number): Map<string, { text: string; heading: boolean }> {
  const texts = new Map<string, { text: string; heading: boolean }>()
  // Reading the Targets fills in missing span ids, so it works on a copy.
  for (const target of videoTargets(structuredClone(slide), slideIndex)) texts.set(target.spanId, { text: target.text, heading: /heading$/.test(target.kind) })
  for (const item of slide.bullets.flatMap(bullet => [bullet, ...bullet.subBullets])) if (!texts.has(item.spanId ?? item.id)) texts.set(item.spanId ?? item.id, { text: item.text, heading: false })
  return texts
}

/**
 * The claims a finished deck stands on, rebuilt from its own citations, in the order the deck first cites them. A passage (the same
 * Source and quote) belongs to the first content slide that cites it (a Recap or Closing only repeats it). On that slide each unit
 * that cites it is a claim of its own, worded as that unit and carrying the Source's quote and passage, so the narration walks the
 * units one by one and each sentence points at the unit it is about; other slides add no claim for it. A part heading only names a
 * group, so a heading (or, for a deck without span ids, the bare quote) words the claim only when no other unit states it.
 * Citations of a layout-field slide are first tied to the unit they were numbered for (`resolveCitationSpans`).
 */
export function claimsFromDeck(deck: Pick<Deck, 'slides'>): LedgerClaim[] {
  type Entry = { slideIndex: number; content: boolean; entry: DeckSlide['citations'][number]; unit?: { spanId: string; text: string; heading: boolean } }
  const byKey = new Map<string, Entry[]>()
  for (const [slideIndex, slide] of deck.slides.entries()) {
    resolveCitationSpans(slide, slideIndex)
    const texts = unitTexts(slide, slideIndex)
    const content = !framing.includes(slide.layout ?? '')
    for (const entry of slide.citations) {
      if (!entry.citation) continue
      const unit = entry.spanId ? texts.get(entry.spanId) : undefined
      const key = citationKey(entry.citation)
      byKey.set(key, [...byKey.get(key) ?? [], { slideIndex, content, entry, ...(unit ? { unit: { spanId: entry.spanId!, ...unit } } : {}) }])
    }
  }
  const claims: Omit<LedgerClaim, 'id'>[] = []
  for (const entries of byKey.values()) {
    const owner = (entries.find(item => item.content) ?? entries[0]).slideIndex
    const own = entries.filter(item => item.slideIndex === owner)
    const claimOf = ({ entry, unit }: Entry, text?: string): Omit<LedgerClaim, 'id'> => { const citation = entry.citation!; return {
      sourceId: citation.sourceId, sourceTitle: entry.label || citation.sourceId, location: { type: 'page', number: citation.passage.page },
      passageText: citation.passage.text, quote: citation.quote, claim: text ?? unit?.text ?? citation.quote, ...(citation.figureId ? { figureId: citation.figureId } : {}) } }
    // Units that state the passage, one claim each (a unit named twice, once per citation, is one).
    const units = own.filter(item => item.unit && !item.unit.heading)
    const seen = new Set<string>()
    for (const item of units) if (!seen.has(item.unit!.spanId)) { seen.add(item.unit!.spanId); claims.push(claimOf(item)) }
    // No such unit: a heading words it, or the bare quote.
    if (!units.length) claims.push(claimOf(own.find(item => item.unit) ?? own[0]))
  }
  return claims.map((claim, index) => ({ ...claim, id: `c${index + 1}` }))
}

type DeckOutput = { settings: VideoInput }

/**
 * Make video from a Slides Artifact: narrates the deck exactly as it is, with its theme, Illustrations, Source figures and span ids.
 * Stages: reading the slides, the narration, the claim checks, the saved script, then (when configured) the recording, the render and the
 * saved video. No Source is read again and nothing is drawn: the Artifact's own citations are the claims. Without `audio` and `render`
 * the Job ends at the saved script (dev runs and script tests).
 */
export function createDeckVideoJobType(deps: DeckVideoDeps): JobType {
  if (deps.render && !deps.audio) throw new Error('Rendering the video needs the narration audio stage')
  return { type: 'deck-video', stages: [{
    name: 'deck', step: 'Reading the slides',
    run: async ctx => {
      const input = ctx.input as DeckVideoInput
      if (!Number.isInteger(input.lengthMinutes) || input.lengthMinutes < 1 || input.lengthMinutes > 60) throw new Error('Video length must be 1–60 minutes')
      if (!['Simple', 'Standard', 'Expert'].includes(input.teachingStyle)) throw new Error('Invalid Teaching style')
      const slides = deps.artifacts.getSlides(input.slidesArtifactId)
      if (slides.notebookId !== ctx.notebookId) throw new Error('This Slides Artifact is not in this Notebook')
      const claims = claimsFromDeck(slides.deck)
      if (!claims.length) throw new Error('The slides cite no Sources, so there is nothing to ground the video in.')
      const groundingEnabled = deps.groundingEnabled ?? deps.database.get("SELECT value FROM settings WHERE key = 'grounding.enabled'")?.value === '1'
      // The video's own settings: the Artifact's Sources, Focus and theme snapshot, and the video choices of this Job.
      const { sourceIds, focus, slideInstructions, snapshot } = slides.settings
      const settings: VideoInput = { sourceIds, ...(focus ? { focus } : {}), ...(slideInstructions ? { slideInstructions } : {}), snapshot,
        lengthMinutes: input.lengthMinutes, format: input.format, teachingStyle: input.teachingStyle, presenterVoiceId: input.presenterVoiceId, showCitations: input.showCitations, showLaser: input.showLaser }
      // The video's report says "checked" only when both the slides and this Job's own narration were: the narration follows the grounding setting now.
      const report = { ...slides.report, checked: groundingEnabled && slides.report.checked !== false }
      // One output holds what the narration stage reads as both the deck and the claims, and what the claim checks read as the ledger.
      return { json: { deck: slides.deck, report, claims, groundingEnabled, settings } }
    },
  }, createVideoNarrationStage(deps, 0, 0), createNarrationGroundingStage(deps, 0, 1),
  createVideoSaveStage(2, async ctx => (JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as DeckOutput).settings),
  ...(deps.audio ? [createNarrationAudioStage(deps.audio, 3)] : []),
  ...(deps.render ? [createVideoRenderStage(deps.render, 3, 4),
    ...(deps.render.artifacts ? [createSaveVideoStage(deps.render.artifacts, 3, 4, 5)] : [])] : [])] }
}
