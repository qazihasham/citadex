// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import type { DeckSlide } from '../../../shared/deck'
import { deckScene } from './deck-scene'
import { renderSceneState } from './renderer'
import { createTimeline, type Cue, type SceneList } from './timeline'

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren() })

const theme = { id: 'paper', tokens: { 'at-laser-size': '24px', 'at-emphasis-size': '96px', 'at-emphasis-clearance': '8px', 'at-stroke': '6px' } }
const timings = [0, 1, 2].map(index => ({ index, startSeconds: index, endSeconds: index + 1 }))
const cards: DeckSlide = { layout: 'Cards', title: 'Evidence', bullets: [], notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }],
  cards: [{ heading: 'Rate', text: 'Fifteen percent' }, { heading: 'Trial', text: 'Seven days' }],
  spanIds: { 'cards.0': 'card-rate', 'cards.1': 'card-trial' }, fieldCitationMarkers: { 'cards.0.text': ['1'] } }

function sceneList(slide: DeckSlide, cues: Cue[], extra: Partial<SceneList> = {}, parts?: SceneList['slides'][number]['parts']): SceneList {
  return { slides: [{ ...deckScene(slide, 0), cues, parts }], ...extra }
}

function stubBox(spanId: string, box: { x: number; y: number; width: number; height: number }) {
  const original = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.spanId === spanId) return { ...box, left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height, toJSON: () => box } as DOMRect
    return original.call(this)
  })
}

it('draws the laser and the ring at the box of the cued text span, and fades them with the cue', () => {
  stubBox('card-trial', { x: 600, y: 300, width: 400, height: 120 })
  const timeline = createTimeline(sceneList(cards, [
    { at: 1, type: 'laser', target: 'span', spanId: 'card-trial' },
    { at: 1, type: 'emphasis', target: 'span', spanId: 'card-trial' },
  ]), timings, 'landscape', 'crossfade')
  const host = document.createElement('div')
  document.body.append(host)

  renderSceneState(host, timeline.stateAt(0.5), theme)
  expect(host.querySelector('.scene-code-pointer')).toBeNull()

  renderSceneState(host, timeline.stateAt(1.5), theme)
  const dot = host.querySelector('circle.scene-code-laser')!
  expect(dot.getAttribute('cx')).toBe('800')
  expect(dot.getAttribute('cy')).toBe('360')
  expect(dot.getAttribute('opacity')).toBe('1')
  expect(host.querySelector('circle.scene-code-laser-halo')?.getAttribute('cx')).toBe('800')
  const ring = host.querySelector('ellipse.scene-code-emphasis')!
  expect(Number(ring.getAttribute('cx'))).toBeCloseTo(800)
  expect(Number(ring.getAttribute('cy'))).toBeCloseTo(360)
  expect(Number(ring.getAttribute('rx'))).toBeGreaterThan(200)
  expect(ring.getAttribute('stroke-dashoffset')).toBe('0')
  expect(ring.getAttribute('opacity')).toBe('1')

  // Fading out: half faded at the middle of the shared fade.
  renderSceneState(host, timeline.stateAt(1 + 0.26 + 0.9 + 0.09), theme)
  expect(Number(host.querySelector('ellipse.scene-code-emphasis')!.getAttribute('opacity'))).toBeCloseTo(0.5)
  renderSceneState(host, timeline.stateAt(1 + 0.26 + 0.9 + 0.2), theme)
  expect(host.querySelector('.scene-code-pointer')).toBeNull()
})

it('draws only the laser, or only the ring, when a sentence cues one of them', () => {
  stubBox('card-rate', { x: 100, y: 200, width: 300, height: 100 })
  const host = document.createElement('div')
  document.body.append(host)
  const only = (type: 'laser' | 'emphasis') => {
    const timeline = createTimeline(sceneList(cards, [{ at: 1, type, target: 'span', spanId: 'card-rate' }]), timings, 'landscape', 'crossfade')
    renderSceneState(host, timeline.stateAt(1.5), theme)
    return { dot: host.querySelectorAll('circle.scene-code-laser').length, ring: host.querySelectorAll('ellipse.scene-code-emphasis').length }
  }
  expect(only('laser')).toEqual({ dot: 1, ring: 0 })
  expect(only('emphasis')).toEqual({ dot: 0, ring: 1 })
})

