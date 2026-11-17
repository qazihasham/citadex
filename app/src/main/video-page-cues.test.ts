import { expect, test } from 'vitest'
import type { DeckSlide } from '../shared/deck'
import type { VideoNarration } from '../shared/video'
import { videoTargets } from '../shared/video-targets'
import type { LedgerClaim } from './source-ledger'
import { checkNarration, expandNarration, pageCues, trimNarration, writeNarration, type PlannedSlide } from './video-narration'

const spans = ['Training platform overview', 'Unity engine builds the scene', 'Fire extinguisher costs 25 dollars', 'Participants practise evacuation routes', 'Results']
const slide: DeckSlide = { layout: 'SourcePage', title: 'Training platform overview', bullets: [], citations: [], notes: '', pageNumber: 2, image: 'page.png', width: 1920, height: 1080,
  imageOnly: false, spans: spans.map((text, index) => ({ id: `page-2-span-${index + 1}`, text, box: { x: 0, y: index * 50, width: 500, height: 40 } })) }
const claim = (id: string, text: string): LedgerClaim => ({ id, sourceId: 'deck', sourceTitle: 'Deck', location: { type: 'page', number: 2 }, passageText: text, quote: text, claim: text })
const claims = [claim('c1', 'The platform is built with the Unity engine.'), claim('c2', 'A fire extinguisher costs 25 dollars.')]
function plan(budget = 60): PlannedSlide {
  return { slideIndex: 1, slide, claims, budget, targets: videoTargets(slide, 1).map(target => ({ ...target, claimIds: ['c1', 'c2'] })) }
}
const draft = (...sentences: { text: string; claimIds?: string[]; cues?: unknown }[]) => ({ sentences: sentences.map(sentence => ({ kind: 'factual', claimIds: ['c1'], ...sentence })) })

test('a sentence the writer says is about a later line gets its cue on that line, not on the first one', () => {
  const [first, second] = checkNarration(draft(
    { text: 'The platform opens with an overview of what it trains.', cues: [{ type: 'laser', spanId: 'page-2-span-1' }] },
    { text: 'Each extinguisher is priced low enough for every site.', claimIds: ['c2'], cues: [{ type: 'laser', spanId: 'page-2-span-3' }] },
  ), plan(), [])
  expect(first.cues).toEqual([{ type: 'laser', spanId: 'page-2-span-1' }])
  expect(second.cues).toEqual([{ type: 'laser', spanId: 'page-2-span-3' }])
})

test('the writer can mix a laser, a ring and a highlighter; a mark on a line of another page is dropped', () => {
  const [a, b, c, d] = checkNarration(draft(
    { text: 'The overview introduces the platform.', cues: [{ type: 'laser', spanId: 'page-2-span-1' }] },
    { text: 'Its cost is the number to remember.', claimIds: ['c2'], cues: [{ type: 'emphasis', spanId: 'page-2-span-3' }] },
    { text: 'The page then reads, participants practise evacuation routes.', claimIds: ['c1'], cues: [{ type: 'highlight', spanId: 'page-2-span-4' }] },
    { text: 'A final remark about outcomes.', claimIds: ['c1'], cues: [{ type: 'laser', spanId: 'page-9-span-1' }, { type: 'ring', spanId: 'page-2-span-5' }] },
  ), plan(), [])
  expect([a, b, c].flatMap(sentence => sentence.cues.map(cue => cue.type))).toEqual(['laser', 'emphasis', 'highlight'])
  // A highlighter on a page line marks the whole line, so it carries no phrase.
  expect(c.cues).toEqual([{ type: 'highlight', spanId: 'page-2-span-4' }])
  expect(d.cues.every(cue => cue.spanId.startsWith('page-2-span-'))).toBe(true)
})

test('a writer that names no line still gets cues on the line each sentence is about, with a ring for a number and a highlighter for a read-out line', () => {
  const [intro, builds, cost, reads] = checkNarration(draft(
    { text: 'Here is how the training platform is organised.' },
    { text: 'The scene is built with the Unity engine.', claimIds: ['c1'] },
    { text: 'A fire extinguisher is priced at 25 dollars here.', claimIds: ['c2'] },
    { text: 'Participants practise evacuation routes.', claimIds: ['c1'] },
  ), plan(), [])
  expect(intro.cues).toEqual([{ type: 'laser', spanId: 'page-2-span-1' }])
  expect(builds.cues).toEqual([{ type: 'laser', spanId: 'page-2-span-2' }])
  expect(cost.cues).toEqual([{ type: 'emphasis', spanId: 'page-2-span-3' }])
  expect(reads.cues).toEqual([{ type: 'highlight', spanId: 'page-2-span-4' }])
  expect(new Set([builds, cost, reads].map(sentence => sentence.cues[0].spanId)).size).toBe(3)
})

