import { expect, test } from 'vitest'
import { allocateBudgets, checkNarration, claimContext, planNarration, writeNarration, trimNarration, expandNarration, writeEnding, repeatedSentence, spreadCues } from './video-narration'
import type { LlamaChatRequest } from './llama-server'
import type { Deck } from '../shared/deck'
import type { LedgerClaim } from './source-ledger'
import type { VideoSentence } from '../shared/video'

const claims: LedgerClaim[] = ['Practice improved recall.', 'A separate group checked retention.'].map((claim, i) => ({
  id: `c${i + 1}`, claim, quote: claim, sourceId: 'synthetic', sourceTitle: 'Practice',
  location: { type: 'page', number: 1 }, passageText: claim,
}))
const citations = claims.map((claim, i) => ({ marker: String(i + 1), label: 'Practice', sourceId: claim.sourceId,
  citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 1, text: claim.claim } },
}))
const deck: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [
  { layout: 'Title', title: 'Practice', notes: '', bullets: [], citations },
  { layout: 'Bullets', title: 'Recall', notes: '', bullets: [{ id: 'recall', text: claims[0].claim, subBullets: [], citationMarkers: ['1'] }], citations: citations.slice(0, 1) },
  { layout: 'Bullets', title: 'Retention', notes: '', bullets: [{ id: 'retention', text: claims[1].claim, subBullets: [], citationMarkers: ['2'] }], citations },
] }

test('plan assigns each claim to one content slide, maps Targets and budgets the whole length before writing', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  expect(plan.slides.map(slide => slide.claims.map(claim => claim.id))).toEqual([[], ['c1'], ['c2']])
  expect(plan.slides[2].targets[0].claimIds).toEqual(['c2'])
  expect(plan.slides.reduce((sum, slide) => sum + slide.budget, 0) + plan.fixedWords).toBe(750)
})

test('plan gives a claim to the slide whose Target cites it, then to the slide owning the fewest claims', () => {
  const marked = ['alpha', 'beta', 'gamma'].map((word, i) => ({ ...claims[0], id: `m${i}`, claim: `Marked ${word} finding.`, quote: `Marked ${word} finding.` }))
  const loose = ['Loose delta observation.', 'Loose epsilon observation.'].map((claim, i) => ({ ...claims[0], id: `l${i}`, claim, quote: claim }))
  const all = [...marked, ...loose]
  const cited = all.map((claim, i) => ({ marker: String(i + 1), label: 'Practice', sourceId: claim.sourceId,
    citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 1, text: claim.claim } } }))
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [['1', '2', '3'], []].map((markers, i) => ({
    layout: 'Bullets' as const, title: `Part ${i}`, notes: '', citations: cited,
    bullets: [{ id: `point-${i}`, text: `Point ${i}`, subBullets: [], citationMarkers: markers }],
  })) }
  const plan = planNarration(source, all, 5, '00000000')
  // m2 stays with the slide whose Target cites it although that slide already owns more; loose claims go to the emptier slide.
  expect(plan.slides.map(slide => slide.claims.map(claim => claim.id))).toEqual([['m0', 'm1', 'm2'], ['l0', 'l1']])
})

test('budgets sum to the words available, stay within 0.6–1.4 of the average and keep claimless slides short', () => {
  const item = (claimCount: number, targetCount: number) => ({ slideIndex: 0, slide: deck.slides[1], budget: 0,
    claims: claims.slice(0, 1).flatMap(claim => Array.from({ length: claimCount }, () => claim)),
    targets: Array.from({ length: targetCount }, (_, i) => ({ spanId: `t${i}`, kind: 'bullets' as const, text: 'Short point', claimIds: [] })) })
  const content = [item(1, 1), item(1, 1), item(2, 2), item(12, 4), item(0, 2)]
  allocateBudgets(content, 700)
  expect(content.reduce((sum, slide) => sum + slide.budget, 0)).toBe(700)
  expect(content[4].budget).toBeLessThan(40)
  const supported = content.slice(0, 4).map(slide => slide.budget)
  // Whole-word rounding gives the first slide the remainder, a word or two.
  expect(Math.max(...supported) - 2).toBeLessThanOrEqual(Math.min(...supported) * 1.4 / 0.6)
})

test('plan reserves enough words to name a Target when its claim belongs to an earlier slide', () => {
  const source = structuredClone(deck)
  source.slides[2].bullets[0].text = 'Retention checks covering the classroom exercises completed during the summer teaching programme'
  source.slides[2].citations = citations.slice(0, 1)
  const plan = planNarration(source, claims, 5, '00000000')
  expect(plan.slides[2].claims).toEqual([])
  expect(plan.slides[2].budget).toBeGreaterThanOrEqual(10)
})

test('plan retains distinct claims supported by the same quote on their first matching slide', () => {
  const shared = claims.map(claim => ({ ...claim, quote: claims[0].quote }))
  const plan = planNarration(structuredClone(deck), shared, 5, '00000000')
  expect(plan.slides.map(slide => slide.claims.map(claim => claim.id))).toEqual([[], ['c1', 'c2'], []])
})

test('ending writes all Recap points together and chooses Closing without a model call', async () => {
  const source = structuredClone(deck)
  source.slides = [
    { layout: 'Recap', title: 'Key points', notes: '', bullets: claims.map((claim, i) => ({ id: `point-${i}`, text: claim.claim, subBullets: [], citationMarkers: [String(i + 1)] })), citations },
    { layout: 'Closing', title: '', takeaway: 'Practice', notes: '', bullets: [], citations: [] },
  ]
  const plan = planNarration(source, claims, 1, '00000000')
  const requests: LlamaChatRequest[] = []
  const write = async (request: LlamaChatRequest) => {
    requests.push(request)
    return { sentences: [{ text: 'Exercises strengthened memory.', claimIds: ['c1'] }, { text: 'Independent participants tested learning.', claimIds: ['c2'] }] }
  }
  const recap = await writeEnding(plan.slides[0], claims, source.title, 'Standard', [], '00000000', write)
  const closing = await writeEnding(plan.slides[1], claims, source.title, 'Standard', recap, '00000000', write)
  expect(recap.map(sentence => sentence.revealSpanIds)).toEqual([['point-0'], ['point-1']])
  expect(closing).toHaveLength(1)
  expect(closing[0].text).toContain('Practice')
  expect(closing[0].kind).toBe('connective')
  expect(requests).toHaveLength(1)
})

