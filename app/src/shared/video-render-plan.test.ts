import { describe, expect, test } from 'vitest'
import { createTimeline } from '../renderer/src/scene/timeline'
import type { Deck, DeckSlide } from './deck'
import type { VideoCue, VideoScript, VideoSentence } from './video'
import type { NarrationTiming } from '../main/video-audio'
import {
  VIDEO_FPS, VIDEO_LEAD_IN_SECONDS, VIDEO_SILENT_SLIDE_SECONDS, VIDEO_SLIDE_PAUSE_SECONDS, VIDEO_SOURCES_HOLD_SECONDS,
  videoRenderPlan,
} from './video-render-plan'

const base = { notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }] }
const bullet = (id: string, text: string) => ({ id, text, citationMarkers: ['1'], subBullets: [] })
const sentence = (id: string, text: string, revealSpanIds: string[], cues: VideoCue[] = []): VideoSentence =>
  ({ id, kind: 'factual', text, citations: [], cues, revealSpanIds })

// Slide 0 Title (welcome), 1 Bullets (two sentences, three bullets), 2 Cards (silent), 3 Statement, 4 Code, 5 Sources.
const slides: DeckSlide[] = [
  { ...base, layout: 'Title', title: 'Trial', bullets: [], subtitle: 'Methods' },
  { ...base, layout: 'Bullets', title: 'Findings', bullets: [bullet('b1', 'First finding'), bullet('b2', 'Second finding'), bullet('b3', 'Never named')] },
  { ...base, layout: 'Cards', title: 'Cards', bullets: [], cards: [{ heading: 'Rate', text: 'Fifteen' }, { heading: 'Trial', text: 'Seven days' }] },
  { ...base, layout: 'Statement', title: 'Claim', bullets: [], statement: 'It worked' },
  { ...base, layout: 'Code', title: 'Code', bullets: [], code: 'read()\ntrain()\nreturn result', language: 'python', lineNumbers: [3, 4, 5], credit: 'Trial · 2',
    notes: 'Lines 3–4: Read and train.' },
  { ...base, layout: 'Sources', title: 'Sources', bullets: [bullet('src1', 'Trial paper')] },
]

function makeScript(overrides: { showCitations?: boolean } = {}): VideoScript {
  const deck: Deck = { id: 'd', title: 'Deck', theme: { id: 'paper', tokens: {} }, style: {}, slides: structuredClone(slides) }
  const narration = [
    { slideIndex: 0, sentences: [sentence('welcome', 'Welcome.', ['slide-0-title'])] },
    { slideIndex: 1, sentences: [
      sentence('s1', 'One.', ['b1'], [{ type: 'laser', spanId: 'b1' }]),
      sentence('s2', 'Two.', ['b2'], [{ type: 'emphasis', spanId: 'b2' }, { type: 'highlight', spanId: 'b2', phrase: 'Second' }]),
    ] },
    { slideIndex: 3, sentences: [sentence('st', 'Claim.', ['slide-3-statement'], [{ type: 'laser', spanId: 'slide-3-statement' }, { type: 'emphasis', spanId: 'slide-3-statement' }])] },
    { slideIndex: 4, sentences: [sentence('code1', 'Code.', ['slide-4-code'], [
      { type: 'laser', spanId: 'slide-4-code-3-4', lineRange: { start: 3, end: 4 } },
      { type: 'emphasis', spanId: 'slide-4-code-3-4', lineRange: { start: 3, end: 4 } },
      { type: 'highlight', spanId: 'slide-4-code-3-4', lineRange: { start: 3, end: 4 } },
    ])] },
  ]
  return { deck, narration, chapters: [], wordCount: 0, estimatedMinutes: 0, report: { units: [], cuts: [], passedAfterRepair: [] },
    settings: { showCitations: overrides.showCitations ?? true } as VideoScript['settings'] }
}

// Lines play back to back from 0 s, as timings.json has them.
const lineSeconds = [['welcome', 0, 2], ['s1', 1, 3], ['s2', 1, 2], ['st', 3, 2], ['code1', 4, 1.5]] as const
function makeTimings(extra = 0): NarrationTiming[] {
  let clock = 0
  return lineSeconds.map(([sentenceId, slideIndex, seconds], index) => {
    const timing = { slideIndex, sentenceId, file: `${sentenceId}.wav`, startSeconds: clock, endSeconds: clock + seconds + (index === lineSeconds.length - 1 ? extra : 0) }
    clock = timing.endSeconds
    return timing
  })
}

