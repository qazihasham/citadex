import { deckScene } from '../renderer/src/scene/deck-scene'
import type { Aspect, Bullet, Cue, SceneList, Slide, Timing } from '../renderer/src/scene/timeline'
import type { NarrationTiming } from '../main/video-audio'
import type { DeckSlide } from './deck'
import type { VideoScript } from './video'
import { videoTargets } from './video-targets'

/** Video clock rules, shared by the plan, its tests and the encoder. */
export const VIDEO_FPS = 30
/** The first slide shows alone for this long before the welcome sentence. */
export const VIDEO_LEAD_IN_SECONDS = 0.5
/** A new slide enters, then its first sentence starts this much later. */
export const VIDEO_SLIDE_PAUSE_SECONDS = 1
/** A slide with no narration, other than Sources, holds for this long. */
export const VIDEO_SILENT_SLIDE_SECONDS = 2
/** The Sources card holds for this long, then the video ends. */
export const VIDEO_SOURCES_HOLD_SECONDS = 4

export type VideoRenderSentence = { sentenceId: string; slideIndex: number; file: string; startSeconds: number; endSeconds: number }
export type VideoRenderPlan = {
  aspect: Aspect
  /** For createTimeline, on the final video clock. */
  scenes: SceneList
  timings: Timing[]
  /** Where each narration line goes on the final clock. */
  sentences: VideoRenderSentence[]
  /** Every deck slide, including silent ones. */
  slides: { slideIndex: number; enterSeconds: number }[]
  /** Rounded up to a whole frame. */
  durationSeconds: number
  frames: number
}

/** Targets drawn by the slide's heading, caption or whole code block are on screen from the slide's enter. */
const visibleOnEnter = new Set(['title', 'caption', 'code'])

/**
 * Lay the narrated deck on the final video clock: lead-in, pauses, holds, when each part appears and when each cue fires.
 * Pure: no window, no files. `narrationTimings` is the Job's `timings.json` (lines back to back from 0 s).
 */
export function videoRenderPlan(
  script: VideoScript,
  narrationTimings: NarrationTiming[],
  aspect: Aspect,
  showCitations: boolean = script.settings.showCitations,
  /** Off drops the laser dot; the ring, the highlighter, reveals and timings are unchanged. A script saved before the setting shows it. */
  showLaser: boolean = script.settings.showLaser ?? true,
): VideoRenderPlan {
  const deckSlides = script.deck.slides
  const lines = script.narration.flatMap(chapter => chapter.sentences.map(sentence => ({ slideIndex: chapter.slideIndex, sentence })))
  if (lines.length !== narrationTimings.length) {
    throw new Error(`Narration timings do not match the script: the script has ${lines.length} lines and the timings have ${narrationTimings.length}`)
  }
  lines.forEach((line, index) => {
    const timing = narrationTimings[index]
    if (timing.sentenceId !== line.sentence.id || timing.slideIndex !== line.slideIndex) {
      throw new Error(`Narration timings do not match the script: line ${index + 1} should be "${line.sentence.id}" on slide ${line.slideIndex}, but the timings have "${timing.sentenceId}" on slide ${timing.slideIndex}`)
    }
    if (!Number.isInteger(line.slideIndex) || line.slideIndex < 0 || line.slideIndex >= deckSlides.length || (index > 0 && line.slideIndex < lines[index - 1].slideIndex)) {
      throw new Error(`Narration timings do not match the script: line ${index + 1} ("${line.sentence.id}") is on slide ${line.slideIndex}, out of order or outside the deck`)
    }
  })
  const bySlide = new Map<number, { sentence: VideoScript['narration'][number]['sentences'][number]; timing: NarrationTiming }[]>()
  lines.forEach((line, index) => bySlide.set(line.slideIndex, [...bySlide.get(line.slideIndex) ?? [], { sentence: line.sentence, timing: narrationTimings[index] }]))

  const timings: Timing[] = []
  const sentences: VideoRenderSentence[] = []
  const slideEnters: VideoRenderPlan['slides'] = []
  const sceneSlides: Slide[] = []
  let clock = 0

  deckSlides.forEach((deckSlide, slideIndex) => {
    const spoken = bySlide.get(slideIndex) ?? []
    const enter = slideIndex === 0 ? 0 : clock
    const enterTiming: Timing = { index: timings.length, startSeconds: enter, endSeconds: enter }
    timings.push(enterTiming)
    slideEnters.push({ slideIndex, enterSeconds: enter })

    const sentenceIndexes: number[] = []
    const firstStart = enter + (slideIndex === 0 ? VIDEO_LEAD_IN_SECONDS : VIDEO_SLIDE_PAUSE_SECONDS)
    for (const line of spoken) {
      const offset = line.timing.startSeconds - spoken[0].timing.startSeconds
      const startSeconds = firstStart + offset
      const endSeconds = startSeconds + (line.timing.endSeconds - line.timing.startSeconds)
      sentenceIndexes.push(timings.length)
      timings.push({ index: timings.length, startSeconds, endSeconds })
      sentences.push({ sentenceId: line.sentence.id, slideIndex, file: line.timing.file, startSeconds, endSeconds })
    }
    const isSources = deckSlide.layout === 'Sources' || deckSlide.kind === 'Sources'
    clock = spoken.length ? sentences[sentences.length - 1].endSeconds : enter + (isSources ? VIDEO_SOURCES_HOLD_SECONDS : VIDEO_SILENT_SLIDE_SECONDS)
    enterTiming.endSeconds = spoken.length ? firstStart : clock

    sceneSlides.push(sceneSlide(deckSlide, slideIndex, enterTiming.index, spoken.map(line => line.sentence), sentenceIndexes, showLaser))
  })

  // Round up to a whole frame; the epsilon keeps an exact multiple of a frame from gaining one.
  const frames = Math.ceil(clock * VIDEO_FPS - 1e-9)
  return {
    aspect,
    scenes: { showCitations, showLaser, slides: sceneSlides },
    timings,
    sentences,
    slides: slideEnters,
    durationSeconds: frames / VIDEO_FPS,
    frames,
  }
}