it('skips a span cue whose text is not on the slide', () => {
  const timeline = createTimeline(sceneList(cards, [{ at: 1, type: 'laser', target: 'span', spanId: 'missing' }]), timings, 'landscape', 'crossfade')
  const host = document.createElement('div')
  document.body.append(host)
  renderSceneState(host, timeline.stateAt(1.5), theme)
  expect(host.querySelector('.scene-code-pointer')).toBeNull()
})

it('hides citation markers on slide text when citations are off, keeping the Sources slide and the code credit', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const bullets: DeckSlide = { layout: 'Bullets', title: 'Evidence', notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }],
    bullets: [{ id: 'b1', text: 'A finding', citationMarkers: ['1'], subBullets: [] }] }
  const sources: DeckSlide = { layout: 'Sources', title: 'Sources', notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }],
    bullets: [{ id: 's1', text: 'Study', citationMarkers: ['1'], subBullets: [] }] }
  const code: DeckSlide = { layout: 'Code', title: 'Code', notes: '', code: 'a', language: 'python', lineNumbers: [1], credit: 'Trial · 2', bullets: [], citations: [{ marker: '1', sourceId: 's', label: 'Study' }] }
  const marker = (slide: DeckSlide, showCitations: boolean) => {
    const list: SceneList = { showCitations, slides: [{ ...deckScene(slide, 0), cues: [] }] }
    renderSceneState(host, createTimeline(list, timings, 'landscape', 'crossfade').stateAt(0), theme)
    return [...host.querySelectorAll<HTMLElement>('.scene-citation')].map(node => node.hidden)
  }
  expect(marker(bullets, true)).toEqual([false])
  expect(marker(bullets, false)).toEqual([true])
  expect(marker(cards, false)).toEqual([true])
  expect(marker(sources, false)).toEqual([false])
  expect(marker(code, false)).toEqual([false])
})

it('holds layout parts back until their sentence and shows everything when no parts are given', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const timeline = createTimeline(sceneList(cards, [], {}, [{ spanId: 'card-rate', at: 1 }, { spanId: 'card-trial', at: 2 }]), timings, 'landscape', 'crossfade')
  const opacities = (time: number) => {
    renderSceneState(host, timeline.stateAt(time), theme)
    return ['card-rate', 'card-trial'].map(id => host.querySelector<HTMLElement>(`[data-span-id="${id}"]`)!.style.opacity)
  }
  expect(opacities(0)).toEqual(['0', '0'])
  expect(opacities(1.5)).toEqual(['1', '0'])
  expect(opacities(2.5)).toEqual(['1', '1'])
  expect(opacities(0)).toEqual(['0', '0'])
  const plain = createTimeline(sceneList(cards, []), timings, 'landscape', 'crossfade')
  renderSceneState(host, plain.stateAt(0), theme)
  expect(host.querySelector<HTMLElement>('[data-span-id="card-rate"]')!.style.opacity).toBe('')
})

