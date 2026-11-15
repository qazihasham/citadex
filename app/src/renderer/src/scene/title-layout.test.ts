// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import type { Deck } from '../../../shared/deck'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
const exactTitle = 'HybridSense Integrates Explainable AI and Multimodal Context for Readiness Prediction'

it.each((['Title', 'Bullets'] as const).flatMap(layout => (['landscape', 'portrait'] as const).flatMap(aspect => [false, true].map(unfit => ({ layout, aspect, unfit })))))('keeps the deck when the exact HybridSense $layout title needs fitting in $aspect (unfit: $unfit)', async ({ layout, aspect, unfit }) => {
  await import('./stills')
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
    const original = computed(element)
    if (!element.matches('.scene-title')) return original
    const style = document.createElement('span').style
    style.fontSize = original.fontSize
    style.fontFamily = original.fontFamily
    style.fontWeight = original.fontWeight
    style.lineHeight = `${parseFloat(original.fontSize) * 1.1}px`
    return style
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (!this.matches('.scene-title') || this.textContent !== exactTitle) return 0
    const style = getComputedStyle(this)
    return parseFloat(style.lineHeight) * (unfit || parseFloat(style.fontSize) > 52 ? 3 : 2)
  })
  const common = { bullets: [], citations: [], notes: '' }
  const saved: Deck = { id: 'hybridsense', title: 'Readiness', theme: { id: 'paper', tokens: {} }, style: {}, slides: [
    { ...common, layout: 'Title', title: 'Readiness' }, { ...common, layout: 'Bullets', title: 'Context' },
    { ...common, layout, title: exactTitle }, { ...common, layout: 'Bullets', title: 'Following slide' },
  ] }
  try {
    expect(await window.sceneStills.prepareDeck(saved, aspect)).toBe(4)
    const status = await window.sceneStills.show(2)
    const title = document.querySelector<HTMLElement>('.scene-title')!
    expect(title.textContent).toBe(exactTitle)
    expect(getComputedStyle(title).fontSize).toBe(unfit ? '40px' : aspect === 'portrait' ? '46px' : '52px')
    expect(status.overflow.length > 0).toBe(unfit)
    if (unfit) expect(status.overflow.join(' ')).toContain(exactTitle)
    expect((await window.sceneStills.show(3)).overflow).toEqual([])
    expect(document.querySelector('.scene-title')?.textContent).toBe('Following slide')
  } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
    else Reflect.deleteProperty(document, 'fonts')
  }
})