describe('clock', () => {
  const plan = videoRenderPlan(makeScript(), makeTimings(), 'landscape')

  test('exports the shared constants', () => {
    expect([VIDEO_FPS, VIDEO_LEAD_IN_SECONDS, VIDEO_SLIDE_PAUSE_SECONDS, VIDEO_SILENT_SLIDE_SECONDS, VIDEO_SOURCES_HOLD_SECONDS]).toEqual([30, 0.5, 1, 2, 4])
  })

  test('starts with a lead-in, pauses one second at each slide change and keeps the lines back to back', () => {
    expect(plan.sentences).toEqual([
      { sentenceId: 'welcome', slideIndex: 0, file: 'welcome.wav', startSeconds: 0.5, endSeconds: 2.5 },
      { sentenceId: 's1', slideIndex: 1, file: 's1.wav', startSeconds: 3.5, endSeconds: 6.5 },
      { sentenceId: 's2', slideIndex: 1, file: 's2.wav', startSeconds: 6.5, endSeconds: 8.5 },
      { sentenceId: 'st', slideIndex: 3, file: 'st.wav', startSeconds: 11.5, endSeconds: 13.5 },
      { sentenceId: 'code1', slideIndex: 4, file: 'code1.wav', startSeconds: 14.5, endSeconds: 16 },
    ])
    expect(plan.slides.map(slide => slide.slideIndex)).toEqual([0, 1, 2, 3, 4, 5])
  })

  test('enters a slide when the previous slide has finished, holds a silent slide 2 s and the Sources card 4 s', () => {
    expect(plan.slides.map(slide => slide.enterSeconds)).toEqual([0, 2.5, 8.5, 10.5, 13.5, 16])
    expect(plan.durationSeconds).toBe(20)
    expect(plan.frames).toBe(600)
    for (const line of plan.sentences) expect(line.startSeconds).toBeGreaterThanOrEqual(plan.slides[line.slideIndex].enterSeconds + 0.5)
  })

  test('rounds the duration up to a whole frame', () => {
    const odd = videoRenderPlan(makeScript(), makeTimings(0.01), 'landscape')
    expect(odd.frames).toBe(601)
    expect(odd.durationSeconds).toBeCloseTo(601 / 30, 10)
    expect(odd.durationSeconds * VIDEO_FPS).toBeCloseTo(odd.frames, 8)
    const exact = videoRenderPlan(makeScript(), makeTimings(), 'portrait')
    expect(exact.frames).toBe(600)
  })

  test('gives the scene list and timings on the same clock', () => {
    const timeline = createTimeline(plan.scenes, plan.timings, 'landscape', 'push')
    expect(plan.scenes.slides).toHaveLength(6)
    for (const [index, slide] of plan.slides.entries()) {
      expect(timeline.stateAt(slide.enterSeconds + 0.001).slide?.id).toBe(plan.scenes.slides[index].id)
      expect(timeline.stateAt(slide.enterSeconds - 0.001).slide?.id).toBe(plan.scenes.slides[Math.max(0, index - 1)].id)
    }
  })

  test('does not change the deck it is given', () => {
    const script = makeScript()
    const before = structuredClone(script.deck)
    videoRenderPlan(script, makeTimings(), 'landscape')
    expect(script.deck).toEqual(before)
  })
})

describe('silent slides', () => {
  const plan = videoRenderPlan(makeScript(), makeTimings(), 'landscape')
  const timeline = createTimeline(plan.scenes, plan.timings, 'landscape', 'push')

  test('show every part on enter for the silent Cards slide', () => {
    expect(timeline.stateAt(8.6).slide?.id).toBe('page-2')
    expect(timeline.stateAt(8.5).parts?.every(part => part.progress === 0)).toBe(true)
    expect(timeline.stateAt(9).parts).toHaveLength(2)
    expect(timeline.stateAt(9).parts?.every(part => part.progress === 1)).toBe(true)
    expect(timeline.stateAt(10.49).slide?.id).toBe('page-2')
  })

  test('show every Sources bullet on enter and hold the card to the end', () => {
    expect(timeline.stateAt(15.99).slide?.id).toBe('page-4')
    expect(timeline.stateAt(16.5).slide?.id).toBe('page-5')
    expect(timeline.stateAt(16.5).bullets.map(item => item.text)).toEqual(['Trial paper'])
    expect(timeline.stateAt(19.99).slide?.id).toBe('page-5')
  })
})

