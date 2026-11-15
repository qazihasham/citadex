// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { within } from '@testing-library/react'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import type { Aspect } from './timeline'
import { assertSceneSafeArea } from './stills'
import { fixtureDeck } from './fixture'
import type { Deck } from '../../../shared/deck'

it.each(['landscape', 'portrait'] as const)('prepares every PDF page with local fonts and the %s canvas print size', async aspect => {
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  const measuredZooms: string[] = []
  const load = vi.fn(async () => {
    const page = document.querySelector<HTMLElement>('.scene-print-page > .scene')
    if (page) measuredZooms.push(getComputedStyle(page).zoom)
    return []
  })
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load, ready: Promise.resolve() } })
  const saved: Deck = { id: 'print', title: 'Findings', theme: { id: 'paper', tokens: {} }, style: {}, slides: [
    { layout: 'Title', title: 'First page', notes: '', citations: [], bullets: [] },
    { layout: 'Closing', title: 'Last page', takeaway: 'Review the evidence.', notes: '', citations: [], bullets: [] },
  ] }
  try {
    await window.sceneStills.prepareDeck(saved, aspect)
    load.mockClear()
    expect(await window.sceneStills.print()).toBe(2)
    const pages = document.querySelectorAll<HTMLElement>('.scene-print-page')
    expect(pages).toHaveLength(2)
    expect(parseFloat(pages[0].style.width)).toBeCloseTo(aspect === 'landscape' ? 13.333333333333334 : 7.5, 3)
    expect(parseFloat(pages[0].style.height)).toBeCloseTo(aspect === 'landscape' ? 7.5 : 13.333333333333334, 3)
    expect(pages[0].textContent).toContain('First page')
    expect(pages[1].textContent).toContain('Review the evidence.')
    expect(document.getElementById('scene-print-style')?.textContent).toContain('@page')
    expect(document.getElementById('scene-print-style')?.textContent).toContain('margin: 0')
    const sheet = document.getElementById('scene-print-style') as HTMLStyleElement
    const pageRule = [...sheet.sheet!.cssRules].find(rule => rule.cssText.startsWith('@page'))!
    expect(pageRule.cssText).toContain(`size: ${pages[0].style.width} ${pages[0].style.height}`)
    expect(getComputedStyle(pages[0]).breakAfter).toBe('page')
    expect(getComputedStyle(pages[1]).breakAfter).toBe('auto')
    for (const wrapper of pages) {
      const canvas = wrapper.querySelector<HTMLElement>('.scene')!
      expect(canvas.style.width).toBe(aspect === 'landscape' ? '1920px' : '1080px')
      expect(canvas.style.height).toBe(aspect === 'landscape' ? '1080px' : '1920px')
      // The prepared print document must already match the physical page, without a media switch.
      // Print fragmentation must see the scaled layout, including its pictures and background.
      expect(getComputedStyle(canvas).zoom).toBe('0.666667')
      expect(getComputedStyle(canvas).transform).toBe('none')
      expect(getComputedStyle(canvas).printColorAdjust).toBe('exact')
    }
    expect(load.mock.calls.length).toBeGreaterThanOrEqual(6)
    expect(measuredZooms.length).toBeGreaterThan(0)
    expect(measuredZooms.every(zoom => !zoom || zoom === '1')).toBe(true)
  } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
    else Reflect.deleteProperty(document, 'fonts')
    document.querySelectorAll('.scene-print-page, #scene-print-style').forEach(element => element.remove())
    document.body.style.overflow = 'hidden'
  }
})