function recapOf(count: number, pointClaims = claims4) {
  const cited = pointClaims.map((claim, i) => ({ marker: String(i + 1), label: 'Practice', sourceId: claim.sourceId,
    citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 1, text: claim.claim } } }))
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [{ layout: 'Recap', title: 'Key points', notes: '', citations: cited,
    bullets: pointClaims.slice(0, count).map((claim, i) => ({ id: `point-${i}`, text: claim.claim, subBullets: [], citationMarkers: [String(i + 1)] })) }] }
  return { source, plan: planNarration(source, pointClaims, 1, '00000000') }
}
const claims4: LedgerClaim[] = ['Practice improved recall.', 'A separate group checked retention.', 'Spacing sessions kept memories longer.', 'Sleep consolidated the learned material.']
  .map((claim, i) => ({ id: `r${i + 1}`, claim, quote: claim, sourceId: 'synthetic', sourceTitle: 'Practice', location: { type: 'page', number: 1 }, passageText: claim }))

test('a Recap in the first person is rewritten once, then built from the points themselves, never failing the Job', async () => {
  const { plan } = recapOf(4)
  const requests: LlamaChatRequest[] = []
  const firstPerson = { sentences: claims4.map(claim => ({ text: `We found that ${claim.claim.toLowerCase()}`, claimIds: [claim.id] })) }
  const recap = await writeEnding(plan.slides[0], claims4, 'Practice', 'Standard', [], '00000000', async request => { requests.push(request); return firstPerson })
  expect(requests).toHaveLength(2)
  expect(String(requests[1].messages[0].content)).toContain('third person')
  expect(recap.map(sentence => sentence.revealSpanIds)).toEqual([['point-0'], ['point-1'], ['point-2'], ['point-3']])
  expect(recap.every(sentence => !/\b(?:we|our|us)\b/i.test(sentence.text))).toBe(true)
})

test('a Recap that restates earlier slides keeps its takeaways instead of failing', async () => {
  const { plan } = recapOf(4)
  const earlier = claims4.map((claim, i) => ({ id: `e${i}`, kind: 'factual' as const, text: `The takeaway is that ${claim.claim.toLowerCase().replace('.', '')}.`,
    citations: [], cues: [], revealSpanIds: [] }))
  const recap = await writeEnding(plan.slides[0], claims4, 'Practice', 'Standard', earlier, '00000000', async () => ({ sentences: [] }))
  expect(recap.map(sentence => sentence.revealSpanIds)).toEqual([['point-0'], ['point-1'], ['point-2'], ['point-3']])
})

test('a Recap with no usable claim speaks one line that reveals every point', async () => {
  const { plan } = recapOf(3)
  const recap = await writeEnding({ ...plan.slides[0], claims: [] }, [], 'Practice', 'Standard', [], '00000000', async () => ({ sentences: [] }))
  expect(recap).toHaveLength(1)
  expect(recap[0].kind).toBe('connective')
  expect(recap[0].revealSpanIds).toEqual(['point-0', 'point-1', 'point-2'])
})

test('length trims whole sentences from the end while preserving each Target', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000').slides[1]
  plan.budget = 8
  const sentences = checkNarration({ sentences: [
    { kind: 'factual', text: 'Practice improved recall.', claimIds: ['c1'] },
    { kind: 'factual', text: 'Learners retained information through structured exercises during lessons.', claimIds: ['c1'] },
    { kind: 'factual', text: 'Memory gains persisted following instruction.', claimIds: ['c1'] },
  ] }, plan, [])
  expect(trimNarration(sentences, plan).map(sentence => sentence.text)).toEqual([
    'Practice improved recall.', 'Learners retained information through structured exercises during lessons.',
  ])
})

const revealing = (id: string, words: number, spanIds: string[]): VideoSentence => ({ id, kind: 'factual', text: `${Array.from({ length: words }, () => 'word').join(' ')}.`,
  citations: [], cues: [], revealSpanIds: spanIds })

test('a slide whose Targets cannot be revealed within 1.5 times its budget keeps the fewest sentences that reveal them all, instead of failing', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000').slides[1]
  plan.budget = 10
  const sentences = [revealing('a', 12, ['t1']), revealing('b', 12, ['t2']), revealing('c', 12, ['t1', 't2']), revealing('d', 12, ['t3'])]
  plan.targets = ['t1', 't2', 't3'].map(spanId => ({ spanId, kind: 'bullets' as const, text: spanId, claimIds: [] }))
  const kept = trimNarration(sentences, plan)
  expect(kept.map(sentence => sentence.id)).toEqual(['c', 'd'])
  expect(plan.targets.every(target => kept.some(sentence => sentence.revealSpanIds.includes(target.spanId)))).toBe(true)
})

const wide: Pick<Deck, 'title' | 'slides'> = (() => {
  const all = Array.from({ length: 12 * 5 }, (_, i) => ({ ...claims[0], id: `w${i}`, claim: `Finding number ${i} about wide slide ${Math.floor(i / 5)} was recorded.`, quote: `Finding number ${i} about wide slide ${Math.floor(i / 5)} was recorded.` }))
  const cited = all.map((claim, i) => ({ marker: String(i + 1), label: 'Practice', sourceId: claim.sourceId, citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 1, text: claim.claim } } }))
  return { title: 'Practice', slides: Array.from({ length: 12 }, (_, s) => ({ layout: 'Bullets' as const, title: `Wide ${s}`, notes: '', citations: cited,
    bullets: all.slice(s * 5, s * 5 + 5).map((claim, i) => ({ id: `s${s}-b${i}`, text: claim.claim, subBullets: [], citationMarkers: [String(s * 5 + i + 1)] })) })) }
})()
const wideClaims = wide.slides.flatMap(slide => slide.bullets.map((bullet, i) => ({ ...claims[0], id: `w${slide.title.slice(5)}-${i}`, claim: bullet.text, quote: bullet.text, passageText: bullet.text })))

