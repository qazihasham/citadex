// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { within } from '@testing-library/react'
import type { Deck, DeckSlide } from '../../../shared/deck'
import { paginateDeck, prepareScene, renderDeckPage } from './renderer'

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren() })

const deck = (layout: 'Text and picture' | 'Picture and text'): Deck => ({
  id: 'figures', title: 'Trial results', theme: { id: 'paper', tokens: {} }, style: { bulletLimit: 8 },
  slides: [{ layout, title: 'Trial results', notes: '', citations: [],
    bullets: Array.from({ length: 5 }, (_, i) => ({ id: `b${i}`, text: `Finding ${i}`, subBullets: [] })),
    picture: { kind: 'source-figure', src: 'file:///trial.png', alt: 'Trial', credit: 'Figure 9 · Almadhor et al., 2025', reason: 'Shows the results.' },
  }],
})

async function withLoadedFigure(run: () => Promise<void>) {
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => {} })
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(1200)
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(800)
  try { await run() } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
    else Reflect.deleteProperty(document, 'fonts')
    if (decode) Object.defineProperty(HTMLImageElement.prototype, 'decode', decode)
    else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  }
}

it.each(['Text and picture', 'Picture and text'] as const)('puts a loaded figure beside the 55 percent text column in %s and caps bullets at four', async layout => {
  await withLoadedFigure(async () => {
    const saved = deck(layout)
    const host = document.createElement('main'); document.body.append(host)
    const page = renderDeckPage(saved, 0, { aspect: 'landscape' }); host.append(page)
    await prepareScene(page)
    const copy = page.querySelector<HTMLElement>('.scene-copy')!
    const frame = within(page).getByRole('figure')
    expect(getComputedStyle(copy).gridColumn).toBe(layout === 'Text and picture' ? '1' : '2')
    expect(getComputedStyle(frame).gridColumn).toBe(layout === 'Text and picture' ? '2' : '1')
    expect(getComputedStyle(copy).gridRow).toBe('1')
    expect(getComputedStyle(frame).gridRow).toBe('1')
    const tracks = page.style.gridTemplateColumns.split(' ').map(parseFloat)
    expect(tracks[layout === 'Text and picture' ? 0 : 1]).toBeCloseTo(932.8)
    expect(tracks[layout === 'Text and picture' ? 1 : 0]).toBeCloseTo(699.2)
    expect(frame.style.width).toBe('699.2px')
    expect(page.querySelector<HTMLImageElement>('img')!.style.objectFit).toBe('contain')
    expect(frame.lastElementChild?.textContent).toBe('Figure 9 · Almadhor et al., 2025')
    const result = await paginateDeck(saved, 'landscape', host)
    expect(result.slides.map(slide => slide.bullets.length)).toEqual([4, 1])
  })
})

it('falls back to Bullets when the loaded figure’s credit cannot fit in the picture column', async () => {
  await withLoadedFigure(async () => {
    const saved = deck('Text and picture')
    saved.slides[0].bullets = saved.slides[0].bullets.slice(0, 1)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.matches('.scene-media, .scene-credit') ? 1200 : 0
    })
    const host = document.createElement('main'); document.body.append(host)
    const result = await paginateDeck(saved, 'landscape', host)
    expect(result.slides).toMatchObject([{ layout: 'Bullets', bullets: [{ text: 'Finding 0' }] }])
    expect(result.slides[0].picture).toBeUndefined()
    expect(result.slides[0].overflow).toBeUndefined()
  })
})

it('splits text measured in its picture column without losing wording', async () => {
  await withLoadedFigure(async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.matches('.scene-bullets')) return 0
      return this.childElementCount * 300
    })
    const saved = deck('Text and picture')
    const host = document.createElement('main'); document.body.append(host)
    const result = await paginateDeck(saved, 'landscape', host)
    expect(result.slides.map(slide => slide.bullets.length)).toEqual([2, 2, 1])
    expect(result.slides.flatMap(slide => slide.bullets.map(bullet => bullet.text))).toEqual(['Finding 0', 'Finding 1', 'Finding 2', 'Finding 3', 'Finding 4'])
    expect(result.slides.every((slide: DeckSlide) => slide.picture?.kind === 'source-figure')).toBe(true)
  })
})
