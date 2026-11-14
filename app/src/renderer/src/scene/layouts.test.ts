// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { within } from '@testing-library/react'
import type { Deck, DeckSlide, SlideLayout } from '../../../shared/deck'
import { prepareScene, renderDeckPage } from './renderer'
import { columnWidths } from './layout'
import { artifactThemes } from './themes'
import { fixtureDeck } from './fixture'

afterEach(() => document.body.replaceChildren())

const base = { title: 'Layout title', bullets: [], citations: [], notes: 'notes' }
const layouts: Array<{ layout: SlideLayout; fields: Record<string, unknown>; expected: string }> = [
  { layout: 'Title', fields: { subtitle: 'A short subtitle' }, expected: 'A short subtitle' },
  { layout: 'Agenda', fields: { sections: [{ number: 1, title: 'First section' }] }, expected: 'First section' },
  { layout: 'Section divider', fields: { sectionNumber: 2, sectionTitle: 'Methods section' }, expected: 'Methods section' },
  { layout: 'Bullets', fields: { bullets: [{ id: 'b', text: 'One finding', subBullets: [] }] }, expected: 'One finding' },
  { layout: 'Two columns', fields: { columns: [{ heading: 'Left side', bullets: ['First point'] }, { heading: 'Right side', bullets: ['Second point'] }] }, expected: 'Second point' },
  { layout: 'Statement', fields: { statement: 'A cited statement' }, expected: 'A cited statement' },
  { layout: 'Quote', fields: { quote: 'Exact quoted words', credit: 'Author, 2026 · Source' }, expected: 'Exact quoted words' },
  { layout: 'Definition', fields: { term: 'Term', definition: 'A cited definition' }, expected: 'A cited definition' },
  { layout: 'Question', fields: { question: 'What changed?' }, expected: 'What changed?' },
  { layout: 'Big number', fields: { figure: '42%', label: 'Observed change', context: 'Across the study' }, expected: '42%' },
  { layout: 'Number row', fields: { numbers: [{ value: '3', label: 'Sources' }, { value: '8', label: 'Studies' }] }, expected: '8' },
  { layout: 'Text and picture', fields: { bullets: [{ id: 'picture-text', text: 'Evidence beside text', subBullets: [] }], picture: { kind: 'illustration', src: 'data:image/svg+xml,fixture', alt: 'A concept' } }, expected: 'Evidence beside text' },
  { layout: 'Picture and text', fields: { bullets: [{ id: 'text-picture', text: 'Text beside evidence', subBullets: [] }], picture: { kind: 'illustration', src: 'data:image/svg+xml,fixture', alt: 'A concept' } }, expected: 'Text beside evidence' },
  { layout: 'Full picture', fields: { picture: { kind: 'illustration', src: 'data:image/svg+xml,fixture', alt: 'A concept' } }, expected: 'A concept' },
  { layout: 'Picture with caption', fields: { caption: 'A short caption', picture: { kind: 'illustration', src: 'data:image/svg+xml,fixture', alt: 'A concept' } }, expected: 'A short caption' },
  { layout: 'Two pictures', fields: { pictures: [{ picture: { kind: 'illustration', src: 'data:image/svg+xml,one', alt: 'First concept' }, label: 'First' }, { picture: { kind: 'illustration', src: 'data:image/svg+xml,two', alt: 'Second concept' }, label: 'Second' }] }, expected: 'Second' },
  { layout: 'Picture grid', fields: { pictures: [{ picture: { kind: 'illustration', src: 'data:image/svg+xml,one', alt: 'First concept' }, label: 'First' }, { picture: { kind: 'illustration', src: 'data:image/svg+xml,two', alt: 'Second concept' }, label: 'Second' }, { picture: { kind: 'illustration', src: 'data:image/svg+xml,three', alt: 'Third concept' }, label: 'Third' }] }, expected: 'Third' },
  { layout: 'Comparison', fields: { sides: [{ heading: 'Before', points: ['Old state'] }, { heading: 'After', points: ['New state'] }] }, expected: 'New state' },
  { layout: 'Pros and cons', fields: { pros: ['Clear benefit'], cons: ['Real drawback'] }, expected: 'Real drawback' },
  { layout: 'Steps', fields: { steps: ['Gather sources', 'Compare findings', 'Share results'] }, expected: 'Share results' },
  { layout: 'Timeline', fields: { points: [{ date: '2024', text: 'First event' }, { date: '2026', text: 'Next event' }] }, expected: 'Next event' },
  { layout: 'Cards', fields: { cards: [{ heading: 'Evidence', text: 'Keep claims grounded' }, { heading: 'Clarity', text: 'Make the idea clear' }, { heading: 'Review', text: 'Check the result' }] }, expected: 'Check the result' },
  { layout: 'Cause and effect', fields: { cause: 'More evidence', effects: ['Clearer claims', 'Better decisions'] }, expected: 'Better decisions' },
  { layout: 'Recap', fields: { bullets: [{ id: 'r', text: 'Key point', subBullets: [] }] }, expected: 'Key point' },
  { layout: 'Sources', fields: { bullets: [{ id: 's', text: 'Source entry', subBullets: [] }] }, expected: 'Source entry' },
  { layout: 'Closing', fields: { takeaway: 'Keep the key idea' }, expected: 'Keep the key idea' },
]