test.each([1, 3])('a %i-minute narration plan for a 12-slide deck finishes with every Target revealed', async minutes => {
  const plan = planNarration(structuredClone(wide), wide.slides.flatMap(slide => slide.bullets.map(bullet => wideClaims.find(claim => claim.claim === bullet.text)!)), minutes, '00000000')
  const narration: VideoSentence[][] = []
  for (const item of plan.slides) {
    const write = async () => ({ sentences: item.claims.map(claim => ({ text: `${claim.claim.replace(/\.$/, '')}, and this matters for the whole topic.`, claimIds: [claim.id] })) })
    const sentences = trimNarration(await writeNarration(item, 'Standard', narration.flat(), write), item)
    narration.push(sentences)
    for (const target of item.targets) expect(sentences.some(sentence => sentence.revealSpanIds.includes(target.spanId))).toBe(true)
  }
  expect(narration).toHaveLength(12)
})

test('length deepens a short slide with its own claims, keeps what was said and stops asking a slide that adds nothing', async () => {
  const plan = planNarration(structuredClone(deck), claims, 1, '00000000')
  const said = (index: number) => checkNarration({ sentences: [{ kind: 'factual', text: claims[index - 1].claim, claimIds: [`c${index}`] }] }, plan.slides[index], [])
  const narration = plan.slides.map(item => ({ slideIndex: item.slideIndex, sentences: item.slideIndex ? said(item.slideIndex) : [] }))
  const calls: { slideIndex: number; offered: string[]; prompt: string }[] = []
  const deeper = ['Spaced retrieval strengthens memory traces over weeks.', 'A connective aside.']
  await expandNarration(plan, narration, 'Standard', async (slideIndex, request) => {
    const prompt = String(request.messages[0].content)
    calls.push({ slideIndex, prompt, offered: (JSON.parse(prompt.split('\n\nClaims:\n')[1]) as { id: string }[]).map(claim => claim.id) })
    return slideIndex === 1 && calls.filter(call => call.slideIndex === 1).length === 1
      ? { sentences: [{ text: deeper[0], claimIds: ['c1'] }, { text: deeper[1], claimIds: [] }] } : { sentences: [] }
  })
  expect(narration[1].sentences.map(sentence => sentence.text)).toEqual([claims[0].claim, deeper[0]])
  expect(calls.filter(call => call.slideIndex === 1).map(call => call.offered)).toEqual([['c1'], ['c1']])
  expect(calls.filter(call => call.slideIndex === 2)).toHaveLength(1)
  expect(calls[0].prompt).toContain('Already said on this slide')
  expect(calls[0].prompt).toContain(`"sourceText":"${claims[0].passageText}"`)
})

test('an expansion sees the source text around its claim, without line breaks, capped near 500 characters', () => {
  const passageText = `${'Earlier context sentence. '.repeat(30)}\n\nPractice improved recall.\n${'Later detail sentence. '.repeat(30)}`
  const context = claimContext({ ...claims[0], passageText })
  expect(context).toContain('Practice improved recall.')
  expect(context).not.toMatch(/\n/)
  expect(context.length).toBeLessThanOrEqual(530)
  expect(context.indexOf('Practice improved recall.')).toBeGreaterThan(150)
})

test('length counts the actual ending sentences rather than their reserved word budget', async () => {
  const source = structuredClone(deck)
  source.slides[1].citations = citations
  source.slides.push({ layout: 'Recap', title: 'Summary', notes: '', citations,
    bullets: Array.from({ length: 3 }, (_, i) => ({ id: `summary-${i}`, text: Array.from({ length: 80 }, () => 'takeaway').join(' '), subBullets: [] })),
  })
  const plan = planNarration(source, claims, 2, '00000000')
  const narration = plan.slides.map(item => ({ slideIndex: item.slideIndex, sentences: item.slideIndex === 1
    ? checkNarration({ sentences: [{ kind: 'factual', text: claims[0].claim, claimIds: ['c1'] }] }, item, []) : [] }))
  narration[3].sentences = [{ id: 'recap', kind: 'factual', text: 'A short recap.', citations: [], cues: [], revealSpanIds: [] }]
  let expansions = 0
  await expandNarration(plan, narration, 'Standard', async () => {
    expansions++
    return { sentences: [{ text: claims[1].claim, claimIds: ['c2'] }] }
  })
  // The 240 reserved Recap words would already pass the goal; the short spoken Recap leaves the video short, so it expands.
  expect(expansions).toBeGreaterThan(0)
})

test('check strips spoken ids, rejects foreign claims, repeats, authorship and numbered transitions', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const texts = [
    ['Claim c1 notes that practice improved recall (c1).', ['c1']],
    ['An unrelated factual statement.', ['c2']],
    ['Practice improved recall.', ['c1']],
    ['Our model predicts memory.', ['c1']],
    ['Next, 2 recall points.', []],
  ] as const
  const checked = checkNarration({ sentences: texts.map(([text, claimIds]) => ({ text, claimIds, kind: claimIds.length ? 'factual' : 'connective' })) }, plan.slides[1], [])
  expect(checked.map(sentence => sentence.text)).toEqual(['Practice improved recall.'])
  expect(checked[0].citations[0].quote).toBe(claims[0].quote)
  expect(checked[0].revealSpanIds).toEqual(['recall'])
  expect(checked[0].cues).toEqual([{ type: 'laser', spanId: 'recall' }])
})

test('check removes dangling attributions and drops first-person factual sentences', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const texts = ['Practice improved recall, as indicated by c1.', 'Our evaluation shows practice improved recall a lot.', 'Spaced sessions lifted later test scores, per.']
  const checked = checkNarration({ sentences: texts.map(text => ({ text, claimIds: ['c1'], kind: 'factual' })) }, plan.slides[1], [])
  expect(checked.map(sentence => sentence.text)).toEqual(['Practice improved recall.', 'Spaced sessions lifted later test scores.'])
})

