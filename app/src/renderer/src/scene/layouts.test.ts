// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { within } from '@testing-library/react'
import type { Deck, DeckSlide, SlideLayout } from '../../../shared/deck'
import { renderDeckPage } from './renderer'
import { columnWidths } from './layout'
import { artifactThemes } from './themes'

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
    expect(within(page).getAllByText(expected).length).toBeGreaterThan(0)
  },
)

it('maps a saved kind deck to its current layout renderer', () => {
  const oldSlide = { ...base, kind: 'content', bullets: [{ id: 'old', text: 'Saved finding', subBullets: [] }] } as DeckSlide
  const page = renderDeckPage(deck(oldSlide), 0, { aspect: 'portrait' })
  expect(page.dataset.layout).toBe('Bullets')
  expect(within(page).getByText('Saved finding')).toBeTruthy()
})

it.each([
  'Statement', 'Question', 'Quote', 'Closing', 'Section divider',
  'Two columns', 'Definition', 'Big number', 'Number row',
] as const)('%s uses the full safe width in landscape', layout => {
  expect(columnWidths(1000, 24, false, layout).text).toBe(1000)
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