it.each([
  ['Statement', { layout: 'Statement', statement: 'One claim', spanIds: { statement: 'x' } }, 'statement', 'x'],
  ['Steps', { layout: 'Steps', steps: ['A', 'B'], spanIds: { 'steps.1': 'x' } }, 'steps.1', 'x'],
  ['Timeline', { layout: 'Timeline', points: [{ date: '2024', text: 'First' }], spanIds: { 'points.0': 'x' } }, 'points.0', 'x'],
  ['Two columns', { layout: 'Two columns', columns: [{ heading: 'L', bullets: ['one'] }, { heading: 'R', bullets: ['two'] }], spanIds: { 'columns.1.bullets.0': 'x' } }, 'columns.1.bullets.0', 'x'],
  ['Big number', { layout: 'Big number', figure: '15%', label: 'Rate', context: 'Measured', spanIds: { figure: 'x' } }, 'figure', 'x'],
  ['Pros and cons', { layout: 'Pros and cons', pros: ['Fast'], cons: ['Costly'], spanIds: { 'cons.0': 'x' } }, 'cons.0', 'x'],
] as const)('tags the %s Target %s so cues and reveals can find it', (_name, fields, _path, id) => {
  const slide = { title: 'T', notes: '', bullets: [], citations: [], ...fields } as unknown as DeckSlide
  const host = document.createElement('div')
  document.body.append(host)
  renderSceneState(host, createTimeline(sceneList(slide, []), timings, 'landscape', 'crossfade').stateAt(0), theme)
  expect(host.querySelectorAll(`[data-span-id="${id}"]`)).toHaveLength(1)
})

it('fades and scales a number in from the sentence that reveals it, not from the start of the slide', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const base = { title: 'T', notes: '', bullets: [], citations: [] }
  const bigNumber = { ...base, layout: 'Big number', figure: '15%', label: 'Rate', context: 'Measured', spanIds: { figure: 'figure-id' } } as unknown as DeckSlide
  const numberRow = { ...base, layout: 'Number row', numbers: [{ value: '1', label: 'One' }, { value: '2', label: 'Two' }], spanIds: { 'numbers.0.value': 'first', 'numbers.1.value': 'second' } } as unknown as DeckSlide
  const read = (list: SceneList, time: number, selector: string, wrapper: string) => {
    renderSceneState(host, createTimeline(list, timings, 'landscape', 'crossfade').stateAt(time), theme)
    const number = host.querySelector<HTMLElement>(selector)!
    return { scale: number.style.transform, fade: host.querySelector<HTMLElement>(`[data-span-id="${wrapper}"]`)!.style.opacity }
  }

  const big = sceneList(bigNumber, [], {}, [{ spanId: 'figure-id', at: 1 }])
  expect(read(big, 0.5, '.scene-number', 'figure-id')).toEqual({ scale: 'scale(0.96)', fade: '0' })
  expect(read(big, 1, '.scene-number', 'figure-id')).toEqual({ scale: 'scale(0.96)', fade: '0' })
  const middle = read(big, 1.14, '.scene-number', 'figure-id')
  expect(Number(/scale\(([\d.]+)\)/.exec(middle.scale)![1])).toBeGreaterThan(0.96)
  expect(Number(/scale\(([\d.]+)\)/.exec(middle.scale)![1])).toBeLessThan(1)
  expect(Number(middle.fade)).toBeGreaterThan(0)
  expect(Number(middle.fade)).toBeLessThan(1)
  expect(read(big, 1.28, '.scene-number', 'figure-id')).toEqual({ scale: 'scale(1)', fade: '1' })

  // Each Number row item has its own reveal time.
  const row = sceneList(numberRow, [], {}, [{ spanId: 'first', at: 1 }, { spanId: 'second', at: 2 }])
  expect(read(row, 1.5, '.scene-number-item:nth-child(1) .scene-number-row-value', 'first')).toEqual({ scale: 'scale(1)', fade: '1' })
  expect(read(row, 1.5, '.scene-number-item:nth-child(2) .scene-number-row-value', 'second')).toEqual({ scale: 'scale(0.96)', fade: '0' })
  expect(read(row, 2.28, '.scene-number-item:nth-child(2) .scene-number-row-value', 'second')).toEqual({ scale: 'scale(1)', fade: '1' })

  // Without parts (stills and slide previews) a number still shows from the start of the slide.
  const plain = sceneList(bigNumber, [])
  renderSceneState(host, createTimeline(plain, timings, 'landscape', 'crossfade').stateAt(0.5), theme)
  expect(host.querySelector<HTMLElement>('.scene-number')!.style.transform).toBe('scale(1)')
})