test('check drops a rewording of evidence already spoken and strips leaked schema words and labels', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const texts = ['Practice improved recall in the study.', 'Recall improved through practice sessions.', 'Cons: spaced sessions keep memories longer. claimIds']
  const checked = checkNarration({ sentences: texts.map(text => ({ text, claimIds: ['c1'], kind: 'factual' })) }, plan.slides[1], [])
  expect(checked.map(sentence => sentence.text)).toEqual(['Practice improved recall in the study.', 'Spaced sessions keep memories longer.'])
})

test('a slide without claims gets one transition that reveals all of its Targets', async () => {
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Fieldwork', slides: [{ layout: 'Bullets', title: 'Survey design', notes: '', citations: [],
    bullets: ['Interview scripts', 'Pilot sessions', 'Consent forms'].map((text, i) => ({ id: `part-${i}`, text, subBullets: [] })) }] }
  const plan = planNarration(source, [], 1, '00000000')
  const sentences = await writeNarration(plan.slides[0], 'Standard', [], async () => ({ sentences: [] }))
  expect(sentences).toHaveLength(1)
  expect(sentences[0].kind).toBe('connective')
  expect(sentences[0].revealSpanIds).toEqual(['part-0', 'part-1', 'part-2'])
})

test('a continuation page whose topic was just spoken still gets a transition and shows its Target', async () => {
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Fieldwork', slides: [{ layout: 'Bullets', title: 'Survey design', notes: '', citations: [],
    bullets: [{ id: 'later', text: 'Consent forms', subBullets: [] }] }] }
  const plan = planNarration(source, [], 1, '00000000')
  const earlier = [{ id: 'e', kind: 'factual' as const, text: 'The survey design used consent forms and interview scripts.', citations: [], cues: [], revealSpanIds: [] }]
  const sentences = await writeNarration(plan.slides[0], 'Standard', earlier, async () => ({ sentences: [] }))
  expect(sentences).toHaveLength(1)
  expect(sentences[0].kind).toBe('connective')
  expect(sentences[0].revealSpanIds).toEqual(['later'])
})

// --- CIT-238 fix round: the shape of a real Slides deck (positional citation span ids, shared passages, digit titles) ---
const claimFor = (id: string, text: string, quote = text): LedgerClaim => ({ id, claim: text, quote, sourceId: 'synthetic', sourceTitle: 'Practice',
  location: { type: 'page', number: 1 }, passageText: quote })
const citeOf = (claim: LedgerClaim, spanId?: string) => ({ marker: '1', label: 'Practice', sourceId: claim.sourceId, ...(spanId ? { spanId } : {}),
  citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 1, text: claim.passageText } } })

/**
 * A "Two columns" slide as the Slides Job saves it: the citations name positional span ids numbered over the layout's units in order
 * (heading 0, its bullets 1-2, heading 3, its bullet 4, then the title, then the speaker notes), here with the id of another slide index.
 */
function twoColumns() {
  const [a, b, c] = [claimFor('c1', 'The study uses the public PMData dataset.'), claimFor('c2', 'Sixteen adults wore Fitbit watches.'), claimFor('c3', 'Every report uses five-point Likert scales.')]
  const at = (k: number, claim: LedgerClaim) => citeOf(claim, `slide-9-span-${k}`)
  const slide = { layout: 'Two columns' as const, title: 'Data Sources', notes: '', bullets: [], citations: [at(0, a), at(0, b), at(1, a), at(2, b), at(3, c), at(4, c), at(6, a), at(7, b)],
    columns: [{ heading: 'Dataset Composition', bullets: [a.claim, b.claim] }, { heading: 'Reporting', bullets: [c.claim] }] as [{ heading: string; bullets: string[] }, { heading: string; bullets: string[] }] }
  return { claims: [a, b, c], source: { title: 'Practice', slides: [{ layout: 'Title' as const, title: 'Practice', notes: '', bullets: [], citations: [] }, slide] } as Pick<Deck, 'title' | 'slides'> }
}

test('positional citation span ids on a layout-field slide are mapped to the unit that states each claim, whatever slide index the id names', () => {
  const { claims: all, source } = twoColumns()
  const plan = planNarration(source, all, 5, '00000000')
  const byPath = Object.fromEntries(plan.slides[1].targets.map(target => [target.spanId, target.claimIds]))
  expect(byPath).toEqual({
    'slide-1-columns-0-heading': ['c1', 'c2'], 'slide-1-columns-0-bullets-0': ['c1'], 'slide-1-columns-0-bullets-1': ['c2'],
    'slide-1-columns-1-heading': ['c3'], 'slide-1-columns-1-bullets-0': ['c3'],
  })
  // The saved citations now name the slide's own Targets, so nothing depends on the numbering again.
  expect(source.slides[1].citations.map(citation => citation.spanId).slice(0, 4)).toEqual(['slide-1-columns-0-heading', 'slide-1-columns-0-heading', 'slide-1-columns-0-bullets-0', 'slide-1-columns-0-bullets-1'])
})

test('each sentence of a layout-field slide points at the unit that states its claim, not the first heading', () => {
  const { claims: all, source } = twoColumns()
  const plan = planNarration(source, all, 5, '00000000')
  const sentences = checkNarration({ sentences: all.map(claim => ({ kind: 'factual', text: `The source reports: ${claim.claim.toLowerCase()}`, claimIds: [claim.id] })) }, plan.slides[1], [])
  expect(sentences.map(sentence => sentence.cues)).toEqual([
    [{ type: 'laser', spanId: 'slide-1-columns-0-bullets-0' }], [{ type: 'laser', spanId: 'slide-1-columns-0-bullets-1' }], [{ type: 'laser', spanId: 'slide-1-columns-1-bullets-0' }],
  ])
  expect(sentences[0].revealSpanIds).toEqual(['slide-1-columns-0-heading', 'slide-1-columns-0-bullets-0'])
})

