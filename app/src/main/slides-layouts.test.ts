import { expect, test } from 'vitest'
import type { DeckSlide } from '../shared/deck'
import { fallbackSlide, layoutSpecs, withFields } from './slides-layouts'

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
