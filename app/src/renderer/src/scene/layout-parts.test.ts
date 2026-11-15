// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import type { Deck, DeckSlide } from '../../../shared/deck'
import { renderDeckPage, prepareScene } from './renderer'
import { fixtureDeck } from './fixture'
import { splitOverflow } from './overflow'

afterEach(() => document.body.replaceChildren())

function pageFor(slide: DeckSlide, aspect: 'landscape' | 'portrait') {
  const deck: Deck = { ...fixtureDeck('', ''), slides: [slide] }
  const page = renderDeckPage(deck, 0, { aspect })
  document.body.append(page)
  return page
}

async function preparePictures(page: HTMLElement, headingHeight: number, labelHeight: number | ((text: string) => number)) {
  for (const heading of page.querySelectorAll('.scene-heading')) heading.getBoundingClientRect = () => new DOMRect(0, 0, 920, headingHeight)
  for (const label of page.querySelectorAll('figcaption, .scene-grid-size-label')) label.getBoundingClientRect = () => new DOMRect(0, 0, 920, typeof labelHeight === 'number' ? labelHeight : labelHeight(label.textContent ?? ''))
  for (const image of page.querySelectorAll('img')) {
    image.decode = async () => undefined
    Object.defineProperty(image, 'naturalWidth', { value: 800 })
    Object.defineProperty(image, 'naturalHeight', { value: 500 })
  }
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  try { await prepareScene(page) } finally {
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
    else Reflect.deleteProperty(document, 'fonts')
  }
}

it.each(['Big number', 'Number row'] as const)('keeps %s figures on one line and gives their markers the Bullets typography', layout => {
  const common = { title: 'Measurements', bullets: [], notes: '', citations: [{ marker: '1', sourceId: 'source', label: 'Study' }] }
  const slide: DeckSlide = layout === 'Big number' ? { ...common, layout, figure: '0.27 ± 0.00', label: 'Error', context: 'Mean absolute error', fieldCitationMarkers: { figure: ['1'] } }
    : { ...common, layout, numbers: [{ value: '0.27 ± 0.00', label: 'Error' }], fieldCitationMarkers: { 'numbers.0.value': ['1'] } }
  const page = pageFor(slide, 'landscape')
  const figure = page.querySelector<HTMLElement>('.scene-number, .scene-number-row-value')!
  const marker = figure.querySelector('.scene-citation')!
  const bullets = pageFor({ ...common, layout: 'Bullets', bullets: [{ id: 'fact', text: 'Mean absolute error', citationMarkers: ['1'], subBullets: [] }] }, 'landscape')
  const bulletMarker = getComputedStyle(bullets.querySelector('.scene-citation')!)
  expect(getComputedStyle(figure).whiteSpace).toBe('nowrap')
  expect(getComputedStyle(marker).fontFamily).toBe(getComputedStyle(page).fontFamily)
  expect(getComputedStyle(marker).fontSize).toBe('26px')
  expect(getComputedStyle(marker).fontFamily).toBe(bulletMarker.fontFamily)
  expect(getComputedStyle(marker).fontSize).toBe(bulletMarker.fontSize)
  expect(getComputedStyle(marker).fontWeight).toBe(bulletMarker.fontWeight)
})

it.each([{ count: 4, columns: 2, square: 284 }, { count: 3, columns: 3, square: 544 }])('centres $count landscape grid pictures in tracks matching their largest fitting square', async ({ count, columns, square }) => {
  const fixture = fixtureDeck('', '')
  const grid = fixture.slides.find(slide => slide.layout === 'Picture grid')!
  if (grid.layout !== 'Picture grid') throw new Error('Missing Picture grid fixture')
  const page = pageFor({ ...grid, pictures: grid.pictures.slice(0, count) }, 'landscape')
  await preparePictures(page, 80, 80)
  const layout = page.querySelector<HTMLElement>('.scene-layout-picture-grid')!
  expect(layout.style.gridTemplateColumns).toBe(`repeat(${columns}, ${square}px)`)
  expect(getComputedStyle(layout).justifyContent).toBe('center')
  for (const image of layout.querySelectorAll('img')) expect(parseFloat(image.style.height)).toBe(square)
})

