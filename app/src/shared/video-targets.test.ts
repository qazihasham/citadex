import { expect, test } from 'vitest'
import { orderVideoReveals, videoSentenceCues, videoTargets } from './video-targets'
import type { DeckSlide } from './deck'
import type { VideoSentence } from './video'

const base = { title: 'Trial', bullets: [], citations: [], notes: '' }

test('Code Targets follow the notes explanation order, keep original ranges and never include omitted lines', () => {
  const slide: DeckSlide = { ...base, layout: 'Code', code: 'first\nsecond\n…\nfourth', language: 'python', lineNumbers: [1, 2, '…', 4], credit: 'Trial · 2',
    notes: '- General explanation.\n- Lines 4–4: Return the result.\n- Lines 1–2: Read the input.\n- Lines 3–3: Missing lines.' }
  const targets = videoTargets(slide, 2)
  expect(targets).toEqual([
    { spanId: 'slide-2-code', kind: 'code', text: slide.code },
    { spanId: 'slide-2-code-4-4', kind: 'code', text: 'Return the result.', lineRange: { start: 4, end: 4 } },
    { spanId: 'slide-2-code-1-2', kind: 'code', text: 'Read the input.', lineRange: { start: 1, end: 2 } },
  ])
  const cues = videoSentenceCues([{ type: 'laser', spanId: 'slide-2-code-4-4' }], targets)
  expect(cues).toEqual([
    { type: 'laser', spanId: 'slide-2-code-4-4', lineRange: { start: 4, end: 4 } },
    { type: 'highlight', spanId: 'slide-2-code-4-4', lineRange: { start: 4, end: 4 } },
  ])
})

test.each([
  [{ ...base, layout: 'Agenda', sections: [{ number: 1, title: 'One' }, { number: 2, title: 'Two' }] }, ['sections.0', 'sections.1']],
  [{ ...base, layout: 'Two columns', columns: [{ heading: 'Left', bullets: ['First', 'Second'] }, { heading: 'Right', bullets: ['Third'] }] }, ['columns.0.heading', 'columns.0.bullets.0', 'columns.0.bullets.1', 'columns.1.heading', 'columns.1.bullets.0']],
  [{ ...base, layout: 'Big number', figure: '15%', label: 'Rate', context: 'Measured rate' }, ['figure', 'context']],
  [{ ...base, layout: 'Cards', cards: [{ heading: 'Method', text: 'Trial' }, { heading: 'Result', text: 'Helped' }] }, ['cards.0', 'cards.1']],
  [{ ...base, layout: 'Cause and effect', cause: 'Training', effects: ['Helped', 'Changed'] }, ['cause', 'effects.0', 'effects.1']],
] satisfies [DeckSlide, string[]][])('persists stable text Targets in reading order for $0.layout', (slide, paths) => {
  const targets = videoTargets(slide, 1)
  expect(Object.keys(slide.spanIds!)).toEqual(paths)
  expect(targets.map(target => target.spanId)).toEqual(paths.map(path => slide.spanIds![path]))
  expect(videoTargets(slide, 8)).toEqual(targets)
})

test('reveals each reached part only once while pointing can return to earlier text', () => {
  const targets = [{ spanId: 'a', kind: 'bullets', text: 'A' }, { spanId: 'b', kind: 'bullets', text: 'B' }]
  const sentences: VideoSentence[] = [
    { id: '1', text: 'B', kind: 'connective', citations: [], cues: [], revealSpanIds: ['b'] },
    { id: '2', text: 'A', kind: 'connective', citations: [], cues: [{ type: 'laser', spanId: 'a' }], revealSpanIds: ['a'] },
  ]
  orderVideoReveals(sentences, targets)
  expect(sentences.map(sentence => sentence.revealSpanIds)).toEqual([['a', 'b'], []])
  expect(sentences[1].cues).toEqual([{ type: 'laser', spanId: 'a' }])
})

test('a Source page offers its text spans as Targets, in order, and nothing on an image-only page', () => {
  const page: DeckSlide = { ...base, layout: 'SourcePage', title: 'Study · page 2', pageNumber: 2, image: 'p.png', width: 100, height: 100, imageOnly: false,
    spans: [{ id: 'page-2-span-1', text: 'One', box: { x: 0, y: 0, width: 1, height: 1 } }, { id: 'page-2-span-2', text: 'Two', box: { x: 0, y: 2, width: 1, height: 1 } }] }
  const targets = videoTargets(page, 4)
  expect(targets.map(target => [target.spanId, target.text])).toEqual([['page-2-span-1', 'One'], ['page-2-span-2', 'Two']])
  // The same ids are the Targets for cues, so a laser on a page span survives validation.
  expect(videoSentenceCues([{ type: 'laser', spanId: 'page-2-span-2' }, { type: 'laser', spanId: 'page-9-span-1' }], targets)).toEqual([{ type: 'laser', spanId: 'page-2-span-2' }])
  expect(videoTargets({ ...page, imageOnly: true, spans: [] }, 4)).toEqual([])
  expect(videoTargets({ ...page, imageOnly: true }, 4)).toEqual([])
})