test('matching uses a slide’s own units: two slides carrying each other’s span ids keep their own claims', () => {
  const [a, b] = [claimFor('c1', 'Alpha group improved recall.'), claimFor('c2', 'Beta group checked retention.')]
  const bullets = (id: string, text: string) => [{ id, spanId: id, text, subBullets: [], citationMarkers: ['1'] }]
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [
    { layout: 'Bullets', title: 'Alpha', notes: '', bullets: bullets('slide-2-span-0', a.claim), citations: [citeOf(a, 'slide-2-span-0')] },
    { layout: 'Bullets', title: 'Beta', notes: '', bullets: bullets('slide-1-span-0', b.claim), citations: [citeOf(b, 'slide-1-span-0')] },
  ] }
  const plan = planNarration(source, [a, b], 5, '00000000')
  expect(plan.slides.map(item => item.claims.map(claim => claim.id))).toEqual([['c1'], ['c2']])
  expect(plan.slides[0].targets.map(target => [target.spanId, target.claimIds])).toEqual([['slide-0-span-0', ['c1']]])
  expect(plan.slides[1].targets.map(target => [target.spanId, target.claimIds])).toEqual([['slide-1-span-0', ['c2']]])
})

/** Two content slides cite the same claim groups; the second would otherwise own nothing and only be named. */
function sharedPassages(groups: number) {
  const names = ['alpha', 'bravo', 'charlie', 'delta']
  const all = Array.from({ length: groups }, (_, i) => claimFor(`c${i + 1}`, `Passage number ${i + 1} describes measurement ${names[i]}.`))
  // The first slide's units cite the claims directly; the second is a continuation page whose citations are only copies of them.
  const slide = (title: string, prefix: string) => ({ layout: 'Bullets' as const, title, notes: '', citations: all.map((claim, i) => citeOf(claim, `${prefix}-${title === 'First' ? '' : 'copy-'}${i}`)),
    bullets: all.map((_claim, i) => ({ id: `${prefix}-${i}`, spanId: `${prefix}-${i}`, text: `Own wording ${title} ${names[i]}`, subBullets: [], ...(title === 'First' ? { citationMarkers: ['1'] } : {}) })) })
  return { all, source: { title: 'Practice', slides: [slide('First', 'slide-0-span'), slide('Second', 'slide-1-span')] } as Pick<Deck, 'title' | 'slides'> }
}

test('a content slide whose claims all went to an earlier slide is given a share of them, without narrating any claim twice', () => {
  const { all, source } = sharedPassages(4)
  const plan = planNarration(source, all, 5, '00000000')
  const owned = plan.slides.map(item => item.claims.map(claim => claim.id))
  expect(owned.every(ids => ids.length >= 1)).toBe(true)
  expect([...owned[0], ...owned[1]].sort()).toEqual(['c1', 'c2', 'c3', 'c4'])
})

test('a slide that cites only a claim no other slide can spare stays with its transition, since the claim is narrated once', () => {
  const { all, source } = sharedPassages(1)
  const plan = planNarration(source, all, 5, '00000000')
  expect(plan.slides.map(item => item.claims.map(claim => claim.id))).toEqual([['c1'], []])
})

test('a transition names the slide title exactly and a title with a digit gets a transition without it', async () => {
  const slideOf = (title: string) => ({ title: 'Practice', slides: [{ layout: 'Bullets' as const, title, notes: '', citations: [],
    bullets: [{ id: 'only', text: 'Interview scripts', subBullets: [] }, { id: 'also', text: 'Pilot sessions', subBullets: [] }] }] }) as Pick<Deck, 'title' | 'slides'>
  const connective = async (title: string, previous: Parameters<typeof writeNarration>[2] = []) => {
    const plan = planNarration(slideOf(title), [], 1, '00000000')
    return (await writeNarration(plan.slides[0], 'Standard', previous, async () => ({ sentences: [] })))[0].text
  }
  expect(await connective('The Methods Overview')).toBe('Next, The Methods Overview.')
  const digit = await connective('1D-CNN Framework for Stress Classification')
  expect(digit).not.toMatch(/\d|D-CNN/)
  expect(digit).toMatch(/[.]$/)
  // Another title with a digit gets a different transition, never the same one twice in a video.
  const first = { id: 'e', kind: 'connective' as const, text: digit, citations: [], cues: [], revealSpanIds: [] }
  expect(await connective('2nd Stage Results', [first])).not.toBe(digit)
})

test('a writer transition that renames the title is dropped, and a factual sentence loses a borrowed "Next, <label>:" opening', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const checked = checkNarration({ sentences: [
    { kind: 'connective', text: 'Next, Remembering the lesson.', claimIds: [] },
    { kind: 'factual', text: 'Next, Retention: a separate group checked retention.', claimIds: ['c2'] },
  ] }, plan.slides[2], [])
  expect(checked.map(sentence => sentence.text)).toEqual(['A separate group checked retention.'])
})

test('a Recap point that near-repeats an earlier slide is asked again with that sentence named, and keeps the model’s new wording', async () => {
  const { plan } = recapOf(4)
  const earlier = claims4.map((claim, i) => ({ id: `e${i}`, kind: 'factual' as const, text: claim.claim, citations: [], cues: [], revealSpanIds: [] }))
  const prompts: string[] = []
  const reworded = ['Rehearsal boosted what people remembered.', 'An independent cohort measured how much stayed.', 'Spread-out sittings made memories last.', 'Rest helped solidify new material.']
  const recap = await writeEnding(plan.slides[0], claims4, 'Practice', 'Standard', earlier, '00000000', async request => {
    prompts.push(String(request.messages[0].content))
    // The first two answers copy the earlier slides; the third (told which sentences to avoid) rewords them.
    return { sentences: prompts.length < 3 ? claims4.map(claim => ({ text: claim.claim, claimIds: [claim.id] })) : claims4.map((claim, i) => ({ text: reworded[i], claimIds: [claim.id] })) }
  })
  expect(prompts).toHaveLength(3)
  expect(prompts[2]).toContain('Practice improved recall.')
  expect(recap.map(sentence => sentence.text)).toEqual(reworded)
})

