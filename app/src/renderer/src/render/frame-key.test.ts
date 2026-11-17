// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import type { DeckSlide } from '../../../shared/deck'
import { deckScene } from '../scene/deck-scene'
import { renderSceneState } from '../scene/renderer'
import { createTimeline, type SceneList } from '../scene/timeline'
import { createFrameMemory } from './frame-key'

afterEach(() => document.body.replaceChildren())

const theme = { id: 'paper', tokens: { 'at-laser-size': '24px', 'at-emphasis-size': '96px', 'at-emphasis-clearance': '8px', 'at-stroke': '6px', 'at-text-caption': '20px', 'at-leading-body': '1.5', 'at-gap-bullet': '10px' } }
const page = (number: number): DeckSlide => ({ layout: 'SourcePage', title: `Page ${number}`, pageNumber: number, image: `page-${number}.png`, width: 1440, height: 1080, imageOnly: false,
  bullets: [], notes: '', citations: [], spans: [{ id: `page-${number}-span-1`, text: 'Fifteen percent', box: { x: 360, y: 270, width: 360, height: 108 } }] })
// Two seconds of rest, a laser and a ring at 3 s, then the second page entering at 8 s.
const timings = [0, 3, 8].map((startSeconds, index) => ({ index, startSeconds, endSeconds: startSeconds + 1 }))
const list: SceneList = { showCitations: true, slides: [
  { ...deckScene(page(1), 0), enterAt: 0, cues: [{ at: 1, type: 'laser', target: 'span', spanId: 'page-1-span-1' }, { at: 1, type: 'emphasis', target: 'span', spanId: 'page-1-span-1' }] },
  { ...deckScene(page(2), 1), enterAt: 2, cues: [] },
] }
const timeline = createTimeline(list, timings, 'landscape', 'push')
const FPS = 30

it('is changed for the first frame, while a mark is moving and while a slide enters, and unchanged while the page is at rest', () => {
  const memory = createFrameMemory()
  const changed: boolean[] = []
  for (let frame = 0; frame < 14 * FPS; frame++) changed.push(memory.changed(timeline.stateAt(frame / FPS)))
  expect(changed[0]).toBe(true)
  // Rest before the cue (0–3 s) and the long hold after the mark has faded (about 4.5–8 s) repeat the previous frame.
  expect(changed.slice(1, 3 * FPS).every(value => !value)).toBe(true)
  expect(changed.slice(3 * FPS, 4 * FPS).some(value => value)).toBe(true)
  expect(changed.slice(6 * FPS, 8 * FPS).every(value => !value)).toBe(true)
  expect(changed.slice(8 * FPS, 9 * FPS).some(value => value)).toBe(true)
  expect(changed.slice(11 * FPS).every(value => !value)).toBe(true)
  // Most of a video at rest is not drawn again.
  expect(changed.filter(Boolean).length).toBeLessThan(changed.length / 3)
})

it('only ever calls a frame unchanged when it really draws the same page', () => {
  const memory = createFrameMemory()
  const host = document.createElement('div')
  document.body.append(host)
  let previous = ''
  for (let frame = 0; frame < 14 * FPS; frame++) {
    const state = timeline.stateAt(frame / FPS)
    const unchanged = !memory.changed(state)
    renderSceneState(host, state, theme)
    if (unchanged) expect(host.innerHTML).toBe(previous)
    previous = host.innerHTML
  }
})

it('a different slide, a different mark or a different citation setting is a different frame', () => {
  const memory = createFrameMemory()
  const base = timeline.stateAt(0.5)
  expect(memory.changed(base)).toBe(true)
  expect(memory.changed({ ...base, time: 0.9 })).toBe(false)
  expect(memory.changed({ ...base, showCitations: false })).toBe(true)
  expect(memory.changed({ ...base, showCitations: false })).toBe(false)
  expect(memory.changed(timeline.stateAt(9))).toBe(true)
})
