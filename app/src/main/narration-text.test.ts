import { expect, test } from 'vitest'
import type { DeckSlide } from '../shared/deck'
import { videoTargets } from '../shared/video-targets'
import type { LedgerClaim } from './source-ledger'
import { cleanSpokenText, hasMarkup } from './narration-text'
import { checkNarration, writeNarration, type PlannedSlide } from './video-narration'

// The exact strings found in real runs.
const pptxText = 'Benchmarking <span style="color:red">[laser: page-19-span-5] <span style="color:blue">[emphasis: page-19-span-1] using the pilot results shows gains.'
const pdfText = 'The study indicates {spanId: page-14-span-1} that visual properties shift per burning type.'

test('cue tags, HTML and span ids are taken out of a sentence and the cues they named are kept', () => {
  expect(cleanSpokenText(pptxText)).toEqual({ text: 'Benchmarking using the pilot results shows gains.',
    cues: [{ type: 'laser', spanId: 'page-19-span-5' }, { type: 'emphasis', spanId: 'page-19-span-1' }] })
  expect(cleanSpokenText(pdfText)).toEqual({ text: 'The study indicates that visual properties shift per burning type.', cues: [{ type: 'laser', spanId: 'page-14-span-1' }] })
  expect(cleanSpokenText('It reads [highlight=page-3-span-2] the line <b>aloud</b> and {laser: slide-4-bullets-0} moves on page-3-span-9.')).toEqual({
    text: 'It reads the line aloud and moves on.',
    cues: [{ type: 'highlight', spanId: 'page-3-span-2' }, { type: 'laser', spanId: 'slide-4-bullets-0' }, { type: 'laser', spanId: 'page-3-span-9' }] })
})

test('plain sentences, including ones that quote brackets or braces, are left exactly as they are', () => {
  for (const text of ['The rate rose to 15% [1] in the trial.', 'The loop body is { x += 1 } for each step.', 'Use a < b when sorting, and a > b otherwise.', 'The laser pointer is a tool, and emphasis matters.']) {
    expect(hasMarkup(text)).toBe(false)
    expect(cleanSpokenText(text)).toEqual({ text, cues: [] })
  }
  for (const text of [pptxText, pdfText, 'Say <br/> this', '[laser] now', 'See page-2-span-1 here']) expect(hasMarkup(text)).toBe(true)
})

const slide: DeckSlide = { layout: 'SourcePage', title: 'Benchmarking', bullets: [], citations: [], notes: '', pageNumber: 19, image: 'p.png', width: 1920, height: 1080, imageOnly: false,
  spans: ['Benchmarking', 'Pilot results', 'Gains', 'Costs', 'Next steps'].map((text, index) => ({ id: `page-19-span-${index + 1}`, text, box: { x: 0, y: index * 50, width: 400, height: 40 } })) }
const claim: LedgerClaim = { id: 'c1', sourceId: 'deck', sourceTitle: 'Deck', location: { type: 'page', number: 19 }, passageText: 'Pilot results show gains.', quote: 'Pilot results show gains.', claim: 'Pilot results show gains.' }
const page: PlannedSlide = { slideIndex: 18, slide, claims: [claim], budget: 40, targets: videoTargets(slide, 18).map(target => ({ ...target, claimIds: ['c1'] })) }
const draft = (...texts: string[]) => ({ sentences: texts.map(text => ({ kind: 'factual', text, claimIds: ['c1'] })) })

test('a page sentence with marks in its words is spoken without them and points where it named', () => {
  const [first, second] = checkNarration(draft(pptxText, pdfText), page, [])
  expect(first.text).toBe('Benchmarking using the pilot results shows gains.')
  expect(first.cues).toEqual([{ type: 'laser', spanId: 'page-19-span-5' }, { type: 'emphasis', spanId: 'page-19-span-1' }])
  // The second names a span of another page: the words are cleaned, and the cue falls back to the line it shares words with.
  expect(second.text).toBe('The study indicates that visual properties shift per burning type.')
  expect(second.cues.every(cue => cue.spanId.startsWith('page-19-span-'))).toBe(true)
  for (const sentence of [first, second]) expect(hasMarkup(sentence.text)).toBe(false)
})

test('a sentence that is only marks is dropped, and a mark may not point off the page', () => {
  const kept = checkNarration(draft('<span style="color:red">[laser: page-19-span-2]', '{spanId: page-19-span-1}', 'Results page-4-span-1 improved overall for everyone involved.'), page, [])
  expect(kept.map(sentence => sentence.text)).toEqual(['Results improved overall for everyone involved.'])
  expect(kept[0].cues.every(cue => cue.spanId.startsWith('page-19-span-'))).toBe(true)
})

test('the regular Video Job gets the same guard: a slide sentence never keeps tags or marks, and a recovered cue only counts on that slide', () => {
  const bullets: DeckSlide = { layout: 'Bullets', title: 'Costs', notes: '', citations: [], bullets: [{ id: 'cost', text: 'Costs fell by half', spanId: 'slide-2-bullets-0', subBullets: [] }] }
  const other: LedgerClaim = { ...claim, id: 'c2', quote: 'Spending differs by site.', claim: 'Spending differs by site.', passageText: 'Spending differs by site.' }
  const item: PlannedSlide = { slideIndex: 2, slide: bullets, claims: [claim, other], budget: 40, targets: videoTargets(bullets, 2).map(target => ({ ...target, claimIds: ['c1', 'c2'] })) }
  const [sentence, off] = checkNarration({ sentences: [
    { kind: 'factual', text: 'Costs fell by half {laser: slide-2-bullets-0} in the trial.', claimIds: ['c1'] },
    { kind: 'factual', text: 'Spending <i>varied</i> {laser: slide-9-bullets-0} noticeably between sites.', claimIds: ['c2'] },
  ] }, item, [])
  expect(sentence.text).toBe('Costs fell by half in the trial.')
  expect(sentence.cues).toEqual([{ type: 'laser', spanId: 'slide-2-bullets-0' }])
  expect(off.text).toBe('Spending varied noticeably between sites.')
  expect(off.cues.every(cue => cue.spanId === 'slide-2-bullets-0')).toBe(true)
  for (const kept of [sentence, off]) expect(hasMarkup(kept.text)).toBe(false)
})

test('the writer is told, in the prompt and in the schema, that sentence text holds no marks', async () => {
  const requests: { schema: string; prompt: string }[] = []
  const regular: DeckSlide = { layout: 'Bullets', title: 'Costs', notes: '', citations: [], bullets: [{ id: 'cost', text: 'Costs fell by half', spanId: 'slide-2-bullets-0', subBullets: [] }] }
  for (const item of [page, { ...page, slide: regular, targets: videoTargets(regular, 2).map(target => ({ ...target, claimIds: ['c1'] })) }]) {
    await writeNarration(item, 'Standard', [], async request => {
      requests.push({ schema: JSON.stringify(request.response_format), prompt: String(request.messages[0].content) })
      return draft('Pilot results show gains.')
    })
  }
  expect(requests.length).toBeGreaterThanOrEqual(2)
  for (const request of requests) {
    expect(request.schema).toContain('Plain spoken words only: no tags, brackets, braces, span ids or cue names.')
    // A pattern in the schema makes llama-server fail on the model's own output format, so none is used.
    expect(request.schema).not.toContain('"pattern"')
  }
  expect(requests[0].prompt).toContain('The marks go ONLY in cues')
  expect(requests[0].prompt).toContain('never with span ids, tags, brackets, braces')
})