test('a slide with every transition already spoken is never silent', async () => {
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Fieldwork', slides: [{ layout: 'Bullets', title: 'Survey design', notes: '', citations: [],
    bullets: [{ id: 'later', text: 'Consent forms', subBullets: [] }] }] }
  const plan = planNarration(source, [], 1, '00000000')
  const spokenBefore = ['Next, Survey design.', 'Now, survey design.', 'Let us consider survey design.', 'Finally, survey design.',
    'Moving on.', 'Let us move on.', 'Turning to the next part.', 'On to the next slide.', 'Let us continue.', 'Continuing.'].map((text, i) =>
    ({ id: `e${i}`, kind: 'connective' as const, text, citations: [], cues: [], revealSpanIds: [] }))
  const sentences = await writeNarration(plan.slides[0], 'Standard', spokenBefore, async () => ({ sentences: [] }))
  expect(sentences).toHaveLength(1)
  expect(sentences[0].text).toBe('Continuing with Consent forms.')
  expect(sentences[0].revealSpanIds).toEqual(['later'])
})

test('a fallback transition names the slide title when the Target is a long statement', async () => {
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Fieldwork', slides: [{ layout: 'Bullets', title: 'Survey design', notes: '', citations: [],
    bullets: [{ id: 'long', text: 'All interviews followed the same written survey design protocol', subBullets: [] }] }] }
  const plan = planNarration(source, [], 1, '00000000')
  const sentences = await writeNarration(plan.slides[0], 'Standard', [], async () => ({ sentences: [] }))
  expect(sentences.map(sentence => sentence.text)).toEqual(['Next, Survey design.'])
  expect(sentences[0].revealSpanIds).toEqual(['long'])
})

test('write retries missing Targets once and falls back to their assigned evidence', async () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const requests: LlamaChatRequest[] = []
  const sentences = await writeNarration(plan.slides[1], 'Simple', [], async request => {
    requests.push(request)
    return undefined
  })
  expect(sentences.map(sentence => sentence.text)).toEqual(['Practice improved recall.'])
  expect(sentences[0].revealSpanIds).toEqual(['recall'])
  expect(requests).toHaveLength(2)
  expect(String(requests[1].messages[0].content)).toContain('Missing Targets:')
  expect(String(requests[1].messages[0].content)).toContain('Practice improved recall.')
  expect(String(requests[0].messages[0].content)).toContain('Teaching style: Simple')
  expect(String(requests[0].messages[0].content)).toContain(`Write approximately ${plan.slides[1].budget} words of Presenter narration`)
})

test('write keeps distinct Target transitions available throughout a video with sparse claims', async () => {
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Fieldwork', slides: ['Planning', 'Interviews', 'Transcription', 'Analysis', 'Reporting'].map((title, i) => ({
    layout: 'Bullets', title, notes: '', citations: [], bullets: [{ id: `target-${i}`, text: title, subBullets: [] }],
  })) }
  const plan = planNarration(source, [], 1, '00000000')
  const previous: Awaited<ReturnType<typeof writeNarration>> = []
  for (const slide of plan.slides) {
    const sentences = await writeNarration(slide, 'Standard', previous, async () => ({ sentences: [] }))
    expect(sentences.flatMap(sentence => sentence.revealSpanIds)).toEqual([`target-${slide.slideIndex}`])
    previous.push(...sentences)
  }
  expect(new Set(previous.map(sentence => sentence.text)).size).toBe(5)
})

test('a Recap with one point left repeating an earlier slide asks again for just that point', async () => {
  const { plan } = recapOf(4)
  const earlier = [{ id: 'e0', kind: 'factual' as const, text: claims4[3].claim, citations: [], cues: [], revealSpanIds: [] }]
  const prompts: string[] = []
  const fresh = ['Rehearsal boosted what people remembered.', 'An independent cohort measured how much stayed.', 'Spread-out sittings made memories last.']
  const recap = await writeEnding(plan.slides[0], claims4, 'Practice', 'Standard', earlier, '00000000', async request => {
    prompts.push(String(request.messages[0].content))
    // The second request is only about the missing point, so it answers with that one sentence.
    if (prompts.length > 1) return { sentences: [{ text: 'Rest helped solidify new material.', claimIds: ['r4'] }] }
    return { sentences: [...fresh.map((text, i) => ({ text, claimIds: [claims4[i].id] })), { text: claims4[3].claim, claimIds: ['r4'] }] }
  })
  expect(prompts).toHaveLength(2)
  expect(prompts[1]).toContain('Sleep consolidated the learned material.')
  expect(recap.map(sentence => sentence.text)).toEqual([...fresh, 'Rest helped solidify new material.'])
})

// --- CIT-238 fix round 2: one claim per cited unit on a slide, and no owning slide left with only its transition ---
/** A Bullets slide whose three bullets cite the very same quote (the Slides Job's usual output for a single rich passage). */
function oneQuoteSlide() {
  const quote = 'The set holds signals and is designed for analysing valence, arousal and dominance, so it suits affective brain studies.'
  const texts = ['The set holds recorded brain signals.', 'It is designed for analysing valence, arousal and dominance.', 'The structure suits affective brain studies.']
  const unitClaims = texts.map((text, i) => claimFor(`c${i + 1}`, text, quote))
  const slide = { layout: 'Bullets' as const, title: 'Emotion dataset', notes: '', citations: texts.map((_text, i) => citeOf(unitClaims[i], `slide-1-span-${i + 1}`)),
    bullets: texts.map((text, i) => ({ id: `slide-1-span-${i + 1}`, spanId: `slide-1-span-${i + 1}`, text, subBullets: [], citationMarkers: ['1'] })) }
  return { unitClaims, source: { title: 'Practice', slides: [{ layout: 'Title' as const, title: 'Practice', notes: '', bullets: [], citations: [] }, slide] } as Pick<Deck, 'title' | 'slides'> }
}

