import { expect, it } from 'vitest'
import type { Deck, DeckSlide } from '../../../shared/deck'
import { fixtureDeck } from './fixture'
import { artifactThemes } from './themes'
import { isDeckSlideTitleDrawn, splitOverflow } from './overflow'

const slide: DeckSlide = {
  kind: 'content', title: 'One idea', citations: [], notes: 'Presenter notes',
  bullets: Array.from({ length: 8 }, (_, index) => ({ id: `span-${index}`, text: `Point ${index}`, subBullets: [] })),
}

it('keeps the calm five-bullet default even when the window has room for more', () => {
  const pages = splitOverflow(slide, () => 1, 100)
  expect(pages.map(page => page.bullets.length)).toEqual([5, 3])
  expect(pages.flatMap(page => page.bullets)).toEqual(slide.bullets)
  expect(slide.bullets).toHaveLength(8)
})

it('allows eight bullets when Slide instructions loosen them, while portrait pages keep three', () => {
  expect(splitOverflow(slide, () => 1, 100, { bulletLimit: 8 }).map(page => page.bullets.length)).toEqual([8])
  expect(splitOverflow(slide, () => 1, 100, { bulletLimit: 8, aspect: 'portrait' }).map(page => page.bullets.length)).toEqual([3, 3, 2])
})

it('splits sub-bullets using a fake window measure and preserves span ids, citations and notes', () => {
  const nested: DeckSlide = { ...slide, bullets: [{ id: 'parent', text: 'Heading', subBullets: [
    { id: 'a', text: 'First detail' }, { id: 'b', text: 'Second detail' }, { id: 'c', text: 'Third detail' },
  ] }], citations: [{ marker: '1', sourceId: 'source', label: 'Author, 2026' }] }
  const pages = splitOverflow(nested, candidate => candidate.bullets.reduce((height, bullet) => height + 20 + bullet.subBullets.length * 20, 0), 45)
  expect(pages.map(page => page.bullets[0].subBullets.map(bullet => bullet.id))).toEqual([['a'], ['b'], ['c']])
  expect(pages.every(page => page.bullets[0].id === 'parent' && page.notes === nested.notes)).toBe(true)
  expect(pages[2].citations).toEqual(nested.citations)
})

it('splits an oversized text span at word boundaries rather than shrinking or clipping it', () => {
  const long: DeckSlide = { ...slide, bullets: [{ id: 'long', text: 'One two three four five six', subBullets: [] }] }
  const pages = splitOverflow(long, page => page.bullets.reduce((height, bullet) => height + bullet.text.split(' ').length * 10, 0), 25)
  expect(pages.map(page => page.bullets[0].text)).toEqual(['One two', 'three four', 'five six'])
  expect(pages.every(page => page.bullets[0].id === 'long')).toBe(true)
})

it('reports a title or unbreakable span that cannot fit even on an empty page', () => {
  expect(() => splitOverflow({ ...slide, bullets: [] }, () => 200, 100)).toThrow('cannot fit')
  expect(() => splitOverflow({ ...slide, bullets: [{ id: 'word', text: 'unbreakable', subBullets: [] }] }, page => page.bullets.length ? 200 : 0, 100)).toThrow('cannot fit')
  expect(() => splitOverflow(slide, () => 0, 0)).toThrow('positive')
})


it('moves excess Agenda and Number row items to following portrait slides', () => {
  const agenda: DeckSlide = { layout: 'Agenda', title: 'Plan', sections: Array.from({ length: 4 }, (_, index) => ({ number: index + 1, title: `Section ${index + 1}` })), bullets: [], citations: [], notes: '' }
  const numbers: DeckSlide = { layout: 'Number row', title: 'Measures', numbers: Array.from({ length: 4 }, (_, index) => ({ value: String(index + 1), label: `Measure ${index + 1}` })), bullets: [], citations: [], notes: '' }
  expect(splitOverflow(agenda, candidate => candidate.sections.length * 10, 100, { aspect: 'portrait' }).map(page => page.sections.length)).toEqual([3, 1])
  expect(splitOverflow(numbers, candidate => candidate.numbers.length * 10, 100, { aspect: 'portrait' }).map(page => page.numbers.length)).toEqual([3, 1])
})