function sceneSlide(
  deckSlide: DeckSlide,
  slideIndex: number,
  enterIndex: number,
  spoken: VideoScript['narration'][number]['sentences'],
  sentenceIndexes: number[],
  showLaser: boolean,
): Slide {
  // videoTargets saves span ids on the slide it is given; work on a copy so the script's deck is never changed.
  const copy: DeckSlide = { ...deckSlide, spanIds: { ...deckSlide.spanIds } }
  const targets = videoTargets(copy, slideIndex)
  const scene = deckScene(copy, slideIndex)
  const targetById = new Map(targets.map(target => [target.spanId, target]))
  // Named at the first sentence that lists it; never named, at the slide's last sentence; no sentences, on enter.
  const revealAt = (spanId: string): number => {
    if (!spoken.length) return enterIndex
    const ordinal = spoken.findIndex(sentence => sentence.revealSpanIds.includes(spanId))
    return sentenceIndexes[ordinal >= 0 ? ordinal : spoken.length - 1]
  }
  const bullets: Bullet[] = scene.bullets.map(bullet => ({ ...bullet, at: revealAt(bullet.spanId ?? bullet.id ?? '') }))
  const cues: Cue[] = []
  const codeLayout = copy.layout === 'Code'
  const sourcePage = copy.layout === 'SourcePage'
  spoken.forEach((sentence, ordinal) => {
    const at = sentenceIndexes[ordinal]
    const seen = new Set<string>()
    const once = (key: string, cue: Cue) => { if (!seen.has(key)) { seen.add(key); cues.push(cue) } }
    for (const cue of sentence.cues) {
      const target = targetById.get(cue.spanId)
      if (!target) continue
      if (codeLayout && target.kind === 'code') {
        const range = cue.lineRange ?? target.lineRange
        const lineRange: [number, number] | undefined = range ? [range.start, range.end] : undefined
        const key = `${lineRange?.join('-') ?? 'all'}`
        if (cue.type === 'highlight') { if (lineRange) once(`highlight:${key}`, { at, type: 'highlight', target: 'code', lineRange }) }
        // The code pointer draws the laser and the ring together, so either cue gives one pointer for the range.
        // With the laser off the cue stays for the ring: the scene's `showLaser` hides only the dot.
        else once(`point:${key}`, { at, type: 'laser', target: 'code', ...(lineRange ? { lineRange } : {}) })
      } else if (cue.type === 'highlight' && sourcePage) {
        // A Source page's highlighter marks the real line it sits on, whole.
        once(`highlight:${cue.spanId}`, { at, type: 'highlight', target: 'span', spanId: cue.spanId })
      } else if (cue.type === 'highlight') {
        const bullet = bullets.find(item => (item.spanId ?? item.id) === cue.spanId)
        if (bullet && cue.phrase && bullet.text.includes(cue.phrase)) { bullet.highlight = cue.phrase; bullet.highlightAt = at }
      } else if (cue.type !== 'laser' || showLaser) once(`${cue.type}:${cue.spanId}`, { at, type: cue.type, target: 'span', spanId: cue.spanId })
    }
  })
  // A Source page shows whole from its enter time; its text spans are only targets for cues.
  const parts = sourcePage ? [] : targets
    .filter(target => !target.kind.startsWith('bullets') && !visibleOnEnter.has(target.kind.split('.')[0]))
    .map(target => ({ spanId: target.spanId, at: revealAt(target.spanId) }))
  return { ...scene, enterAt: enterIndex, bullets, cues, parts }
}