test('claims worded as the units of one slide that share a quote each map to their own unit and all go to that slide', () => {
  const { unitClaims, source } = oneQuoteSlide()
  const plan = planNarration(source, unitClaims, 5, '00000000')
  expect(plan.slides[1].claims.map(claim => claim.id)).toEqual(['c1', 'c2', 'c3'])
  expect(plan.slides[1].targets.map(target => [target.spanId, target.claimIds])).toEqual([['slide-1-span-1', ['c1']], ['slide-1-span-2', ['c2']], ['slide-1-span-3', ['c3']]])
  const sentences = checkNarration({ sentences: [
    { kind: 'factual', text: 'Recorded brain signals fill the set.', claimIds: ['c1'] },
    { kind: 'factual', text: 'Researchers built it to analyse valence, arousal and dominance.', claimIds: ['c2'] },
    { kind: 'factual', text: 'Its structure suits studies of affect.', claimIds: ['c3'] },
  ] }, plan.slides[1], [])
  // Each sentence points at the bullet it is about, instead of every one landing on the first.
  expect(sentences.map(sentence => sentence.cues[0].spanId)).toEqual(['slide-1-span-1', 'slide-1-span-2', 'slide-1-span-3'])
})

test('a sentence citing one unit of a shared quote points at the unit whose words it says, a tie keeping the cited unit', () => {
  const { unitClaims, source } = oneQuoteSlide()
  const plan = planNarration(source, unitClaims, 5, '00000000')
  const said = (text: string, claimIds: string[], cues?: unknown) => checkNarration({ sentences: [{ kind: 'factual', text, claimIds, ...(cues ? { cues } : {}) }] }, plan.slides[1], [])[0]
  // The writer cites the first unit's claim, but the words are the third unit's.
  const moved = said('The structure suits affective brain studies.', ['c1'])
  expect(moved.cues).toEqual([{ type: 'laser', spanId: 'slide-1-span-3' }])
  expect(moved.revealSpanIds).toEqual(['slide-1-span-3'])
  // Cues the writer named on the cited unit follow the sentence to the matching unit.
  expect(said('The structure suits affective brain studies.', ['c1'], [{ type: 'laser', spanId: 'slide-1-span-1' }]).cues).toEqual([{ type: 'laser', spanId: 'slide-1-span-3' }])
  // No unit shares more words than the cited one: it stays.
  expect(said('Something unrelated entirely.', ['c2']).cues).toEqual([{ type: 'laser', spanId: 'slide-1-span-2' }])
  // A sentence that cites several units keeps each of them.
  expect(said('Recorded brain signals; the structure suits affective brain studies.', ['c1', 'c3']).revealSpanIds).toEqual(['slide-1-span-1', 'slide-1-span-3'])
})

const owningSlide = () => {
  const claim = claimFor('c1', 'Chest sensors beat wrist sensors within one person.')
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [{ layout: 'Bullets', title: 'Sensors', notes: '', citations: [citeOf(claim, 'a-1')],
    bullets: [{ id: 'a-1', spanId: 'a-1', text: claim.claim, subBullets: [], citationMarkers: ['1'] }] }] }
  const earlier = [{ id: 'e', kind: 'factual' as const, text: 'Chest sensors beat the wrist sensors within one person.', citations: [], cues: [], revealSpanIds: [] }]
  return { claim, plan: planNarration(source, [claim], 3, '00000000').slides[0], earlier }
}

test('a slide that owns a claim never ends with only its transition: a writer answer lost to repeats is retried, then its own unit is read out', async () => {
  const { plan, earlier, claim } = owningSlide()
  const prompts: string[] = []
  const sentences = await writeNarration(plan, 'Standard', earlier, async request => {
    prompts.push(String(request.messages[0].content))
    return { sentences: [{ text: 'Chest sensors beat the wrist sensors within one person today.', claimIds: ['c1'] }] }
  })
  expect(sentences.some(sentence => sentence.kind === 'factual')).toBe(true)
  const fact = sentences.find(sentence => sentence.kind === 'factual')!
  expect(fact.text).toBe(claim.claim)
  expect(fact.citations.map(citation => citation.quote)).toEqual([claim.quote])
  expect(fact.revealSpanIds).toContain('a-1')
  expect(sentences.filter(sentence => sentence.kind === 'connective').length).toBeLessThanOrEqual(1)
  expect(prompts.length).toBeGreaterThanOrEqual(2)
})

test('a writer that returns nothing for a slide that owns claims is retried with the earlier wording named, then its units are read out', async () => {
  const { plan, claim } = owningSlide()
  const prompts: string[] = []
  const sentences = await writeNarration(plan, 'Standard', [], async request => { prompts.push(String(request.messages[0].content)); return { sentences: [] } })
  expect(sentences.filter(sentence => sentence.kind === 'factual').map(sentence => sentence.text)).toEqual([claim.claim])
  expect(prompts.length).toBeGreaterThanOrEqual(2)
})

test('a read-out prefers the units that do not repeat earlier narration', async () => {
  const claimA = claimFor('c1', 'Chest sensors beat wrist sensors within one person.')
  const claimB = claimFor('c2', 'Wrist sensors recorded more motion artefacts overall.')
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [{ layout: 'Bullets', title: 'Sensors', notes: '', citations: [citeOf(claimA, 'a-1'), citeOf(claimB, 'a-2')],
    bullets: [claimA, claimB].map((claim, i) => ({ id: `a-${i + 1}`, spanId: `a-${i + 1}`, text: claim.claim, subBullets: [], citationMarkers: ['1'] })) }] }
  const plan = planNarration(source, [claimA, claimB], 3, '00000000').slides[0]
  const earlier = [{ id: 'e', kind: 'factual' as const, text: 'Chest sensors beat the wrist sensors within one person.', citations: [], cues: [], revealSpanIds: [] }]
  const sentences = await writeNarration(plan, 'Standard', earlier, async () => ({ sentences: [] }))
  expect(sentences.filter(sentence => sentence.kind === 'factual').map(sentence => sentence.text)).toEqual([claimB.claim])
  expect(sentences.flatMap(sentence => sentence.revealSpanIds)).toEqual(expect.arrayContaining(['a-1', 'a-2']))
})

