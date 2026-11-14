import { expect, it } from 'vitest'
import type { DeckSlide } from '../../../shared/deck'
import { splitOverflow } from './overflow'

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
