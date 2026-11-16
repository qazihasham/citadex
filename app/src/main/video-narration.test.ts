import { expect, test } from 'vitest'
import { allocateBudgets, checkNarration, claimContext, planNarration, writeNarration, trimNarration, expandNarration, writeEnding } from './video-narration'
import type { LlamaChatRequest } from './llama-server'
import type { Deck } from '../shared/deck'
import type { LedgerClaim } from './source-ledger'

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

test('a slide with every transition already spoken is never silent', async () => {
  const source: Pick<Deck, 'title' | 'slides'> = { title: 'Fieldwork', slides: [{ layout: 'Bullets', title: 'Survey design', notes: '', citations: [],
    bullets: [{ id: 'later', text: 'Consent forms', subBullets: [] }] }] }
  const plan = planNarration(source, [], 1, '00000000')
  const spokenBefore = ['Next, Consent forms.', 'Now, Consent forms.', 'Let us consider Consent forms.', 'Finally, Consent forms.'].map((text, i) =>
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