it('keeps portrait grid squares the same size on a three-picture page and its one-picture continuation', async () => {
  const grid = fixtureDeck('', '').slides.find(slide => slide.layout === 'Picture grid')!
  const slides = splitOverflow(grid, () => 0, 1664, { aspect: 'portrait' })
  const heights: number[] = []
  for (const slide of slides) {
    const page = pageFor(slide, 'portrait')
    await preparePictures(page, 66, 82)
    heights.push(...Array.from(page.querySelectorAll('img'), image => parseFloat(image.style.height)))
  }
  expect(heights).toHaveLength(4)
  for (const height of heights) expect(height).toBeCloseTo(421.3333)
})

it('uses the tallest original grid label on every continuation, including a page containing only a short label', async () => {
  const grid = fixtureDeck('', '').slides.find(slide => slide.layout === 'Picture grid')!
  if (grid.layout !== 'Picture grid') throw new Error('Missing Picture grid fixture')
  grid.pictures[0].label = 'A longer first picture label'
  const slides = splitOverflow(grid, () => 0, 1664, { aspect: 'portrait' })
  const heights: number[] = []
  for (const slide of slides) {
    const page = pageFor(slide, 'portrait')
    await preparePictures(page, 66, text => text === 'A longer first picture label' ? 164 : 82)
    heights.push(...Array.from(page.querySelectorAll('img'), image => parseFloat(image.style.height)))
  }
  expect(heights).toHaveLength(4)
  for (const height of heights) expect(height).toBeCloseTo(339.3333)
})

it.each(['landscape', 'portrait'] as const)('draws readable round Steps numbers and strong Pros and cons marks in %s', aspect => {
  const fixture = fixtureDeck('', '')
  const steps = pageFor(fixture.slides.find(slide => slide.layout === 'Steps')!, aspect)
  const number = getComputedStyle(steps.querySelector('.scene-step-number')!)
  expect(number.borderRadius).toBe('9999px')
  expect(number.fontSize).toBe('40px')
  expect(number.fontWeight).toBe('700')
  const pros = pageFor(fixture.slides.find(slide => slide.layout === 'Pros and cons')!, aspect)
  for (const symbol of pros.querySelectorAll('.scene-pros-cons-mark')) {
    expect(getComputedStyle(symbol).fontSize).toBe('40px')
    expect(getComputedStyle(symbol).fontWeight).toBe('700')
  }
})

it('reserves the full portrait arrow height between Steps circles', () => {
  const steps = pageFor(fixtureDeck('', '').slides.find(slide => slide.layout === 'Steps')!, 'portrait')
  expect(getComputedStyle(steps.querySelector('.scene-layout-steps')!).gap).toBe('48px')
  const arrow = getComputedStyle(steps.querySelector('.scene-step-connector')!)
  expect(arrow.top).toBe('100%')
  expect(arrow.height).toBe('48px')
  expect(arrow.transform).toBe('none')
})

it('places landscape Timeline dates above round dots and labels below the shared line', () => {
  const page = pageFor(fixtureDeck('', '').slides.find(slide => slide.layout === 'Timeline')!, 'landscape')
  for (const [index, point] of Array.from(page.querySelectorAll('.scene-timeline-point')).entries()) {
    expect(getComputedStyle(point).gridColumn).toBe(String(index + 1))
    expect(getComputedStyle(point.querySelector('.scene-timeline-date')!).gridRow).toBe('1')
    const dot = getComputedStyle(point.querySelector('.scene-timeline-dot')!)
    expect(dot.gridRow).toBe('2')
    expect(dot.borderRadius).toBe('9999px')
    expect(getComputedStyle(point.querySelector('p:last-child')!).gridRow).toBe('3')
  }
})

it('connects a portrait cause to stacked effects through one downward arrow and individual rail branches', () => {
  const slide = fixtureDeck('', '').slides.find(slide => slide.layout === 'Cause and effect')!
  const page = pageFor(slide, 'portrait')
  expect(page.querySelectorAll('.scene-cause-connector')).toHaveLength(1)
  expect(page.querySelector('.scene-cause-connector')?.childElementCount).toBe(0)
  const rows = page.querySelectorAll('.scene-effect-row')
  expect(rows).toHaveLength(2)
  for (const row of rows) {
    expect(row.querySelectorAll('.scene-effect')).toHaveLength(1)
    const branch = row.querySelector('.scene-effect-connector')!
    expect(branch).toBeTruthy()
    expect(getComputedStyle(branch).transform).toBe('none')
  }
})