it('caps picture grids, steps, timelines and cards at three portrait items and paginates excess', () => {
  const items = [1, 2, 3, 4].map(value => value)
  const repeated: DeckSlide[] = [
    { layout: 'Picture grid', title: 'Pictures', pictures: items.map(value => ({ picture: { kind: 'illustration', src: String(value), alt: `Picture ${value}` }, label: `Picture ${value}` })), bullets: [], citations: [], notes: '' },
    { layout: 'Steps', title: 'Steps', steps: items.map(value => `Step ${value}`), bullets: [], citations: [], notes: '' },
    { layout: 'Timeline', title: 'Timeline', points: items.map(value => ({ date: String(value), text: `Event ${value}` })), bullets: [], citations: [], notes: '' },
    { layout: 'Cards', title: 'Cards', cards: items.map(value => ({ heading: `Card ${value}`, text: `Point ${value}` })), bullets: [], citations: [], notes: '' },
  ]
  const lengths = (slide: DeckSlide) => slide.layout === 'Picture grid' ? slide.pictures.length
    : slide.layout === 'Steps' ? slide.steps.length : slide.layout === 'Timeline' ? slide.points.length
      : slide.layout === 'Cards' ? slide.cards.length : 0
  for (const slide of repeated) {
    const pages = splitOverflow(slide, candidate => lengths(candidate) * 10, 100, { aspect: 'portrait' })
    expect(pages.map(lengths)).toEqual([3, 1])
  }
})

it('does not treat the fixed Two pictures frames as overflowing title content', () => {
  const twoPictures: DeckSlide = {
    layout: 'Two pictures', title: 'Two concepts',
    pictures: [1, 2].map(value => ({ picture: { kind: 'illustration', src: String(value), alt: `Picture ${value}` }, label: `Picture ${value}` })),
    bullets: [], citations: [], notes: '',
  }
  const pages = splitOverflow(twoPictures, candidate => candidate.pictures.length * 200, 300, { aspect: 'portrait' })
  expect(pages).toEqual([twoPictures])
})

it('checks every CIT-247 fixture layout in landscape and portrait without parts breaking title fit', () => {
  const layouts = new Set(['Text and picture', 'Picture and text', 'Full picture', 'Picture with caption', 'Two pictures', 'Picture grid', 'Comparison', 'Pros and cons', 'Steps', 'Timeline', 'Cards', 'Cause and effect'])
  const slides = fixtureDeck('', '').slides.filter(slide => layouts.has(slide.layout ?? ''))
  expect(slides).toHaveLength(12)
  for (const aspect of ['landscape', 'portrait'] as const) {
    for (const slide of slides) {
      const measure = (candidate: DeckSlide) => {
        const title = isDeckSlideTitleDrawn(candidate) ? 40 : 0
        if (candidate.layout === 'Two pictures') return title + candidate.pictures.length * 200
        if (candidate.layout === 'Picture grid') return title + candidate.pictures.length * 80
        if (candidate.layout === 'Cards') return title + candidate.cards.length * 80
        if (candidate.layout === 'Steps') return title + candidate.steps.length * 80
        if (candidate.layout === 'Timeline') return title + candidate.points.length * 80
        return title + 80
      }
      expect(() => splitOverflow(slide, measure, 320, { aspect }), `${slide.layout} in ${aspect}`).not.toThrow()
    }
  }
})

it('paginates every fixture layout for all Artifact themes and aspects with zero-height undrawn titles', () => {
  const fixture = fixtureDeck('', '')
  for (const theme of artifactThemes) {
    for (const aspect of ['landscape', 'portrait'] as const) {
      const deck: Deck = { ...fixture, theme: { id: theme, tokens: {} } }
      const paginated: DeckSlide[] = []
      for (const slide of deck.slides) {
        const measure = (candidate: DeckSlide) => {
          const titleHeight = isDeckSlideTitleDrawn(candidate) ? 40 : 0
          const bulletHeight = candidate.bullets.length * 40
          const layoutHeight = candidate.layout === 'Agenda' ? candidate.sections.length * 32
            : candidate.layout === 'Number row' ? candidate.numbers.length * 56
              : candidate.layout === 'Two columns' ? candidate.columns.reduce((height, column) => height + column.bullets.length * 40, 0)
                : candidate.layout === 'Statement' || candidate.layout === 'Question' || candidate.layout === 'Quote' || candidate.layout === 'Closing' ? 96 : 0
          return titleHeight + bulletHeight + layoutHeight
        }
        paginated.push(...splitOverflow(slide, measure, 320, { aspect }))
      }
      expect(paginated.length).toBeGreaterThanOrEqual(deck.slides.length)
      expect(paginated.map(slide => slide.layout)).toContain('Statement')
      expect(paginated.map(slide => slide.layout)).toContain('Question')
    }
  }
})
