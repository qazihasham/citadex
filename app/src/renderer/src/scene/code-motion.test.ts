// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { createTimeline, type SceneList } from './timeline'
import { renderDeckPage, renderSceneState } from './renderer'
import type { Deck, LayoutDeckSlide } from '../../../shared/deck'

afterEach(() => document.body.replaceChildren())

const layout: LayoutDeckSlide = { layout: 'Code', title: 'Source code', code: 'first\nsecond\n…\nfourth\nfifth', language: 'unknown', lineNumbers: [10, 11, '…', 20, 21], credit: 'Source · 4', bullets: [], citations: [], notes: '' }
const timings = [0, 1, 2, 3, 4].map(index => ({ index, startSeconds: index, endSeconds: index + 1 }))
const scenes: SceneList = { slides: [{ id: 'code', title: layout.title, enterAt: 0, bullets: [], layoutData: layout, cues: [
  { at: 1, type: 'highlight', target: 'code', lineRange: [10, 11] },
  { at: 2, type: 'highlight', target: 'code', lineRange: [20, 21] },
  { at: 3, type: 'highlight', target: 'code', lineRange: null },
] }] }

it('highlights one original line range at a time, supports clearing, seeking and token duration overrides', () => {
  const timeline = createTimeline(scenes, timings, 'landscape', 'crossfade')
  expect(timeline.stateAt(0.9).codeHighlight).toBeNull()
  expect(timeline.stateAt(1).codeHighlight).toEqual({ lineRange: [10, 11], progress: 0 })
  expect(timeline.stateAt(1.2).codeHighlight?.progress).toBeCloseTo(0.5)
  expect(timeline.stateAt(2.5).codeHighlight).toEqual({ lineRange: [20, 21], progress: 1 })
  expect(timeline.stateAt(3).codeHighlight).toBeNull()
  expect(timeline.stateAt(1.5).codeHighlight).toEqual({ lineRange: [10, 11], progress: 1 })
  expect(createTimeline(scenes, timings, 'portrait', 'crossfade', { highlightSeconds: 0.8 }).stateAt(1.4).codeHighlight?.progress).toBeCloseTo(0.5)
})

it.each(['landscape', 'portrait'] as const)('draws a single band behind the explained original range in %s and none on stills', aspect => {
  const timeline = createTimeline(scenes, timings, aspect, 'crossfade')
  const host = document.createElement('div')
  document.body.append(host)
  renderSceneState(host, timeline.stateAt(2.2), { id: 'paper', tokens: {} })
  const bands = host.querySelectorAll<HTMLElement>('.scene-code-highlight')
  expect(bands).toHaveLength(1)
  expect(bands[0].style.top).toBe('60%')
  expect(bands[0].style.height).toBe('40%')
  expect(bands[0].style.clipPath).not.toBe('inset(0 50% 0 0)')
  expect(getComputedStyle(bands[0]).backgroundColor).toBe('rgba(255, 214, 64, 0.45)')
  const deck: Deck = { id: 'code', title: 'Code', slides: [layout], style: {}, theme: { id: 'paper', tokens: {} } }
  expect(renderDeckPage(deck, 0, { aspect }).querySelector('.scene-code-highlight')).toBeNull()
  renderSceneState(host, timeline.stateAt(0.5), deck.theme)
  expect(host.querySelector('.scene-code-highlight')).toBeNull()
})

it('lets the laser and emphasis ring target the whole block or an original line range', () => {
  const timeline = createTimeline({ slides: [{ ...scenes.slides[0], cues: [
    { at: 0, type: 'laser', target: 'code' },
    { at: 2, type: 'laser', target: 'code', lineRange: [20, 21] },
  ] }] }, timings, 'landscape', 'crossfade')
  expect(timeline.stateAt(0.5).laser).toMatchObject({ target: 'code', box: [0, 0, 1, 1], point: [0.5, 0.5] })
  const state = timeline.stateAt(2.8)
  expect(state.laser).toMatchObject({ target: 'code', box: [0, 0.6, 1, 0.4], point: [0.5, 0.8] })
  const host = document.createElement('div')
  document.body.append(host)
  renderSceneState(host, state, { id: 'paper', tokens: {} })
  expect(host.querySelector('.scene-code-laser')).toBeTruthy()
  expect(host.querySelector('.scene-code-emphasis')).toBeTruthy()
})

it('draws the code ring but no laser dot or halo when the laser pointer is off', () => {
  const list: SceneList = { showLaser: false, slides: [{ ...scenes.slides[0], cues: [{ at: 2, type: 'laser', target: 'code', lineRange: [20, 21] }] }] }
  const state = createTimeline(list, timings, 'landscape', 'crossfade').stateAt(2.8)
  const host = document.createElement('div')
  document.body.append(host)
  renderSceneState(host, state, { id: 'paper', tokens: {} })
  expect(host.querySelector('.scene-code-laser, .scene-code-laser-halo')).toBeNull()
  expect(host.querySelector('.scene-code-emphasis')).toBeTruthy()
})