describe('reveals', () => {
  const plan = videoRenderPlan(makeScript(), makeTimings(), 'landscape')
  const timeline = createTimeline(plan.scenes, plan.timings, 'landscape', 'push')

  test('reveals a bullet at the sentence that names it, and a never-named bullet at the last sentence', () => {
    expect(timeline.stateAt(3.49).bullets).toEqual([])
    expect(timeline.stateAt(3.5).bullets.map(item => item.text)).toEqual(['First finding'])
    expect(timeline.stateAt(6.49).bullets.map(item => item.text)).toEqual(['First finding'])
    expect(timeline.stateAt(6.5).bullets.map(item => item.text)).toEqual(['First finding', 'Second finding', 'Never named'])
  })

  test('reveals a layout Target at the sentence that names it', () => {
    expect(timeline.stateAt(11.49).parts).toEqual([{ spanId: 'slide-3-statement', progress: 0 }])
    expect(timeline.stateAt(11.5 + 0.28).parts?.[0].progress).toBeCloseTo(1)
  })

  test('shows the slide heading and title on enter, not as a revealed part', () => {
    expect(plan.scenes.slides[0].parts).toEqual([])
    expect(plan.scenes.slides[0].title).toBe('Trial')
    expect(plan.scenes.slides[4].parts).toEqual([])
  })

  test('reveals the Targets of a slide whose sentences never name them at its last sentence', () => {
    const script = makeScript()
    script.narration[2].sentences[0].revealSpanIds = []
    const quiet = videoRenderPlan(script, makeTimings(), 'landscape')
    const parts = quiet.scenes.slides[3].parts!
    expect(parts).toHaveLength(1)
    expect(quiet.timings.find(timing => timing.index === parts[0].at)?.startSeconds).toBe(11.5)
  })
})

describe('cues', () => {
  const plan = videoRenderPlan(makeScript(), makeTimings(), 'landscape')
  const timeline = createTimeline(plan.scenes, plan.timings, 'landscape', 'push')
  const startOf = (at: number) => plan.timings.find(timing => timing.index === at)!.startSeconds

  test('lands a laser on its text span at the sentence start, and a ring at the next sentence start', () => {
    expect(timeline.stateAt(3.49).spanPointers).toEqual([])
    expect(timeline.stateAt(3.5).spanPointers).toEqual([expect.objectContaining({ spanId: 'b1', type: 'laser', progress: 0 })])
    expect(timeline.stateAt(6.5).spanPointers).toEqual([expect.objectContaining({ spanId: 'b2', type: 'emphasis' })])
    expect(timeline.stateAt(8.4).spanPointers).toEqual([])
  })

  test('draws a laser and ring together when a sentence cues both on one span', () => {
    expect(timeline.stateAt(11.5).spanPointers?.map(pointer => pointer.type).sort()).toEqual(['emphasis', 'laser'])
  })

  test('sweeps a highlighter phrase on a bullet from the sentence that cues it', () => {
    const slide = plan.scenes.slides[1]
    expect(slide.bullets[1]).toMatchObject({ text: 'Second finding', highlight: 'Second' })
    expect(startOf(slide.bullets[1].highlightAt!)).toBe(6.5)
    expect(slide.bullets[0].highlight).toBeUndefined()
  })

  test('sends Code line-range cues through the code cue path at the sentence start, with one pointer per range', () => {
    const cues = plan.scenes.slides[4].cues
    expect(cues).toHaveLength(2)
    const laser = cues.find(cue => cue.type === 'laser')!
    expect(laser).toMatchObject({ type: 'laser', target: 'code', lineRange: [3, 4] })
    expect(startOf(laser.at)).toBe(14.5)
    const highlight = cues.find(cue => cue.type === 'highlight')!
    expect(highlight).toMatchObject({ target: 'code', lineRange: [3, 4] })
    expect(startOf(highlight.at)).toBe(14.5)
    expect(timeline.stateAt(15).codeHighlight?.lineRange).toEqual([3, 4])
    expect(timeline.stateAt(15).laser).toMatchObject({ target: 'code' })
  })
})

