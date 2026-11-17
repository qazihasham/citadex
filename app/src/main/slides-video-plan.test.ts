import { expect, test } from 'vitest'
import type { LedgerClaim } from './source-ledger'
import type { VideoSentence } from '../shared/video'
import { addReadOuts, assignClaims, briefPagesWarning, cleanSourceTitle, deckTitle, fallbackPageClaims, MAX_DECK_CLAIMS_PER_PAGE, pageTitle, readOutPieces, sharePageWords } from './slides-video-plan'

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

test('time sharing: words follow how much is on each page and always add up to the total', () => {
  const budgets = sharePageWords([
    { words: 40, hasClaims: true }, { words: 80, hasClaims: true }, { words: 40, hasClaims: true },
  ], 300)
  expect(sum(budgets)).toBe(300)
  expect(budgets[1]).toBeGreaterThan(budgets[0])
  expect(budgets[0]).toBe(budgets[2])
  expect(budgets).toEqual([75, 150, 75])
})

test('time sharing: an image-only or near-empty page keeps a floor, so it still gets a sentence or two', () => {
  const budgets = sharePageWords([
    { words: 0, hasClaims: true }, { words: 3, hasClaims: true }, { words: 100, hasClaims: true },
  ], 600)
  expect(sum(budgets)).toBe(600)
  // The floor is 30 words of weight against 30 + 30 + 100: each near-empty page gets 3/16 of the time, not nothing.
  expect(budgets).toEqual([113, 112, 375])
})

test('time sharing: a cap stops one dense page taking everything', () => {
  const budgets = sharePageWords([
    { words: 5000, hasClaims: true }, { words: 120, hasClaims: true }, { words: 120, hasClaims: true },
  ], 360)
  expect(budgets).toEqual([120, 120, 120])
})

test('time sharing: pages without claims get a short line and their words go to the pages that can use them', () => {
  const budgets = sharePageWords([
    { words: 60, hasClaims: false }, { words: 60, hasClaims: true }, { words: 60, hasClaims: true },
  ], 600)
  expect(sum(budgets)).toBe(600)
  expect(budgets[0]).toBeLessThanOrEqual(12)
  expect(budgets[1]).toBe(budgets[2])
  expect(budgets[1]).toBeGreaterThan(200)
})

test('time sharing: a page with neither text nor claims is silent and takes no part in the sharing', () => {
  expect(sharePageWords([{ words: 0, hasClaims: false }, { words: 40, hasClaims: true }], 100)).toEqual([0, 100])
})

test('time sharing: a deck of text pages keeps every page near its share, and a 25-word page still gets well over 30 words in a 10-minute video', () => {
  const words = [30, 95, 77, 25, 60, 41, 42, 38, 70, 38, 90, 55, 45, 60, 48, 52, 26, 65, 33, 120, 40]
  const budgets = sharePageWords(words.map(count => ({ words: count, hasClaims: true })), 1500 - 17)
  expect(sum(budgets)).toBe(1500 - 17)
  // Narration is cut at 1.25 times a page's budget, so even the densest page stays under 15% of the script.
  expect(Math.max(...budgets) * 1.25 / 1500).toBeLessThan(0.15)
  for (const [index, count] of words.entries()) if (count >= 25) expect(budgets[index]).toBeGreaterThanOrEqual(35)
})

test('time sharing: nothing to share, or no page with claims, is handled', () => {
  expect(sharePageWords([], 100)).toEqual([])
  expect(sharePageWords([{ words: 10, hasClaims: true }], 0)).toEqual([0])
  expect(sum(sharePageWords([{ words: 10, hasClaims: false }, { words: 10, hasClaims: false }], 100))).toBeLessThanOrEqual(24)
})

const claim = (id: string, sourceId: string, number: number, text: string): LedgerClaim => ({
  id, sourceId, sourceTitle: sourceId, location: { type: 'page', number }, passageText: text, quote: text, claim: text,
})
const pages = [
  { number: 1, text: 'Gradient descent optimizes neural network weights' },
  { number: 2, text: 'Learning rate schedules and warmup steps' },
  { number: 3, text: '' },
]