// A Slides to video page: the Source page image letterboxed on the matte, with every text span an invisible target.
const sourceSlide = (over: Partial<Extract<DeckSlide, { layout: 'SourcePage' }>> = {}): DeckSlide => ({
  layout: 'SourcePage', title: 'Study · page 3', pageNumber: 3, image: 'page.png', width: 1440, height: 1080, imageOnly: false,
  bullets: [], notes: '', citations: [{ marker: '1', sourceId: 's', label: 'Study' }],
  spans: [{ id: 'page-3-span-1', text: 'Fifteen percent', box: { x: 360, y: 270, width: 360, height: 108 } }], ...over,
})
const px = (element: HTMLElement) => ({ left: element.style.left, top: element.style.top, width: element.style.width, height: element.style.height })
const sourceTheme = { id: 'paper', tokens: { ...theme.tokens, 'at-text-caption': '20px', 'at-leading-body': '1.5', 'at-gap-bullet': '10px' } }
function drawSource(slide: DeckSlide, aspect: 'landscape' | 'portrait', showCitations: boolean, time = 0) {
  const host = document.createElement('div')
  document.body.append(host)
  const list: SceneList = { showCitations, slides: [{ ...deckScene(slide, 0), cues: [] }] }
  renderSceneState(host, createTimeline(list, timings, aspect, 'crossfade').stateAt(time), sourceTheme)
  return host
}

it.each([
  ['landscape', { left: '240px', top: '0px', width: '1440px', height: '1080px' }, { left: '600px', top: '270px', width: '360px', height: '108px' }],
  ['portrait', { left: '0px', top: '555px', width: '1080px', height: '810px' }, { left: '270px', top: '757.5px', width: '270px', height: '81px' }],
] as const)('draws a Source page letterboxed on the matte in %s with its spans scaled to the image', (aspect, image, span) => {
  const host = drawSource(sourceSlide(), aspect, false)
  const scene = host.querySelector<HTMLElement>('.scene')!
  expect(scene.dataset.layout).toBe('SourcePage')
  expect(host.querySelector('img')?.getAttribute('src')).toBe('page.png')
  expect(px(host.querySelector<HTMLElement>('.scene-source-image')!)).toEqual(image)
  const targets = host.querySelectorAll<HTMLElement>('[data-span-id]')
  expect(targets).toHaveLength(1)
  expect(targets[0].dataset.spanId).toBe('page-3-span-1')
  expect(px(targets[0])).toEqual(span)
  expect(host.querySelector('.scene-title, .scene-bullets, .scene-source-citations')).toBeNull()
})

it('draws no span targets on an image-only page', () => {
  const host = drawSource(sourceSlide({ imageOnly: true, spans: [] }), 'landscape', false)
  expect(host.querySelector('.scene-source-image')).toBeTruthy()
  expect(host.querySelectorAll('[data-span-id]')).toHaveLength(0)
})

it('shows the page citation markers as one small line below the page when citations are on, and nothing when off', () => {
  const slide = sourceSlide({ width: 1920, height: 1040 })
  const on = drawSource(slide, 'landscape', true)
  const line = on.querySelector<HTMLElement>('.scene-source-citations')!
  expect(line.querySelector('.scene-citation')?.textContent).toBe('[1]')
  expect(line.querySelector('.scene-citation')?.getAttribute('title')).toBe('Study')
  // The page is fitted above the line, so the line is over the matte and never over page text.
  const image = px(on.querySelector<HTMLElement>('.scene-source-image')!)
  expect(image).toEqual({ left: '0px', top: '0px', width: '1920px', height: '1040px' })
  expect(line.style.top).toBe('1040px')
  expect(line.style.height).toBe('40px')
  const portrait = drawSource(slide, 'portrait', true)
  const fitted = px(portrait.querySelector<HTMLElement>('.scene-source-image')!)
  expect(parseFloat(fitted.top) + parseFloat(fitted.height)).toBeLessThanOrEqual(parseFloat(portrait.querySelector<HTMLElement>('.scene-source-citations')!.style.top))

  const off = drawSource(slide, 'landscape', false)
  expect(off.querySelector('.scene-source-citations')).toBeNull()
  expect(px(off.querySelector<HTMLElement>('.scene-source-image')!).height).toBe('1040px')
  expect(drawSource(sourceSlide({ citations: [] }), 'landscape', true).querySelector('.scene-source-citations')).toBeNull()
})