const deck = (slide: DeckSlide): Deck => ({ id: 'fixture', title: 'Fixture', theme: { id: 'paper', tokens: {} }, style: {}, slides: [slide] })

it.each(layouts.flatMap(entry => artifactThemes.flatMap(theme => (['landscape', 'portrait'] as const).map(aspect => ({ ...entry, theme, aspect })))))(
  'renders $layout in $theme and $aspect through its named structure', ({ layout, fields, expected, theme, aspect }) => {
    const slide = { ...base, layout, ...fields } as DeckSlide
    const page = renderDeckPage({ ...deck(slide), theme: { id: theme, tokens: {} } }, 0, { aspect })
    document.body.append(page)
    expect(page.dataset.layout).toBe(layout)
    expect(page.dataset.artifactTheme).toBe(theme)
    expect(page.dataset.aspect).toBe(aspect)
    const found = layout === 'Full picture' ? within(page).getByAltText(expected) : within(page).getAllByText(expected)
    expect(Array.isArray(found) ? found.length : found).toBeTruthy()
  },
)

it('maps a saved kind deck to its current layout renderer', () => {
  const oldSlide = { ...base, kind: 'content', bullets: [{ id: 'old', text: 'Saved finding', subBullets: [] }] } as DeckSlide
  const page = renderDeckPage(deck(oldSlide), 0, { aspect: 'portrait' })
  expect(page.dataset.layout).toBe('Bullets')
  expect(within(page).getByText('Saved finding')).toBeTruthy()
})

it('uses Picture with caption when a Source figure is supplied to a cropping layout', () => {
  for (const layout of ['Full picture', 'Picture grid'] as const) {
    const figure = { kind: 'source-figure' as const, src: 'data:image/svg+xml,figure', alt: 'A chart', credit: 'Figure 2 · Author, 2026' }
    const fields = layout === 'Full picture' ? { picture: figure } : { pictures: [{ picture: figure, label: 'Chart' }] }
    const page = renderDeckPage(deck({ ...base, layout, ...fields } as DeckSlide), 0, { aspect: 'landscape' })
    expect(page.dataset.layout).toBe('Picture with caption')
    expect(within(page).getByText('Figure 2 · Author, 2026')).toBeTruthy()
    expect(page.querySelector<HTMLElement>('.scene-figure img')?.style.objectFit).toBe('contain')
  }
})

it('letterboxes Source figures in non-cropping picture layouts and keeps their credit', () => {
  const figure = { kind: 'source-figure' as const, src: 'data:image/svg+xml,figure', alt: 'A chart', credit: 'Figure 4 · Author, 2026' }
  const page = renderDeckPage(deck({ ...base, layout: 'Two pictures', pictures: [{ picture: figure, label: 'Results' }, { picture: { kind: 'illustration', src: 'data:image/svg+xml,concept', alt: 'A concept' }, label: 'Concept' }] } as DeckSlide), 0, { aspect: 'landscape' })
  const image = page.querySelector<HTMLElement>('.scene-source-picture-item img')!
  expect(image.style.objectFit).toBe('contain')
  expect(within(page).getByText(figure.credit)).toBeTruthy()
})