it.each(['picture', 'text font', 'font set'])('waits for the PDF %s before returning, even when the other assets are ready', async pending => {
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode')
  const computed = window.getComputedStyle.bind(window)
  const styleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (element.matches('.scene-closing-takeaway')) {
      const style = document.createElement('span').style
      Object.assign(style, { fontFamily: 'Closing Font', fontSize: '80px', fontWeight: '500' })
      return style
    }
    return computed(element, pseudo)
  })
  let releasePicture!: () => void
  let releaseTextFont!: () => void
  let releaseFonts!: () => void
  const pictureReady = new Promise<void>(resolve => { releasePicture = resolve })
  const textFontReady = new Promise<void>(resolve => { releaseTextFont = resolve })
  const fontsReady = new Promise<void>(resolve => { releaseFonts = resolve })
  let printing = false
  const load = vi.fn(async (font: string) => {
    if (printing && font.includes('Closing Font')) await textFontReady
    return []
  })
  const fontSet = { load, ready: Promise.resolve() }
  Object.defineProperty(document, 'fonts', { configurable: true, value: fontSet })
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async function (this: HTMLImageElement) {
    if (printing) await pictureReady
    Object.defineProperties(this, { naturalWidth: { configurable: true, value: 1024 }, naturalHeight: { configurable: true, value: 1024 } })
  } })
  const saved: Deck = { id: 'print-assets', title: 'Findings', theme: { id: 'paper', tokens: {} }, style: {}, slides: [
    { layout: 'Text and picture', title: 'Evidence', notes: '', citations: [], bullets: [],
      picture: { kind: 'source-figure', src: 'data:image/png;base64,fixture', alt: 'Results', credit: 'Figure 1', reason: 'Evidence' } },
    { layout: 'Full picture', title: '', notes: '', citations: [], bullets: [],
      picture: { kind: 'illustration', src: 'data:image/png;base64,fixture', alt: 'Orchard' } },
    { layout: 'Closing', title: 'Closing', takeaway: 'Review the evidence.', notes: '', citations: [], bullets: [] },
  ] }
  let result: Promise<number> | undefined
  try {
    await window.sceneStills.prepareDeck(saved, 'landscape')
    load.mockClear()
    printing = true
    fontSet.ready = fontsReady
    if (pending !== 'picture') releasePicture()
    if (pending !== 'text font') releaseTextFont()
    if (pending !== 'font set') releaseFonts()
    let returned = false
    result = window.sceneStills.print().then(count => { returned = true; return count })
    // Let already-ready assets settle: each case must still wait for its one pending asset.
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(returned).toBe(false)
    releasePicture(); releaseTextFont(); releaseFonts()
    expect(await result).toBe(3)
    expect(load.mock.calls.some(([font]) => font === '500 80px Closing Font')).toBe(true)
    expect(document.querySelectorAll('.scene-print-page img')).toHaveLength(2)
  } finally {
    releasePicture(); releaseTextFont(); releaseFonts()
    await result
    styleSpy.mockRestore()
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
    else Reflect.deleteProperty(document, 'fonts')
    if (decode) Object.defineProperty(HTMLImageElement.prototype, 'decode', decode)
    else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
    document.querySelectorAll('.scene-print-page, #scene-print-style').forEach(element => element.remove())
    document.body.style.overflow = 'hidden'
  }
})

it.each(['Text and picture', 'Full picture'] as const)('loads and decodes a real PNG Illustration in %s before capturing the scene', async layout => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-scene-illustration-'))
  const imagePath = join(directory, 'clockwork lantern.png')
  const canvas = createCanvas(1024, 1024)
  const context = canvas.getContext('2d')
  context.fillStyle = '#315b73'
  context.fillRect(0, 0, 1024, 1024)
  writeFileSync(imagePath, canvas.toBuffer('image/png'))
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  // jsdom has no image decoder. At that platform boundary, decode the actual local PNG.
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async function (this: HTMLImageElement) {
    let path: string
    try { path = fileURLToPath(this.src) } catch { throw new DOMException('The source image cannot be decoded.', 'EncodingError') }
    const decoded = await loadImage(path)
    Object.defineProperties(this, {
      naturalWidth: { configurable: true, value: decoded.width },
      naturalHeight: { configurable: true, value: decoded.height },
    })
  } })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
  const src = 'citadex-media://illustrations/synthetic-job/illustration-0123456789abcdef.png'
  const file = pathToFileURL(imagePath).href
  const saved: Deck = { id: 'synthetic-job', title: 'Clockwork orchard', theme: { id: 'paper', tokens: {} }, style: {}, slides: [{
    layout, title: layout === 'Full picture' ? '' : 'Clockwork orchard', notes: '', citations: [],
    bullets: layout === 'Full picture' ? [] : [{ id: 'lantern', text: 'Lanterns guide the orchard ferry.', subBullets: [] }],
    picture: { kind: 'illustration', src, alt: 'A clockwork orchard lantern' },
  }] }
  try {
    expect(await window.sceneStills.prepareDeck(saved, 'landscape', { [src]: file })).toBe(1)
    expect(await window.sceneStills.show(0)).toEqual({ overflow: [] })
    const image = within(document.body).getByRole<HTMLImageElement>('img', { name: 'A clockwork orchard lantern' })
    expect(image.src).toBe(file)
    expect([image.naturalWidth, image.naturalHeight]).toEqual([1024, 1024])
    expect(saved.slides[0].picture?.src).toBe(src)
  } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
    else Reflect.deleteProperty(document, 'fonts')
    if (decode) Object.defineProperty(HTMLImageElement.prototype, 'decode', decode)
    else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
    vi.unstubAllGlobals()
    document.querySelectorAll('.scene').forEach(page => page.remove())
    rmSync(directory, { recursive: true, force: true })
  }
})