test('claims: a deck claim goes to the page in its location, whatever its words', () => {
  const owned = assignClaims(pages, [claim('c1', 'deck', 3, 'Unrelated figure caption'), claim('c2', 'deck', 1, 'Anything')], 'deck')
  expect(owned.map(list => list.map(item => item.id))).toEqual([['c2'], [], ['c1']])
  expect(assignClaims(pages, [claim('c1', 'deck', 9, 'Beyond the last page')], 'deck').flat()).toEqual([])
})

test('claims: another Source adds detail to the page whose text it overlaps most', () => {
  const owned = assignClaims(pages, [
    claim('c1', 'paper', 4, 'Warmup steps raise the learning rate gradually'),
    claim('c2', 'paper', 7, 'Gradient descent updates neural network weights each step'),
  ], 'deck')
  expect(owned.map(list => list.map(item => item.id))).toEqual([['c2'], ['c1'], []])
})

test('claims: a claim that overlaps no page, or only one word, is left out; a page takes at most a few extras', () => {
  const none = assignClaims(pages, [claim('c1', 'paper', 1, 'Completely different topic'), claim('c2', 'paper', 1, 'Learning matters')], 'deck')
  expect(none.flat()).toEqual([])
  const many = assignClaims(pages, Array.from({ length: 6 }, (_, i) => claim(`c${i + 1}`, 'paper', i, 'Gradient descent optimizes neural network weights')), 'deck')
  expect(many[0]).toHaveLength(3)
  // The rest overlap no other page, so they are left out, not forced onto one.
  expect(many[1]).toHaveLength(0)
})

test('claims: a tie goes to the page with fewer claims, then the earlier page', () => {
  const twins = [{ number: 1, text: 'Cell membrane transport proteins' }, { number: 2, text: 'Cell membrane transport proteins' }]
  const owned = assignClaims(twins, [claim('c1', 'paper', 1, 'Membrane transport proteins'), claim('c2', 'paper', 1, 'Cell membrane transport')], 'deck')
  expect(owned.map(list => list.map(item => item.id))).toEqual([['c1'], ['c2']])
})

test('claims: a page takes at most a few claims of its own deck', () => {
  const claims = Array.from({ length: 7 }, (_, i) => claim(`c${i + 1}`, 'deck', 1, `Finding number ${i + 1}`))
  expect(assignClaims(pages, claims, 'deck')[0].map(item => item.id)).toEqual(['c1', 'c2', 'c3', 'c4'].slice(0, MAX_DECK_CLAIMS_PER_PAGE))
})

test('a text page the ledger found nothing in gets claims made of its own lines, quoted from its own text', () => {
  const deckPages = [
    { number: 1, text: ['Unity engine drives scenes', 'Interactive training scenes today', 'Physics based fire simulation', 'Evacuation route practice daily', 'Trainees repeat every drill', 'Scores appear after each run'].join('\n') },
    { number: 2, text: 'Results' },
    { number: 3, text: '' },
    { number: 4, text: 'Costs and next steps for the pilot programme in two regional stations this year' },
  ]
  const own = fallbackPageClaims(deckPages, [claim('c1', 'deck', 4, 'Anything')], { sourceId: 'deck', title: 'Lecture' })
  // Page 4 has a ledger claim, page 3 has no text, page 2 is a one-word heading: only page 1 gets claims.
  expect(own.every(item => item.location.number === 1 && item.sourceId === 'deck' && item.sourceTitle === 'Lecture')).toBe(true)
  expect(own.length).toBeGreaterThanOrEqual(2)
  expect(own.length).toBeLessThanOrEqual(MAX_DECK_CLAIMS_PER_PAGE)
  const passage = 'Unity engine drives scenes Interactive training scenes today Physics based fire simulation Evacuation route practice daily Trainees repeat every drill Scores appear after each run'
  for (const item of own) {
    expect(item.passageText).toBe(passage)
    expect(passage).toContain(item.quote)
    expect(item.claim.endsWith('.')).toBe(true)
  }
  expect(own.map(item => item.quote).join(' ')).toBe(passage)
})