test('only the first sentence of a page may point at its title when it matches no line; later sentences leave the page alone', () => {
  const targets = plan().targets
  expect(pageCues(undefined, 'Something general entirely.', targets, true)).toEqual([{ type: 'laser', spanId: 'page-2-span-1' }])
  expect(pageCues(undefined, 'Something general entirely.', targets, false)).toEqual([])
  expect(pageCues(undefined, 'Anything', [], true)).toEqual([])
  const many = pageCues([{ type: 'laser', spanId: 'page-2-span-1' }, { type: 'emphasis', spanId: 'page-2-span-2' }, { type: 'highlight', spanId: 'page-2-span-4' }], 'x', targets, false)
  expect(many).toHaveLength(2)
})

test('a page needs no Target revealed, so writing never retries or invents Next lines for lines it did not mention', async () => {
  let calls = 0
  const sentences = await writeNarration(plan(), 'Standard', [], async () => { calls++; return draft({ text: 'The platform is built with the Unity engine.', claimIds: ['c1'] }) })
  expect(calls).toBe(1)
  expect(sentences).toHaveLength(1)
  expect(sentences[0].cues[0].spanId).toBe('page-2-span-2')
})

test('a page is trimmed from its end to 1.25 times its budget but always keeps a sentence', () => {
  const sentence = (text: string) => ({ id: '', kind: 'factual' as const, text, citations: [], cues: [], revealSpanIds: [] })
  const words = (count: number) => Array.from({ length: count }, (_, i) => `word${i}`).join(' ')
  const kept = trimNarration([sentence(words(20)), sentence(words(20)), sentence(words(20))], plan(40))
  expect(kept).toHaveLength(2)
  expect(trimNarration([sentence(words(200))], plan(10))).toHaveLength(1)
})

test('the writer is asked for cues and shown only the id and text of each line', async () => {
  const requests: string[] = []
  await writeNarration(plan(), 'Standard', [], async request => {
    requests.push(JSON.stringify(request.response_format))
    requests.push(String(request.messages[0].content))
    return draft({ text: 'The platform is built with the Unity engine.' })
  })
  expect(requests[0]).toContain('"emphasis"')
  expect(requests[1]).toContain('laser')
  // The writer is told to go through the page line by line and to use its budget (at least 80% of 60 words).
  expect(requests[1]).toContain('Go through the page')
  expect(requests[1]).toContain('at least 48 words')
  expect(requests[1]).toContain('{"spanId":"page-2-span-3","text":"Fire extinguisher costs 25 dollars"}')
  expect(requests[1]).not.toContain('claimIds":["c1","c2"]')
})

test('expansion on a page adds sentences with their own cues', async () => {
  const item = plan(80)
  const narration: VideoNarration[] = [{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [] }]
  await expandNarration({ slides: [item], fixedWords: 0, welcomeWords: 0, targetWords: 80 }, narration, 'Standard', async () =>
    draft({ text: 'The Unity engine runs every scene of the platform and its training exercises.', claimIds: ['c1'] }))
  expect(narration[1].sentences).toHaveLength(1)
  expect(narration[1].sentences[0].cues).toEqual([{ type: 'laser', spanId: 'page-2-span-2' }])
})

test('once the length goal is met expansion stops, except for a text page still under its minimum words', async () => {
  const dense: PlannedSlide = { ...plan(200), slideIndex: 1 }
  const short: PlannedSlide = { ...plan(80), slideIndex: 2 }
  const bullets: PlannedSlide = { ...plan(80), slideIndex: 3, slide: { layout: 'Bullets', title: 'Bullets', bullets: [], citations: [], notes: '' } as DeckSlide, targets: [] }
  const words = (count: number, tag: string) => Array.from({ length: count }, (_, i) => `${tag}${i}`).join(' ')
  const sentence = (text: string) => ({ id: '', kind: 'factual' as const, text, citations: [], cues: [], revealSpanIds: [] })
  // The first page already has 180 words, past the whole goal; the second has 5 words; a non-page slide is also short.
  const narration: VideoNarration[] = [{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [sentence(words(180, 'alpha'))] },
    { slideIndex: 2, sentences: [sentence(words(5, 'beta'))] }, { slideIndex: 3, sentences: [sentence(words(5, 'gamma'))] }]
  const asked: number[] = []
  await expandNarration({ slides: [dense, short, bullets], fixedWords: 0, welcomeWords: 0, targetWords: 100 }, narration, 'Standard', async index => {
    asked.push(index)
    return draft({ text: 'The platform is built with the Unity engine in many careful and well documented steps today.', claimIds: ['c1'] })
  })
  expect([...new Set(asked)]).toEqual([2])
  expect(narration[2].sentences.length).toBeGreaterThan(1)
  expect(narration[3].sentences).toHaveLength(1)
})