describe('validation and settings', () => {
  test('throws when the timings do not match the script', () => {
    const timings = makeTimings()
    expect(() => videoRenderPlan(makeScript(), timings.slice(0, -1), 'landscape')).toThrow(/timings/i)
    expect(() => videoRenderPlan(makeScript(), [...timings, { ...timings[0], sentenceId: 'extra' }], 'landscape')).toThrow(/timings/i)
    expect(() => videoRenderPlan(makeScript(), timings.map((timing, index) => index === 1 ? { ...timing, sentenceId: 'other' } : timing), 'landscape')).toThrow(/s1|other/)
    expect(() => videoRenderPlan(makeScript(), [timings[1], timings[0], ...timings.slice(2)], 'landscape')).toThrow(/timings/i)
    expect(() => videoRenderPlan(makeScript(), timings.map((timing, index) => index === 2 ? { ...timing, slideIndex: 3 } : timing), 'landscape')).toThrow(/timings/i)
  })

  test('carries showCitations from the script or the argument into the scene', () => {
    const on = videoRenderPlan(makeScript({ showCitations: true }), makeTimings(), 'landscape')
    const off = videoRenderPlan(makeScript({ showCitations: true }), makeTimings(), 'landscape', false)
    expect(on.scenes.showCitations).toBe(true)
    expect(off.scenes.showCitations).toBe(false)
    expect(videoRenderPlan(makeScript({ showCitations: false }), makeTimings(), 'portrait').scenes.showCitations).toBe(false)
    expect(createTimeline(off.scenes, off.timings, 'landscape', 'push').stateAt(1).showCitations).toBe(false)
  })

  test('shows the laser unless the script or the argument turns it off, and old scripts without the setting show it', () => {
    const withLaser = (showLaser?: boolean) => { const script = makeScript(); (script.settings as { showLaser?: boolean }).showLaser = showLaser; return script }
    expect(videoRenderPlan(makeScript(), makeTimings(), 'landscape').scenes.showLaser).toBe(true)
    expect(videoRenderPlan(withLaser(true), makeTimings(), 'landscape').scenes.showLaser).toBe(true)
    expect(videoRenderPlan(withLaser(false), makeTimings(), 'portrait').scenes.showLaser).toBe(false)
    expect(videoRenderPlan(withLaser(false), makeTimings(), 'portrait', true, true).scenes.showLaser).toBe(true)
    expect(videoRenderPlan(withLaser(true), makeTimings(), 'landscape', true, false).scenes.showLaser).toBe(false)
  })

  test('with the laser off drops only the laser cues: ring, highlighter, reveals and timings stay', () => {
    const on = videoRenderPlan(makeScript(), makeTimings(), 'landscape')
    const off = videoRenderPlan(makeScript(), makeTimings(), 'landscape', true, false)
    const kinds = (plan: typeof on) => plan.scenes.slides.map(slide => slide.cues.map(cue => `${cue.type}:${cue.target}`))
    expect(kinds(on)[1]).toEqual(['laser:span', 'emphasis:span'])
    expect(kinds(off)[1]).toEqual(['emphasis:span'])
    expect(kinds(on)[3]).toEqual(['laser:span', 'emphasis:span'])
    expect(kinds(off)[3]).toEqual(['emphasis:span'])
    // The Code pointer is one cue that draws the dot and the ring together: it stays so the ring does, and the scene hides the dot.
    expect(kinds(off)[4]).toEqual(kinds(on)[4])
    expect(off.scenes.slides[1].bullets).toEqual(on.scenes.slides[1].bullets)
    expect(off.scenes.slides.map(slide => slide.parts)).toEqual(on.scenes.slides.map(slide => slide.parts))
    expect(off.timings).toEqual(on.timings)
    expect(off.sentences).toEqual(on.sentences)
    expect(off.frames).toBe(on.frames)
    const timeline = createTimeline(off.scenes, off.timings, 'landscape', 'push')
    expect(timeline.stateAt(3.5).spanPointers).toEqual([])
    expect(timeline.stateAt(11.5).spanPointers?.map(pointer => pointer.type)).toEqual(['emphasis'])
    expect(timeline.stateAt(15).showLaser).toBe(false)
    expect(timeline.stateAt(15).laser).toMatchObject({ target: 'code' })
    expect(createTimeline(on.scenes, on.timings, 'landscape', 'push').stateAt(15).showLaser).toBe(true)
  })

  test('keeps the deck slides, so citations and credits are not removed from the data', () => {
    const off = videoRenderPlan(makeScript(), makeTimings(), 'landscape', false)
    expect(off.scenes.slides[1].bullets[0].citationMarkers).toEqual(['1'])
    expect(off.scenes.slides[1].citations).toHaveLength(1)
  })
})