it('loads a finished deck’s Source figure from the catalogue file URL before measuring and showing it', async () => {
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  const decoded: string[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async function (this: HTMLImageElement) { decoded.push(this.src) } })
  const src = 'citadex-media://figures/figure-1'
  const file = 'file:///D:/Citadex/Library/source/figure%201.png'
  const saved: Deck = { id: 'figures', title: 'Findings', theme: { id: 'paper', tokens: {} }, style: {}, slides: [{
    layout: 'Text and picture', title: 'Findings', bullets: [], citations: [], notes: '',
    picture: { kind: 'source-figure', src, alt: 'Trial results', credit: 'Figure 1 · Okafor & Lind', reason: 'Shows the results.' },
  }] }
  try {
    await window.sceneStills.prepareDeck(saved, 'landscape', { [src]: file })
    const status = await window.sceneStills.show(0)
    expect(status.overflow).toEqual([])
    expect(within(document.body).getByRole('img', { name: 'Figure 1 · Okafor & Lind' }).getAttribute('src')).toBe(file)
    expect(decoded.length).toBeGreaterThan(0)
    expect(decoded.every(url => url === file)).toBe(true)
    expect(saved.slides[0].picture?.src).toBe(src)
  } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
    else Reflect.deleteProperty(document, 'fonts')
    Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
    vi.unstubAllGlobals()
  }
})

function scene(layout: string, aspect: Aspect) {
  const width = aspect === 'landscape' ? 1920 : 1080
  const height = aspect === 'landscape' ? 1080 : 1920
  const page = document.createElement('section')
  page.dataset.layout = layout
  page.dataset.aspect = aspect
  Object.defineProperty(page, 'clientWidth', { value: width })
  Object.defineProperty(page, 'clientHeight', { value: height })
  page.style.setProperty('--at-safe-x', '20px')
  page.style.setProperty('--at-safe-y', '30px')
  document.body.append(page)
  const part = (className: string, x: number, y: number, partWidth: number, partHeight: number) => {
    const element = document.createElement('div')
    element.className = className
    element.getBoundingClientRect = () => ({
      x, y, width: partWidth, height: partHeight, top: y, left: x, right: x + partWidth, bottom: y + partHeight,
      toJSON: () => ({}),
    })
    page.append(element)
    return element
  }
  return { page, width, height, part }
}

it.each(['landscape', 'portrait'] as const)('exempts only the Full picture bleed frame and still checks its band in %s', aspect => {
  const { page, width, height, part } = scene('Full picture', aspect)
  part('scene-media scene-illustration', 0, 0, width, height)
  part('scene-full-picture-band', 20, height - 130, width - 40, 100)
  expect(() => assertSceneSafeArea(page, 'paper', aspect, 14)).not.toThrow()
})

it('still rejects a Full picture band outside the safe area', () => {
  const { page, width, height, part } = scene('Full picture', 'landscape')
  part('scene-media scene-illustration', 0, 0, width, height)
  part('scene-full-picture-band', 20, height - 80, width - 40, 100)
  expect(() => assertSceneSafeArea(page, 'paper', 'landscape', 14)).toThrow('Scene overflows its safe area: paper/landscape/14: scene-full-picture-band')
})

it('does not exempt media on other layouts or a figure frame on Full picture', () => {
  const otherLayout = scene('Picture with caption', 'landscape')
  otherLayout.part('scene-media scene-illustration', 0, 0, otherLayout.width, otherLayout.height)
  expect(() => assertSceneSafeArea(otherLayout.page, 'paper', 'landscape', 1)).toThrow('Scene overflows its safe area')

  const figure = scene('Full picture', 'landscape')
  figure.part('scene-media scene-figure', 0, 0, figure.width, figure.height)
  expect(() => assertSceneSafeArea(figure.page, 'paper', 'landscape', 1)).toThrow('Scene overflows its safe area')
})

