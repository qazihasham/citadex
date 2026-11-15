// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { renderDeckPage } from './renderer'
import { fixtureDeck } from './fixture'
import { readSceneManifest } from './manifest'
import JSZip from 'jszip'
import { buildSlidesPptx } from '../../../main/slides-pptx'
import type { ScenePageManifest } from '../../../shared/scene-export'

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })

test('groups wrapped titles and bullets with their styled runs, keeping sub-bullets separate', () => {
  const deck = fixtureDeck('#faf8f3', '#325b73')
  const slide = deck.slides[0] = {
    layout: 'Bullets', title: 'A title that wraps across two measured lines', notes: '', citations: [], bullets: [{
      id: 'result', text: 'A bullet that wraps across three measured lines with emphasis', strong: ['emphasis'], highlight: 'emphasis', citationMarkers: ['1'],
      subBullets: [{ id: 'detail', text: 'An explicit\nline break', citationMarkers: ['2'] }],
    }],
  }
  const page = renderDeckPage(deck, 0, { aspect: 'landscape' })
  page.style.backgroundColor = '#faf8f3'
  for (const bullet of page.querySelectorAll<HTMLElement>('li')) bullet.style.paddingLeft = '40px'
  document.body.append(page)
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) { const empty = document.createElement('span').style; empty.content = 'none'; return empty }
    const actual = computed(element)
    return new Proxy(actual, { get(target, key) {
      if (key === 'fontFamily') return 'Lora, serif'
      if (key === 'fontSize') return element.matches('sup') ? '24px' : '48px'
      if (key === 'fontWeight') return element.matches('h2, strong') ? '700' : '400'
      if (key === 'color') return element.matches('sup') ? 'rgb(64, 80, 96)' : 'rgb(16, 32, 48)'
      if (key === 'lineHeight') return '60px'
      const value = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    } })
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === page) return new DOMRect(0, 0, 1920, 1080)
    if (this.matches('h2')) return new DOMRect(144, 144, 600, 120)
    if (this.closest('.scene-sub-bullets')) return new DOMRect(224, 540, 520, 120)
    return new DOMRect(184, 300, 560, 180)
  })
  Range.prototype.getBoundingClientRect = function () {
    const element = (this.startContainer as Text).parentElement!
    const block = element.closest('h2, li')!
    const rect = block.getBoundingClientRect()
    const text = this.startContainer.textContent ?? ''
    const columns = block.matches('h2') ? 24 : 20
    const firstLine = Math.floor(this.startOffset / columns)
    const lastLine = Math.floor(Math.max(this.startOffset, this.endOffset - 1) / columns)
    const indent = parseFloat(getComputedStyle(block).paddingLeft) || 0
    return new DOMRect(rect.x + indent, rect.y + firstLine * 60, Math.min(text.length, columns) * 20, (lastLine - firstLine + 1) * 60)
  }
  const manifest = readSceneManifest(page, slide)
  const blocks = manifest.elements.filter(item => item.type === 'text')
  expect(blocks.map(block => block.runs.map(run => run.text).join(''))).toEqual(expect.arrayContaining([
    slide.title, `${slide.bullets[0].text}[1]`, 'An explicit\nline break[2]',
  ]))
  expect(blocks).toHaveLength(3)
  const title = blocks.find(block => block.runs[0].text === slide.title)!
  expect(title.box).toEqual({ x: 144, y: 144, width: 600, height: 120 })
  const bullet = blocks.find(block => block.runs.some(run => run.text === 'emphasis'))!
  expect(bullet.runs).toEqual([
    expect.objectContaining({ text: 'A bullet that wraps across three measured lines with ', fontWeight: 400 }),
    expect.objectContaining({ text: 'emphasis', fontWeight: 700 }),
    expect.objectContaining({ text: '[1]', fontSize: 24, color: '405060' }),
  ])
  expect(bullet.box).toEqual({ x: 224, y: 300, width: 520, height: 180 })
  expect(bullet.lineSpacing).toBe(60)
})