describe('Source pages (Slides to video)', () => {
  const page = (n: number, imageOnly: boolean): DeckSlide => ({
    layout: 'SourcePage', title: `Study · page ${n}`, pageNumber: n, image: `C:/pages/page-${n}.png`, width: 1440, height: 1080, imageOnly, bullets: [], notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }],
    spans: imageOnly ? [] : [{ id: `page-${n}-span-1`, text: 'Fifteen percent', box: { x: 10, y: 10, width: 100, height: 20 } }, { id: `page-${n}-span-2`, text: 'Seven days', box: { x: 10, y: 50, width: 100, height: 20 } }],
  })
  const sourceScript = (): VideoScript => {
    const deck: Deck = { id: 'd', title: 'Deck', theme: { id: 'paper', tokens: {} }, style: {},
      slides: [page(1, false), page(2, true), { ...base, layout: 'Sources', title: 'Sources', bullets: [bullet('src1', 'Trial paper')] }] }
    const narration = [
      { slideIndex: 0, sentences: [
        sentence('p1a', 'Fifteen percent.', [], [{ type: 'laser', spanId: 'page-1-span-1' }, { type: 'emphasis', spanId: 'page-1-span-1' }]),
        sentence('p1b', 'Seven days.', [], [{ type: 'highlight', spanId: 'page-1-span-2', phrase: 'Seven' }, { type: 'laser', spanId: 'missing' }]),
      ] },
      { slideIndex: 1, sentences: [sentence('p2', 'A figure.', [])] },
    ]
    return { deck, narration, chapters: [], wordCount: 0, estimatedMinutes: 0, report: { units: [], cuts: [], passedAfterRepair: [] }, settings: { showCitations: true } as VideoScript['settings'] }
  }
  const timings: NarrationTiming[] = [['p1a', 0, 2], ['p1b', 0, 2], ['p2', 1, 2]].map(([sentenceId, slideIndex, seconds], index) =>
    ({ slideIndex: slideIndex as number, sentenceId: sentenceId as string, file: `${sentenceId}.wav`, startSeconds: index * 2, endSeconds: index * 2 + (seconds as number) }))
  const plan = videoRenderPlan(sourceScript(), timings, 'landscape')
  const timeline = createTimeline(plan.scenes, plan.timings, 'landscape', 'push')

  test('puts one SourcePage scene per page, then the Sources slide last', () => {
    expect(plan.scenes.slides.map(slide => slide.layoutData?.layout)).toEqual(['SourcePage', 'SourcePage', 'Sources'])
    expect(plan.scenes.slides.at(-1)?.bullets.map(item => item.text)).toEqual(['Trial paper'])
    expect(plan.slides.map(slide => slide.slideIndex)).toEqual([0, 1, 2])
  })

  test('shows a page whole from its enter time, with no reveal parts and no bullets', () => {
    expect(plan.scenes.slides[0].parts).toEqual([])
    expect(plan.scenes.slides[0].bullets).toEqual([])
    expect(plan.scenes.slides[1].parts).toEqual([])
  })

  test('sends laser, ring and highlighter cues to the span, dropping a span the page does not have', () => {
    const cues = plan.scenes.slides[0].cues
    expect(cues.map(cue => [cue.type, (cue as { spanId: string }).spanId, cue.target])).toEqual([
      ['laser', 'page-1-span-1', 'span'], ['emphasis', 'page-1-span-1', 'span'], ['highlight', 'page-1-span-2', 'span'],
    ])
    // Sentence p1a starts 0.5 s after the first page enters; p1b follows it.
    expect(timeline.stateAt(1).spanPointers?.map(pointer => pointer.type).sort()).toEqual(['emphasis', 'laser'])
    expect(timeline.stateAt(3).spanPointers).toEqual([expect.objectContaining({ spanId: 'page-1-span-2', type: 'highlight' })])
  })

  test('keeps the page image on the scene, and leaves the script deck untouched', () => {
    expect((plan.scenes.slides[0].layoutData as { image: string }).image).toBe('C:/pages/page-1.png')
    const script = sourceScript()
    const before = structuredClone(script.deck)
    videoRenderPlan(script, timings, 'portrait')
    expect(script.deck).toEqual(before)
  })
})