test('a long text page is cut into at most the per-page number of claims, and a short tail joins the one before', () => {
  const lines = Array.from({ length: 30 }, (_, i) => `line ${i} has four words`)
  const own = fallbackPageClaims([{ number: 5, text: lines.join('\n') }], [], { sourceId: 'deck', title: 'Lecture' })
  expect(own).toHaveLength(MAX_DECK_CLAIMS_PER_PAGE)
  expect(own.map(item => item.quote).join(' ')).toBe(lines.join(' '))
})

test('a page is titled by its first line, or "Page N" when it has no text', () => {
  expect(pageTitle({ number: 2, text: 'Results overview\nAccuracy rose' })).toBe('Results overview')
  expect(pageTitle({ number: 5, text: '' })).toBe('Page 5')
  expect(pageTitle({ number: 5, text: '   \n ' })).toBe('Page 5')
  expect(pageTitle({ number: 1, text: 'x'.repeat(200) })).toHaveLength(80)
})

test('warns, without blocking, when a deck has more than 4 pages per minute', () => {
  expect(briefPagesWarning(40, 10)).toBeUndefined()
  expect(briefPagesWarning(41, 10)).toContain('41 pages')
  expect(briefPagesWarning(41, 10)).toContain('brief')
  expect(briefPagesWarning(5, 1)).toContain('5 pages in 1 minute')
})

const wordsOf = (count: number, tag: string) => Array.from({ length: count }, (_, i) => `${tag}${i}`).join(' ')
const said = (text: string): VideoSentence => ({ id: '', kind: 'factual', text, citations: [], cues: [], revealSpanIds: [] })
const readPage = (number: number, lines: string[]) => ({ number, text: lines.join('\n'), spans: lines.map((text, index) => ({ id: `page-${number}-span-${index + 1}`, text })) })
const count = (sentences: VideoSentence[]) => sentences.reduce((sum, sentence) => sum + sentence.text.split(/\s+/).length, 0)

test('read-out pieces are the page lines after the title, grouped to a sentence, with what the narration already said last', () => {
  const page = readPage(15, ['Fire System - Not all objects must burn', 'Objects that are inflammable or with very high barrier values will not burn unless their', 'flammability conditions are met.'])
  const pieces = readOutPieces(page, ['Specifically, highly inflammable objects resist burning.'])
  expect(pieces).toEqual([{ text: 'Objects that are inflammable or with very high barrier values will not burn unless their flammability conditions are met.', spanId: 'page-15-span-2' }])
  // Said already (70% of its words): it is still the page's own text, so it stays available, after anything not yet said.
  expect(readOutPieces(page, ['Objects that are inflammable or with very high barrier values will not burn unless flammability conditions are met.']).map(piece => piece.spanId)).toEqual(['page-15-span-2'])
  const two = readPage(3, ['Title', 'Alpha beta gamma delta epsilon zeta.', 'Eta theta iota kappa lambda omicron.'])
  expect(readOutPieces(two, ['Alpha beta gamma delta epsilon zeta said again']).map(piece => piece.text)).toEqual(['Eta theta iota kappa lambda omicron.', 'Alpha beta gamma delta epsilon zeta.'])
  // A title-only page has nothing but its title.
  expect(readOutPieces(readPage(5, ['Methodology']), [])).toEqual([])
  // Lines with no full stop are cut at about 20 words.
  const list = readPage(2, ['Title', ...Array.from({ length: 12 }, (_, i) => `item${i} alpha${i} beta${i} gamma${i}`)])
  expect(readOutPieces(list, []).map(piece => piece.text.split(' ').length)).toEqual([20, 20, 8])
})

test('a text page under its minimum is read out until it has the minimum, with each sentence quoting the page and a highlighter on its line', () => {
  const page = readPage(15, ['Fire System - Not all objects must burn', 'Objects that are inflammable or with very high barrier values will not burn unless their', 'flammability conditions are met.'])
  const chapters = [[said('Specifically, highly inflammable objects resist burning without meeting strict conditions.')]]
  addReadOuts(chapters, [page], [45], { minimumWords: 30, source: { sourceId: 'deck', title: 'Lecture' } })
  expect(chapters[0]).toHaveLength(2)
  expect(count(chapters[0])).toBeGreaterThanOrEqual(30)
  const added = chapters[0][1]
  expect(added.text).toBe('The slide reads: Objects that are inflammable or with very high barrier values will not burn unless their flammability conditions are met.')
  expect(added.cues).toEqual([{ type: 'highlight', spanId: 'page-15-span-2' }])
  expect(added.citations).toEqual([{ sourceId: 'deck', quote: 'Objects that are inflammable or with very high barrier values will not burn unless their flammability conditions are met.',
    passage: { page: 15, text: 'Fire System - Not all objects must burn Objects that are inflammable or with very high barrier values will not burn unless their flammability conditions are met.' } }])
  expect(added.citations[0].passage.text).toContain(added.citations[0].quote)
})

