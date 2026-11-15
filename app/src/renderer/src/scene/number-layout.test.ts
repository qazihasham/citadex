// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import type { Deck, DeckSlide } from '../../../shared/deck'
import { paginateDeck, prepareScene, renderDeckPage } from './renderer'
import { canvasSize } from './layout'

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren() })
const common = { title: 'Error metrics', bullets: [], notes: '', citations: [{ marker: '1', sourceId: 'study', label: 'Study' }] }
const deck = (slide: DeckSlide): Deck => ({ id: 'numbers', title: 'Numbers', slides: [slide], theme: { id: 'paper', tokens: {} }, style: {} })

// Browser geometry seam: uncertainty values need 650px, including their caption-sized marker.
async function withNumberMeasure(run: (loads: string[][]) => Promise<void>) {
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  const loads: string[][] = []
  const load = async (font: string, text = '') => { loads.push([font, text]); return [] }
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load, ready: Promise.resolve() } })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (!this.matches('.scene-number, .scene-number-row-value')) return 0
    const page = this.closest<HTMLElement>('.scene')!
    const styles = getComputedStyle(page)
    const aspect = page.dataset.aspect as 'landscape' | 'portrait'
    const width = canvasSize(aspect).width - 2 * parseFloat(styles.getPropertyValue('--at-safe-x'))
    if (aspect === 'portrait') return width
    const count = this.matches('.scene-number') ? 2 : page.querySelectorAll('.scene-number-row-value').length
    const gap = parseFloat(styles.getPropertyValue(this.matches('.scene-number') ? '--at-gap-column' : '--at-gap-item'))
    return (width - (count - 1) * gap) / count
  })
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (!this.matches('.scene-number, .scene-number-row-value')) return 0
    expect(getComputedStyle(this).whiteSpace).toBe('nowrap')
    const page = this.closest<HTMLElement>('.scene')!
    expect(getComputedStyle(this).fontSize).toBe(getComputedStyle(page).getPropertyValue(this.matches('.scene-number') ? '--at-text-number' : '--at-text-number-row').trim())
    return this.textContent!.includes('1234567890') ? 3000 : this.textContent!.includes('±') ? 650 : 300
  })
  try { await run(loads) } finally {
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
    else Reflect.deleteProperty(document, 'fonts')
  }
}

it.each(['landscape', 'portrait'] as const)('measures Number row figures on one line at token size before pagination in %s', async aspect => {
  const slide: DeckSlide = { ...common, layout: 'Number row', numbers: ['Fatigue', 'Readiness', 'Training', 'Validation'].map(label => ({ value: '0.27 ± 0.00', label })),
    fieldCitationMarkers: Object.fromEntries([0, 1, 2, 3].map(i => [`numbers.${i}.value`, ['1']])) }
  const host = document.createElement('main'); document.body.append(host)
  await withNumberMeasure(async loads => {
    const initial = renderDeckPage(deck(slide), 0, { aspect }); host.append(initial)
    await prepareScene(initial)
    expect(initial.dataset.numberOverflow).toBe(aspect === 'landscape' ? 'true' : 'false')
    expect(loads.some(call => call[1].includes('0.27 ± 0.00'))).toBe(true)
    const result = await paginateDeck(deck(slide), aspect, host)
    expect(result.slides.map(page => page.layout === 'Number row' && page.numbers.length)).toEqual([2, 2])
    expect(result.slides[1].fieldCitationMarkers?.['numbers.0.value']).toEqual(['1'])
  })
})

it.each(['Big number', 'Number row'] as const)('uses the %s fallback when a single figure cannot fit at token size', async layout => {
  const figure = '123456789012345678901234567890'
  const slide: DeckSlide = layout === 'Big number' ? { ...common, layout, figure, label: 'Recorded total', context: 'Total recorded measurements', fieldCitationMarkers: { context: ['1'] } }
    : { ...common, layout, numbers: [{ value: figure, label: 'Recorded total' }], fieldCitationMarkers: { 'numbers.0.value': ['1'] } }
  const host = document.createElement('main'); document.body.append(host)
  await withNumberMeasure(async () => {
    const result = await paginateDeck(deck(slide), 'landscape', host)
    const page = result.slides[0]
    expect(page.layout).toBe(layout === 'Big number' ? 'Statement' : 'Bullets')
    if (page.layout === 'Statement') {
      expect(page.statement).toBe('Total recorded measurements')
      expect(page.fieldCitationMarkers?.statement).toEqual(['1'])
    } else expect(page.bullets[0]).toMatchObject({ text: `${figure} Recorded total`, citationMarkers: ['1'] })
  })
})