test.each([['center', 'ctr'], ['right', 'r']] as const)('preserves %s alignment when a text block wraps in PowerPoint', async (align, xmlAlignment) => {
  const page = document.createElement('section')
  page.dataset.layout = 'Closing'
  Object.assign(page.style, { width: '1920px', height: '1080px', backgroundColor: '#faf8f3' })
  const takeaway = document.createElement('p')
  Object.assign(takeaway.style, { textAlign: align, fontFamily: 'Lora', fontSize: '80px', fontWeight: '700', color: '#102030', lineHeight: '88px' })
  takeaway.textContent = 'Keep the evidence in view.'
  page.append(takeaway)
  document.body.append(page)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this === page ? new DOMRect(0, 0, 1920, 1080) : new DOMRect(400, 400, 1120, 176)
  })
  Range.prototype.getBoundingClientRect = () => new DOMRect(600, 400, 720, 176)
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (!pseudo) return computed(element)
    const empty = document.createElement('span').style
    empty.content = 'none'
    return empty
  })
  const manifest = readSceneManifest(page, { layout: 'Closing', title: '', takeaway: takeaway.textContent, notes: '', citations: [], bullets: [] })
  expect(manifest.elements).toHaveLength(1)
  expect(manifest.elements[0].box).toEqual({ x: 400, y: 400, width: 1120, height: 176 })
  const zip = await JSZip.loadAsync(await buildSlidesPptx('Closing', [manifest]))
  const xml = await zip.file('ppt/slides/slide1.xml')!.async('string')
  expect(xml).toContain(`algn="${xmlAlignment}"`)
})

test.each(['landscape', 'portrait'] as const)('exports every Slide layout with editable text, code token styles, pictures, credits and notes in %s', async aspect => {
  const deck = fixtureDeck('#faf8f3', '#325b73')
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
  for (const slide of deck.slides) for (const picture of [slide.picture, ...('pictures' in slide ? slide.pictures.map(item => item.picture) : [])]) if (picture) picture.src = image
  const manifests: ScenePageManifest[] = []
  // jsdom has no layout engine. Supply browser geometry and resolved styles at that boundary.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ x: 144, y: 288, width: 600, height: 80, top: 288, left: 144, right: 744, bottom: 368, toJSON: () => ({}) })
  Range.prototype.getBoundingClientRect = function () { return { x: 144, y: 288, width: (this.endOffset - this.startOffset) * 20, height: 40, top: 288, left: 144, right: 744, bottom: 328, toJSON: () => ({}) } }
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
    const actual = computed(element)
    return new Proxy(actual, { get(target, key) {
      if (key === 'fontFamily') return element.closest('.scene-code-card') ? 'JetBrains Mono, monospace' : 'Lora, serif'
      if (key === 'fontSize') return '48px'
      if (key === 'fontWeight') return element.matches('h2, strong') ? '700' : '400'
      if (key === 'color') return element.matches('.scene-code-keyword') ? 'rgb(50, 91, 115)' : 'rgb(16, 32, 48)'
      if (key === 'backgroundColor') return element.matches('.scene') ? 'rgb(250, 248, 243)' : 'rgba(0, 0, 0, 0)'
      const value = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    } })
  })
  for (const [index, slide] of deck.slides.entries()) {
    slide.notes = `Explain ${slide.layout}`
    slide.citations = [{ marker: '1', sourceId: 'study', label: 'Study · 4', citation: { sourceId: 'study', quote: 'Observed evidence.', passage: { page: 4, text: 'Observed evidence.' } } }]
    const scene = renderDeckPage(deck, index, { aspect })
    document.body.replaceChildren(scene)
    const manifest = readSceneManifest(scene, slide)
    manifests.push(manifest)
    expect(manifest.layout).toBe(slide.layout)
    expect([manifest.width, manifest.height, manifest.background]).toEqual(aspect === 'landscape' ? [1920, 1080, 'FAF8F3'] : [1080, 1920, 'FAF8F3'])
    expect(manifest.notes).toContain(`Explain ${slide.layout}`)
    expect(manifest.notes).toContain('[1] Study · 4')
    expect(manifest.notes).toContain('Observed evidence.')
    const text = manifest.elements.filter(item => item.type === 'text').flatMap(item => item.runs)
    expect(text.length, slide.layout).toBeGreaterThan(0)
    expect(text.every(run => run.fontSize === 48 && run.color.length === 6)).toBe(true)
    const pictures = manifest.elements.filter(item => item.type === 'picture')
    expect(pictures).toHaveLength(scene.querySelectorAll('img').length)
    if (slide.layout === 'Code') {
      expect(text.some(run => run.fontFamily === 'JetBrains Mono' && run.text === 'def' && run.color === '325B73')).toBe(true)
      expect(text.map(run => run.text).join('')).toContain('count_matches')
      const block = manifest.elements.find(item => item.type === 'text' && item.runs.map(run => run.text).join('') === slide.code)
      expect(block, 'The Code listing stays editable as one text box').toBeDefined()
    }
    if (slide.layout === 'Text and picture') expect(pictures[0].credit).toBe('Figure 2 · Citadex fixture, 2026')
  }
  const zip = await JSZip.loadAsync(await buildSlidesPptx(deck.title, manifests))
  expect(Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(27)
  const presentation = await zip.file('ppt/presentation.xml')!.async('string')
  expect(presentation).toContain(aspect === 'landscape' ? 'cx="12192000" cy="6858000"' : 'cx="6858000" cy="12192000"')
  const pictures = ['Bullets', 'Text and picture', 'Picture and text', 'Full picture', 'Picture with caption', 'Two pictures', 'Picture grid']
  for (const [index, slide] of deck.slides.entries()) {
    const xml = await zip.file(`ppt/slides/slide${index + 1}.xml`)!.async('string')
    expect(xml, slide.layout).toContain('<a:t>')
    expect(xml.includes('<p:pic>'), slide.layout).toBe(pictures.includes(slide.layout!))
    expect(xml, slide.layout).toContain('typeface="Lora"')
    const notes = await zip.file(`ppt/notesSlides/notesSlide${index + 1}.xml`)!.async('string')
    expect(notes).toContain(`Explain ${slide.layout}`)
    expect(notes).toContain('Observed evidence.')
    if (slide.layout === 'Code') {
      expect(xml).toContain('typeface="JetBrains Mono"')
      expect(xml).toContain('val="325B73"')
      expect(xml).toContain('<a:t>def</a:t>')
    }
  }
})