it.each(['scene-code-card', 'scene-code-lines', 'scene-code-number', 'scene-code-text', 'scene-code-credit'])('checks %s in portrait Code stills', className => {
  const { page, width, height, part } = scene('Code', 'portrait')
  part(className, 20, height - 40, width - 40, 60)
  expect(() => assertSceneSafeArea(page, 'paper', 'portrait', 24)).toThrow('Scene overflows its safe area')
})

it('includes a cited Code listing with an excerpt marker in the stills fixture', () => {
  const slide = fixtureDeck('', '').slides.find(slide => slide.layout === 'Code')
  expect(slide?.layout).toBe('Code')
  if (slide?.layout !== 'Code') throw new Error('Missing Code fixture')
  expect(slide.code.split('\n')).toHaveLength(12)
  expect(slide.lineNumbers).toContain('…')
  expect(slide.citations.length).toBeGreaterThan(0)
})

it('prepares and shows the finished deck in landscape with its saved content and theme', async () => {
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
  const saved: Deck = { id: 'finished', title: 'Measured findings', theme: { id: 'paper', tokens: { 'at-safe-y': '24px', 'at-paper': '#abcdef' } }, style: {},
    slides: [{ layout: 'Title', title: 'Measured findings', subtitle: 'The observed trial', notebookName: 'Research', bullets: [], citations: [], notes: '' }],
  }
  try {
    expect(await window.sceneStills.prepareDeck(saved, 'landscape')).toBe(1)
    await window.sceneStills.show(0)
    const page = document.querySelector<HTMLElement>('.scene')!
    expect(within(page).getByRole('heading', { name: 'Measured findings' })).toBeTruthy()
    expect(within(page).getByText('The observed trial')).toBeTruthy()
    expect(page.style.width).toBe('1920px')
    expect(page.style.height).toBe('1080px')
    expect(page.style.getPropertyValue('--at-paper')).toBe('#abcdef')
  } finally {
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
    else Reflect.deleteProperty(document, 'fonts')
    vi.unstubAllGlobals()
  }
})

it.each(['landscape', 'portrait'] as const)('fits the exact WESAD Title using its hero font and full safe width in %s', async aspect => {
  const title = 'Stress Classification Framework on WESAD Dataset'
  const hero = aspect === 'landscape' ? 104 : 88
  const safeWidth = aspect === 'landscape' ? 1696 : 920
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  let heroLoaded = false
  const load = vi.fn(async (font: string) => { if (font.includes(`${hero}px`) && font.includes('Kalam')) heroLoaded = true; return [] })
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load, ready: Promise.resolve() } })
  const computed = window.getComputedStyle.bind(window)
  const styleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
    if (!element.matches('.scene-title-title')) return computed(element)
    const style = document.createElement('span').style
    style.fontSize = `${hero}px`; style.lineHeight = `${hero * 1.1}px`; style.fontWeight = '700'; style.fontFamily = 'Kalam, sans-serif'
    return style
  })
  const heightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (!this.matches('.scene-title-title')) return 0
    const page = this.closest<HTMLElement>('.scene')!
    const width = page.style.gridTemplateColumns ? parseFloat(page.style.gridTemplateColumns) : safeWidth
    return Math.round(hero * 1.1 * (heroLoaded && width >= safeWidth ? 2 : 3))
  })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
  const saved: Deck = { id: 'wesad', title, theme: { id: 'paper', tokens: {
    'at-safe-x': aspect === 'landscape' ? '112px' : '80px', 'at-safe-y': '96px', 'at-text-hero': `${hero}px`,
    'at-font-display': 'Kalam, sans-serif', 'at-weight-title': '700',
  } }, style: {}, slides: [{ layout: 'Title', title, bullets: [], citations: [], notes: '' }] }
  try {
    expect(await window.sceneStills.prepareDeck(saved, aspect)).toBe(1)
    await window.sceneStills.show(0)
    const page = document.querySelector<HTMLElement>('.scene')!
    expect(within(page).getByRole('heading', { name: title }).textContent).toBe(title)
    if (aspect === 'landscape') expect(parseFloat(page.style.gridTemplateColumns)).toBe(1696)
    expect(heroLoaded).toBe(true)
    expect(load.mock.calls.some(call => call[0].includes(`${hero}px`))).toBe(true)
  } finally {
    styleSpy.mockRestore(); heightSpy.mockRestore()
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
    else Reflect.deleteProperty(document, 'fonts')
    vi.unstubAllGlobals()
  }
})
