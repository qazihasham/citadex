import { expect, test } from 'vitest'
import type { DeckSlide } from '../shared/deck'
import { checkedFields, fallbackSlide, isPlaceholderText, layoutSpecs, repeatsSlideStatement, stripSlideNumber, withFields } from './slides-layouts'

const base: DeckSlide = {
  layout: 'Text and picture', title: 'Trial results', notes: 'The results of the trial.', citations: [],
  bullets: [{ id: 'rate', text: 'The rate was 15%.', subBullets: [], citationMarkers: ['1'] }],
  picture: { kind: 'source-figure', src: 'citadex-media://figures/fig9', alt: 'Trial results',
    credit: 'Figure 9 · Rivera et al., 2024', reason: 'Shows the trial results.' },
}

test.each(['Text and picture', 'Picture and text', 'Picture with caption'] as const)('drops the picture when %s falls back to Bullets', layout => {
  const slide = fallbackSlide(base, layout, base.bullets)
  expect(slide).toMatchObject({ layout: 'Bullets', bullets: [{ text: 'The rate was 15%.', citationMarkers: ['1'] }] })
  expect(slide?.picture).toBeUndefined()
})

test('does not carry a selected picture into a filled Bullets slide', () => {
  const slide = withFields(base, 'Bullets', {})
  expect(slide.layout).toBe('Bullets')
  expect(slide.picture).toBeUndefined()
  expect(slide.bullets).toEqual(base.bullets)
})

test.each(['Text and picture', 'Picture and text', 'Picture with caption'] as const)('retains the selected picture on a filled %s slide', layout => {
  const slide = withFields(base, layout, layout === 'Picture with caption' ? { caption: 'Trial results' } : {})
  expect(slide.layout).toBe(layout)
  expect(slide.picture).toEqual(base.picture)
})

test('never offers the internal SourcePage layout to the Slides planner', () => {
  expect(Object.keys(layoutSpecs)).not.toContain('SourcePage')
})

test.each(['No results provided.', 'None', 'N/A', 'Not specified', 'No data', 'No results', 'No findings available.'])('%s is placeholder text', text => {
  expect(isPlaceholderText(text)).toBe(true)
})

test('a real heading that mentions results is not placeholder text', () => {
  expect(isPlaceholderText('Results on the held-out set')).toBe(false)
})

test('a Two columns heading that is placeholder text makes the layout fall back to Bullets', () => {
  const column = (heading: string) => ({ heading, bullets: ['The model reached 91% accuracy.', 'It ran on one GPU.'] })
  expect(checkedFields('Two columns', { columns: [column('Accuracy'), column('No results provided.')] })).toBeUndefined()
  const slide = fallbackSlide({ ...base, layout: 'Bullets', picture: undefined }, 'Two columns', base.bullets)
  expect(slide?.layout).toBe('Bullets')
})

test.each([
  ['Slide 8: HybridSense Feature Integration', 'HybridSense Feature Integration'],
  ['slide 3 - Data Foundations', 'Data Foundations'],
  ['Slide 12 — Closing Thoughts', 'Closing Thoughts'],
  ['Slide 7 – Architecture', 'Architecture'],
  ['8. Model Accuracy', 'Model Accuracy'],
  ['Slide rules in Practice', 'Slide rules in Practice'],
  ['3D sensing', '3D sensing'],
  ['2024 trends', '2024 trends'],
])('stripSlideNumber turns %s into %s', (title, expected) => {
  expect(stripSlideNumber(title)).toBe(expected)
})

test('repeatsSlideStatement applies the checker rule: 60% shared content words, 3 or more, same numbers', () => {
  expect(repeatsSlideStatement('RNN achieved (a) 93% F1 score on the test set.', 'The RNN achieved (a) 93% F1 score on test data.')).toBe(true)
  expect(repeatsSlideStatement('RNN achieved 93% F1 score on the test set.', 'RNN achieved 88% F1 score on the test set.')).toBe(false)
  expect(repeatsSlideStatement('The encoder reduces latency.', 'Training uses a large corpus of text.')).toBe(false)
})