test('the minimum never reads past what the page says, and never past a page budget that is lower', () => {
  const chapters = [[], []] as VideoSentence[][]
  addReadOuts(chapters, [readPage(1, ['Title', 'Short line.']), readPage(2, ['Title', `${wordsOf(20, 'x')}`, `${wordsOf(20, 'y')}`, `${wordsOf(20, 'z')}`])], [100, 10],
    { minimumWords: 30, source: { sourceId: 'deck', title: 'Lecture' } })
  expect(chapters[0]).toHaveLength(1)
  // A budget of 10 words stops after the first piece that reaches it.
  expect(chapters[1]).toHaveLength(1)
})

test('a page the writer broke into fragments is still read out to its minimum, even though the narration used all of its words', () => {
  // Page 13 of a real deck: 28 words of text; the writer said the same things in four fragments (23 words), so every line counts as "said".
  const page = readPage(13, ['Fire System - Fire Liveliness', 'Fire liveliness may vary depending on the type of object that is burning, the state of the', 'object, fuel value, and firepower value.'])
  const chapters = [[said('The study explains that fire liveliness'), said('Depends on the burning object type'), said('Its current state, fuel value,'), said('And the overall firepower value involved.')]]
  expect(count(chapters[0])).toBe(23)
  addReadOuts(chapters, [page], [45], { minimumWords: 30, source: { sourceId: 'deck', title: 'Lecture' } })
  expect(count(chapters[0])).toBeGreaterThanOrEqual(30)
  expect(chapters[0].at(-1)!.text.startsWith('The slide reads: Fire liveliness may vary')).toBe(true)
})

test('the deck title is the lines set largest at the top of page 1, else the Source title without its file name', () => {
  const span = (text: string, y: number, height: number) => ({ text, box: { y, height } })
  const titled = { spans: [span('Developing a VR-based Training', 134, 105.6), span('Platform for Emergency Fire', 261, 105.6), span('Handling Services Using Unity 3D', 387, 105.6),
    span('Muhammad Hasham Qazi (HU), Dr. Farhan Khan (HU),', 604, 40)] }
  expect(deckTitle(titled, 'Copy of VR Firefighting FIT Conference Slides')).toBe('Developing a VR-based Training Platform for Emergency Fire Handling Services Using Unity 3D')
  // Out of order spans are read top to bottom; a page with no contrast or no text uses the Source title, cleaned.
  expect(deckTitle({ spans: [...titled.spans].reverse() }, 'x')).toBe('Developing a VR-based Training Platform for Emergency Fire Handling Services Using Unity 3D')
  expect(deckTitle({ spans: [span('One', 0, 40), span('Two', 50, 40)] }, 'Copy of Lecture notes.pptx')).toBe('Lecture notes')
  expect(deckTitle({ spans: [] }, 'Trial report.pdf')).toBe('Trial report')
  expect(deckTitle(undefined, 'Trial report')).toBe('Trial report')
  expect(deckTitle({ spans: [span('?', 0, 90), span('body', 50, 40)] }, 'Fallback title.PDF')).toBe('Fallback title')
})

test('a Source title loses its extension and a leading Copy of, and nothing else', () => {
  expect(cleanSourceTitle('Copy of VR Firefighting FIT Conference Slides.pptx')).toBe('VR Firefighting FIT Conference Slides')
  expect(cleanSourceTitle('copy of  Notes_2026.PDF')).toBe('Notes 2026')
  expect(cleanSourceTitle('Copying methods in practice')).toBe('Copying methods in practice')
  expect(cleanSourceTitle('Trial.pdf summary')).toBe('Trial.pdf summary')
})