it('places a Picture with caption label after its frame so portrait sizing can reserve the label space', () => {
  const picture = { kind: 'illustration' as const, src: 'data:image/svg+xml,concept', alt: 'A concept' }
  const page = renderDeckPage(deck({ ...base, layout: 'Picture with caption', picture, caption: 'A useful caption' } as DeckSlide), 0, { aspect: 'portrait' })
  const frame = page.querySelector('.scene-media')!
  const caption = page.querySelector('.scene-picture-caption')!
  expect(Boolean(frame.compareDocumentPosition(caption) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
})

it.each(['landscape', 'portrait'] as const)('anchors the Full picture title band within the safe area in %s', aspect => {
  const picture = { kind: 'illustration' as const, src: 'data:image/svg+xml,concept', alt: 'A concept' }
  const page = renderDeckPage(deck({ ...base, layout: 'Full picture', picture } as DeckSlide), 0, { aspect })
  document.body.append(page)
  const pageStyle = getComputedStyle(page)
  const copyStyle = getComputedStyle(page.querySelector('.scene-copy')!)
  expect(copyStyle.display).toBe('flex')
  expect(copyStyle.bottom).toBe(pageStyle.getPropertyValue('--at-safe-y').trim())
  expect(copyStyle.left).toBe(pageStyle.getPropertyValue('--at-safe-x').trim())
  expect(copyStyle.right).toBe(pageStyle.getPropertyValue('--at-safe-x').trim())
  const band = page.querySelector('.scene-full-picture-band')!
  expect(band.closest('.scene-copy')).toBe(page.querySelector('.scene-copy'))
  expect(page.querySelector('.scene-copy')?.lastElementChild).toBe(band.parentElement)
})

it('stacks Picture and text as title, media and bullets in portrait', () => {
  const picture = { kind: 'illustration' as const, src: 'data:image/svg+xml,concept', alt: 'A concept' }
  const page = renderDeckPage(deck({
    ...base, layout: 'Picture and text', picture,
    bullets: [{ id: 'point', text: 'A supporting point', subBullets: [] }],
  } as DeckSlide), 0, { aspect: 'portrait' })
  document.body.append(page)
  expect(getComputedStyle(page.querySelector('.scene-heading')!).gridRow).toBe('1')
  expect(getComputedStyle(page.querySelector('.scene-media')!).gridRow).toBe('2')
  expect(getComputedStyle(page.querySelector('.scene-bullets')!).gridRow).toBe('3')
})

it('gives every portrait Card its own column and keeps Cause and effect text at the bullet size', () => {
  const fixture = fixtureDeck('', '')
  const cards = renderDeckPage(fixture, fixture.slides.findIndex(slide => slide.layout === 'Cards'), { aspect: 'portrait' })
  document.body.append(cards)
  for (const card of cards.querySelectorAll('.scene-info-card')) expect(getComputedStyle(card).gridColumn).toBe('auto')
  const causes = renderDeckPage(fixture, fixture.slides.findIndex(slide => slide.layout === 'Cause and effect'), { aspect: 'portrait' })
  document.body.append(causes)
  for (const card of causes.querySelectorAll('.scene-cause, .scene-effect')) expect(getComputedStyle(card).fontSize).toBe('40px')
  const connectors = getComputedStyle(causes.querySelector('.scene-cause-connector')!)
  expect(connectors.height).toBe('48px')
})

it('reserves fractional heading heights, labels, credits and borders when preparing two portrait Source figures', async () => {
  const picture = { kind: 'source-figure' as const, src: 'data:image/svg+xml,figure', alt: 'A chart', credit: 'Figure 1 · Source' }
  const page = renderDeckPage(deck({ ...base, layout: 'Two pictures', pictures: [{ picture, label: 'First' }, { picture, label: 'Second' }] } as DeckSlide), 0, { aspect: 'portrait' })
  document.body.append(page)
  const measure = (selector: string, height: number) => {
    for (const element of page.querySelectorAll(selector)) element.getBoundingClientRect = () => new DOMRect(0, 0, 920, height)
  }
  measure('.scene-heading', 66.25)
  measure('figcaption', 82)
  measure('.scene-picture-credit', 58)
  for (const image of page.querySelectorAll('img')) {
    image.decode = async () => undefined
    Object.defineProperty(image, 'naturalWidth', { value: 800 })
    Object.defineProperty(image, 'naturalHeight', { value: 500 })
  }
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve() } })
  try {
    await prepareScene(page)
    for (const image of page.querySelectorAll('img')) expect(parseFloat(image.style.height)).toBeCloseTo(624.875)
  } finally {
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
    else Reflect.deleteProperty(document, 'fonts')
  }
})

it.each([
  'Statement', 'Question', 'Quote', 'Closing', 'Section divider',
  'Two columns', 'Definition', 'Big number', 'Number row',
  'Full picture', 'Picture with caption', 'Two pictures', 'Picture grid',
  'Comparison', 'Pros and cons', 'Steps', 'Timeline', 'Cards', 'Cause and effect',
] as const)('%s uses the full safe width in landscape', layout => {
  expect(columnWidths(1000, 24, false, layout).text).toBe(1000)
})

it.each(['Text and picture', 'Picture and text'] as const)('%s reserves 55% for copy beside media', layout => {
  expect(columnWidths(1000, 24, true, layout)).toEqual({ text: 550, media: 426, gap: 24 })
})

it('keeps Bullets at 70% of the safe width in landscape', () => {
  expect(columnWidths(1000, 24, false, 'Bullets').text).toBe(700)
})

it.each(['Statement', 'Question'] as const)('%s omits the slide h2 and labels the section accessibly', layout => {
  const fields = layout === 'Statement' ? { statement: 'One cited sentence.' } : { question: 'What changed?' }
  const page = renderDeckPage(deck({ ...base, layout, ...fields } as DeckSlide), 0, { aspect: 'landscape' })
  expect(page.getAttribute('aria-label')).toBe(base.title)
  expect(page.querySelector('h2')).toBeNull()
})