it('lands the laser, ring and highlighter on the box of a Source page span and fades them fast', () => {
  const box = { x: 600, y: 270, width: 360, height: 108 }
  stubBox('page-3-span-1', box)
  const list: SceneList = { showCitations: false, slides: [{ ...deckScene(sourceSlide(), 0), cues: [
    { at: 1, type: 'laser', target: 'span', spanId: 'page-3-span-1' },
    { at: 1, type: 'emphasis', target: 'span', spanId: 'page-3-span-1' },
    { at: 1, type: 'highlight', target: 'span', spanId: 'page-3-span-1' },
  ] }] }
  const timeline = createTimeline(list, timings, 'landscape', 'crossfade')
  const host = document.createElement('div')
  document.body.append(host)

  renderSceneState(host, timeline.stateAt(0.5), sourceTheme)
  expect(host.querySelector('.scene-code-pointer, .scene-code-highlight')).toBeNull()

  renderSceneState(host, timeline.stateAt(1.5), sourceTheme)
  expect(host.querySelector('circle.scene-code-laser')?.getAttribute('cx')).toBe('780')
  expect(host.querySelector('circle.scene-code-laser')?.getAttribute('cy')).toBe('324')
  expect(Number(host.querySelector('ellipse.scene-code-emphasis')?.getAttribute('cx'))).toBeCloseTo(780)
  const band = host.querySelector<HTMLElement>('.scene-code-highlight[data-span-id="page-3-span-1"]')!
  expect(px(band)).toEqual({ left: '600px', top: '270px', width: '360px', height: '108px' })
  expect(band.style.opacity).toBe('1')
  expect(band.style.clipPath).toBe('inset(0px 0% 0px 0px)')

  // Mid-sweep, the band is partly drawn; mid-fade it is half faded; after the fade nothing stays over the text.
  renderSceneState(host, timeline.stateAt(1.1), sourceTheme)
  expect(host.querySelector<HTMLElement>('.scene-code-highlight')!.style.clipPath).not.toBe('inset(0px 0% 0px 0px)')
  renderSceneState(host, timeline.stateAt(1 + 0.26 + 0.9 + 0.09), sourceTheme)
  expect(Number(host.querySelector<HTMLElement>('.scene-code-highlight')!.style.opacity)).toBeCloseTo(0.5)
  renderSceneState(host, timeline.stateAt(1 + 0.26 + 0.9 + 0.2), sourceTheme)
  expect(host.querySelector('.scene-code-pointer, .scene-code-highlight')).toBeNull()
})

it('crossfades between a Source page and a normal slide in both directions', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const two = [0, 1].map(index => ({ index, startSeconds: index * 2, endSeconds: index * 2 + 2 }))
  for (const slides of [[cards, sourceSlide()], [sourceSlide(), cards]]) {
    const list: SceneList = { showCitations: false, slides: slides.map((slide, index) => ({ ...deckScene(slide, index), enterAt: index, cues: [] })) }
    renderSceneState(host, createTimeline(list, two, 'landscape', 'crossfade').stateAt(2.1), sourceTheme)
    expect([...host.querySelectorAll<HTMLElement>('.scene')].map(scene => scene.dataset.layout).sort()).toEqual(['Cards', 'SourcePage'])
  }
})