test('the same short sentence, or a rewording of one, is kept once within one batch of writer sentences', () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const texts = ['Practice improved recall.', 'Practice improved recall.', 'Recall improved with practice.', 'PRACTICE improved recall!']
  const checked = checkNarration({ sentences: texts.map(text => ({ text, claimIds: ['c1'], kind: 'factual' })) }, plan.slides[1], [])
  expect(checked.map(sentence => sentence.text)).toEqual(['Practice improved recall.'])
})

test('expansion passes never add a sentence, or a rewording of one, that the slide already says, even when the writer repeats itself', async () => {
  const plan = planNarration(structuredClone(deck), claims, 5, '00000000')
  const said = checkNarration({ sentences: [{ kind: 'factual', text: claims[0].claim, claimIds: ['c1'] }] }, plan.slides[1], [])
  const narration = plan.slides.map(item => ({ slideIndex: item.slideIndex, sentences: item.slideIndex === 1 ? said : [] }))
  let calls = 0
  await expandNarration(plan, narration, 'Standard', async (slideIndex) => {
    if (slideIndex !== 1) return { sentences: [] }
    calls++
    // Every pass: the writer's one good sentence, said again word for word and in new words, plus a rewording of the claim.
    return { sentences: [
      { text: 'Spaced retrieval strengthens memory traces over weeks.', claimIds: ['c1'] },
      { text: 'Spaced retrieval strengthens memory traces over weeks.', claimIds: ['c1'] },
      { text: 'Memory traces strengthen over weeks through spaced retrieval.', claimIds: ['c1'] },
      { text: 'Practice improved recall for them.', claimIds: ['c1'] },
    ] }
  })
  expect(calls).toBeGreaterThan(1)
  expect(narration[1].sentences.map(sentence => sentence.text)).toEqual([claims[0].claim, 'Spaced retrieval strengthens memory traces over weeks.'])
})

test('a read-out says each distinct unit once, even when several claims of the slide state the same thing', async () => {
  const same = ['c1', 'c2', 'c3'].map(id => claimFor(id, 'Chest sensors beat wrist sensors within one person.'))
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Practice', slides: [{ layout: 'Bullets', title: 'Sensors', notes: '', citations: [citeOf(same[0], 'a-1')],
    bullets: [{ id: 'a-1', spanId: 'a-1', text: same[0].claim, subBullets: [], citationMarkers: ['1'] }] }] }
  const plan = planNarration(source, same, 3, '00000000').slides[0]
  const sentences = await writeNarration(plan, 'Standard', [], async () => ({ sentences: [] }))
  expect(sentences.filter(sentence => sentence.kind === 'factual').map(sentence => sentence.text)).toEqual([same[0].claim])
})

test('repeats are judged as the video checker judges them: near-duplicates anywhere, rewordings of the same quote on one slide', () => {
  const said = (text: string, quote?: string, kind: VideoSentence['kind'] = 'factual'): VideoSentence =>
    ({ id: '', kind, text, cues: [], revealSpanIds: [], citations: quote ? [{ sourceId: 'synthetic', quote, passage: { page: 1, text: quote } }] : [] })
  const lantern = said('Mirrored lanterns doubled the autumn harvest in the valley.', 'Lantern quote')
  // Same quote, half the shorter sentence's content words shared: a rewording on the slide, but not a near-duplicate elsewhere.
  const reworded = said('The valley harvest grew with lanterns and pumps.', 'Lantern quote')
  expect(repeatedSentence(reworded, [], [lantern])).toBe(lantern)
  expect(repeatedSentence(reworded, [lantern], [])).toBeUndefined()
  expect(repeatedSentence(said(reworded.text, 'Another quote'), [], [lantern])).toBeUndefined()
  // 70% of the shorter sentence's content words (three or more) is a near-duplicate on any slide, whatever it cites, and of any kind.
  const near = said('The study says mirrored lanterns doubled the valley harvest.', 'Another quote')
  expect(repeatedSentence(near, [lantern], [])).toBe(lantern)
  expect(repeatedSentence(said('Now, mirrored lanterns doubled harvest.', undefined, 'connective'), [lantern], [])).toBe(lantern)
  // Two content words are too few to judge; a transition naming its slide's title repeats nothing but the same transition.
  expect(repeatedSentence(said('Lanterns doubled.', 'Lantern quote'), [said('Lanterns doubled twice.', 'Other')], [])).toBeUndefined()
  const named = said('Next, Mirrored Lanterns Doubled The Valley Harvest.', undefined, 'connective')
  expect(repeatedSentence(named, [lantern], [])).toBeUndefined()
  expect(repeatedSentence(lantern, [named], [])).toBeUndefined()
  expect(repeatedSentence(named, [said(named.text, undefined, 'connective')], [])).toBeDefined()
})

test('pointing is spread over a slide of three or more Targets, as the video checker asks: later sentences stop pointing at a crowded unit', () => {
  const pointing = (spanIds: (string | undefined)[]): VideoSentence[] => spanIds.map((spanId, index) => ({ id: '', kind: 'factual', text: 'Words.', citations: [],
    cues: spanId ? [{ type: 'laser', spanId }] : [], revealSpanIds: index ? [] : ['a', 'b', 'c'] }))
  const first = (sentences: VideoSentence[]) => sentences.map(sentence => sentence.cues[0]?.spanId)
  const spread = pointing(['a', 'a', 'a', 'b'])
  spreadCues(spread)
  expect(first(spread)).toEqual(['a', 'a', 'a', 'b'])
  const crowded = pointing(['a', 'a', 'a', 'a', 'b'])
  spreadCues(crowded)
  expect(first(crowded)).toEqual(['a', 'a', 'a', undefined, 'b'])
  const single = pointing(['a', 'a', 'a'])
  spreadCues(single)
  expect(first(single)).toEqual(['a', 'a', undefined])
})