it('uses Artifact theme type tokens for statement, quote, definition and closing text', () => {
  const entries = [
    { layout: 'Statement', statement: 'One sentence.' },
    { layout: 'Quote', quote: 'Exact words.', credit: 'Author, 2026 · Source' },
    { layout: 'Definition', term: 'A term', definition: 'A definition.' },
    { layout: 'Closing', takeaway: 'One takeaway.' },
  ] as const
  for (const entry of entries) {
    const page = renderDeckPage(deck({ ...base, ...entry } as DeckSlide), 0, { aspect: 'landscape' })
    document.body.append(page)
    const selector = entry.layout === 'Statement' ? '.scene-statement'
      : entry.layout === 'Quote' ? '.scene-quote'
        : entry.layout === 'Definition' ? '.scene-definition-term' : '.scene-closing-takeaway'
    const element = page.querySelector<HTMLElement>(selector)!
    const computed = getComputedStyle(element)
    const tokenName = entry.layout === 'Quote' ? '--at-text-quote' : '--at-text-statement'
    expect(computed.fontSize).toBe(getComputedStyle(page).getPropertyValue(tokenName).trim())
    if (entry.layout === 'Definition') expect(computed.fontWeight).toBe(getComputedStyle(page).getPropertyValue('--at-weight-title').trim())
    document.body.replaceChildren()
  }
})

it.each(['Statement', 'Question', 'Quote', 'Closing'] as const)('%s uses the centred safe-area structure', layout => {
  const fields = layout === 'Statement' ? { statement: 'One sentence.' }
    : layout === 'Question' ? { question: 'A question?' }
      : layout === 'Quote' ? { quote: 'Exact words.', credit: 'Author, 2026 · Source' }
        : { takeaway: 'One takeaway.' }
  const page = renderDeckPage(deck({ ...base, layout, ...fields } as DeckSlide), 0, { aspect: 'portrait' })
  expect(page.querySelector('.scene-copy')?.classList.contains('scene-centered-copy')).toBe(true)
  expect(page.querySelector('.scene-layout')?.classList.contains('scene-centered-layout')).toBe(true)
  if (layout === 'Statement' || layout === 'Question') expect(page.querySelector('h2')).toBeNull()
  if (layout === 'Question') {
    const mark = page.querySelector<HTMLElement>('.scene-question-mark')!
    expect(mark.textContent).toBe('?')
    expect(getComputedStyle(mark).color).toBe(getComputedStyle(page).getPropertyValue('--at-line').trim())
  }
  if (layout === 'Quote') expect(page.querySelector('.scene-quote-mark')?.textContent).toBe('“')
})

it('adds a token-sized accent rule to the Title layout and places portrait Titles at the top', () => {
  const landscape = renderDeckPage(deck({ ...base, layout: 'Title', subtitle: 'A subtitle' }), 0, { aspect: 'landscape' })
  const rule = landscape.querySelector<HTMLElement>('.scene-title-rule')!
  expect(getComputedStyle(rule).width).toBe(getComputedStyle(landscape).getPropertyValue('--at-gap-column').trim())
  expect(getComputedStyle(rule).height).toBe(getComputedStyle(landscape).getPropertyValue('--at-stroke').trim())
  const portrait = renderDeckPage(deck({ ...base, layout: 'Title', subtitle: 'A subtitle' }), 0, { aspect: 'portrait' })
  expect(portrait.classList.contains('scene-title-top-third')).toBe(true)
})

it('places the Section divider number before its title in portrait and builds Big number columns in landscape', () => {
  const divider = renderDeckPage(deck({ ...base, layout: 'Section divider', sectionNumber: 2, sectionTitle: 'Methods' }), 0, { aspect: 'portrait' })
  const number = divider.querySelector('.scene-divider-number')!
  const title = divider.querySelector('.scene-title')!
  expect(Boolean(number.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)

  const bigNumber = renderDeckPage(deck({ ...base, layout: 'Big number', figure: '42%', label: 'Observed', context: 'Across the study' }), 0, { aspect: 'landscape' })
  expect(bigNumber.querySelector('.scene-layout-big-number')?.classList.contains('scene-big-number-landscape')).toBe(true)
  expect(bigNumber.querySelector('.scene-big-number-primary')?.textContent).toContain('42%')
  expect(bigNumber.querySelector('.scene-big-number-context')?.textContent).toContain('Across the study')
  const portraitNumber = renderDeckPage(deck({ ...base, layout: 'Big number', figure: '42%', label: 'Observed', context: 'Across the study' }), 0, { aspect: 'portrait' })
  expect(portraitNumber.querySelector('.scene-layout-big-number')?.classList.contains('scene-big-number-portrait')).toBe(true)
})