test('includes measured bullet marks and connector strokes from Scene pseudo-elements', () => {
  const page = document.createElement('section')
  page.dataset.layout = 'Bullets'
  Object.assign(page.style, { width: '1920px', height: '1080px', backgroundColor: '#faf8f3' })
  const mark = document.createElement('div')
  mark.className = 'scene-bullet'
  page.append(mark)
  document.body.append(page)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(144, 288, 32, 6))
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (!pseudo) return computed(element)
    const style = document.createElement('span').style
    style.content = element === mark ? '""' : 'none'
    Object.assign(style, { backgroundColor: 'rgb(50, 91, 115)', position: 'absolute', width: '32px', height: '6px', left: '0px', top: '20px' })
    return style
  })
  const manifest = readSceneManifest(page, { layout: 'Bullets', title: '', notes: '', citations: [], bullets: [] })
  expect(manifest.elements).toContainEqual(expect.objectContaining({ type: 'shape', fill: '325B73', box: { x: 0, y: 0, width: 32, height: 6 } }))
  expect(mark.childElementCount).toBe(0)
})

test('keeps the Artifact theme highlight transparency in the manifest', () => {
  const page = document.createElement('section')
  page.dataset.layout = 'Bullets'
  Object.assign(page.style, { width: '1920px', height: '1080px', backgroundColor: '#faf8f3' })
  const highlight = document.createElement('span')
  highlight.style.backgroundColor = 'rgba(255, 214, 64, 0.45)'
  page.append(highlight)
  document.body.append(page)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(144, 288, 320, 60))
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (!pseudo) return computed(element)
    const style = document.createElement('span').style
    style.content = 'none'
    return style
  })
  const manifest = readSceneManifest(page, { layout: 'Bullets', title: '', notes: '', citations: [], bullets: [] })
  expect(manifest.elements).toContainEqual(expect.objectContaining({ type: 'shape', fill: 'FFD640', fillTransparency: 55 }))
})

test.each([['border-box', 20], ['content-box', 24]] as const)('preserves the rotated strokes of %s connector arrowheads', (boxSizing, outerSize) => {
  const page = document.createElement('section')
  page.dataset.layout = 'Steps'
  Object.assign(page.style, { width: '1920px', height: '1080px', backgroundColor: '#faf8f3' })
  const connector = document.createElement('span')
  page.append(connector)
  document.body.append(page)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(144, 288, 28.284, 28.284))
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (!pseudo) return computed(element)
    const style = document.createElement('span').style
    style.content = element === connector && pseudo === '::after' ? '""' : 'none'
    Object.assign(style, { width: '20px', height: '20px', boxSizing, position: 'absolute',
      borderTop: '4px solid rgb(50, 91, 115)', borderRight: '4px solid rgb(50, 91, 115)',
      transform: 'matrix(0.70710678, 0.70710678, -0.70710678, 0.70710678, 0, 0)' })
    return style
  })
  const manifest = readSceneManifest(page, { layout: 'Steps', steps: [], title: '', notes: '', citations: [], bullets: [] })
  const lines = manifest.elements.filter(item => item.type === 'shape' && item.kind === 'line')
  expect(lines).toHaveLength(2)
  expect(lines[0]).toMatchObject({ rotate: 45, box: { width: outerSize, height: 0 } })
  expect(lines[1]).toMatchObject({ rotate: 135, box: { width: outerSize, height: 0 } })
})
