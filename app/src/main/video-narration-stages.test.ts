import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import type { StageContext } from './jobs'
import type { LlamaChatRequest } from './llama-server'
import type { Deck, DeckSlide } from '../shared/deck'
import type { VideoNarration, VideoSentence } from '../shared/video'
import type { LedgerClaim } from './source-ledger'
import { claimCitation } from './video-narration'
import { createNarrationGroundingStage } from './video-narration-stages'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

const claimOf = (id: string, quote: string): LedgerClaim => ({ id, claim: quote, quote, sourceId: 'synthetic', sourceTitle: 'Synthetic',
  location: { type: 'page', number: 1 }, passageText: `Intro words. ${quote}. Closing words.` })
const hyphenated = claimOf('c1', 'Zero-shot probing works best for sleepy mornings')
const plain = claimOf('c2', 'Mirrored lanterns doubled the harvest')
const sentence = (id: string, text: string, claim?: LedgerClaim, kind: VideoSentence['kind'] = 'factual'): VideoSentence =>
  ({ id, kind, text, citations: claim ? [claimCitation(claim)] : [], cues: [], revealSpanIds: [] })
const slideOf = (layout: DeckSlide['layout'], title: string, cited: LedgerClaim[] = []) => ({ layout, title, notes: '',
  citations: cited.map((claim, index) => ({ marker: String(index + 1), label: 'Synthetic', sourceId: claim.sourceId, citation: claimCitation(claim) })),
  bullets: (cited.length ? cited : [{ claim: 'One' }, { claim: 'Two' }]).map((claim, index) => ({ id: `${title}-${index}`, spanId: `${title}-${index}`,
    text: claim.claim, subBullets: [], citationMarkers: cited.length ? [String(index + 1)] : [] })) }) as unknown as DeckSlide

type Setup = { slides?: DeckSlide[]; claims?: LedgerClaim[]; expansion?: { minutes: number; style: string }; directory?: string
  /** Replies to a narration request (an expansion); the default says nothing. */
  expand?(request: LlamaChatRequest): unknown
  /** Sentences the fake claim check supports as written, besides the quotes themselves. */
  supported?: string[] }

/**
 * Runs the narration-grounding stage on a fake engine that supports a sentence only when it is exactly the quote it is checked against
 * (hyphens aside) or listed in `supported`, and repairs every other sentence into the first quote it is shown: the way a real repair pulls loosely worded sentences
 * onto the claim. A connective is supported unless its repair is needed; its repair is "Next, a rewritten transition."
 */
async function ground(narration: VideoNarration[], setup: Setup = {}) {
  const directory = setup.directory ?? mkdtempSync(join(tmpdir(), 'citadex-narration-grounding-'))
  if (!setup.directory) directories.push(directory)
  const outputs = [join(directory, 'ledger.json'), join(directory, 'narration.json')]
  writeFileSync(outputs[0], JSON.stringify({ groundingEnabled: true, claims: setup.claims ?? [] }))
  const deck = { title: 'Synthetic', slides: setup.slides ?? narration.map((_item, index) => slideOf('Bullets', `Slide${index}`)) } as unknown as Deck
  writeFileSync(outputs[1], JSON.stringify({ deck, report: { checked: true, units: [], cuts: [], passedAfterRepair: [] }, narration,
    ...(setup.expansion ? { expansion: setup.expansion } : {}) }))
  const quoteIn = (request: LlamaChatRequest) => /\[1\] (.*)/.exec(String(request.messages[0].content))?.[1] ?? ''
  const unitIn = (request: LlamaChatRequest) => /Unit:\n(.*)\n\nQuotes:/.exec(String(request.messages[0].content))![1]
  const requests: LlamaChatRequest[] = []
  const engine = { id: 'fake', device: 'cpu', isRunning: () => true, start: async () => {}, stop: async () => {}, countChatTokens: async () => 100,
    chat: async (request: LlamaChatRequest) => {
      const base = { reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null, finishReason: 'stop' }
      const name = request.response_format?.json_schema.name
      requests.push(request)
      if (name === 'video_narration') return { ...base, responseText: '', json: setup.expand?.(request) ?? { sentences: [] } }
      const connective = /Unit kind: connective/.test(String(request.messages[0].content))
      if (name === 'grounding_verdict') {
        const plainWords = (text: string) => text.replace(/\.$/, '').replaceAll('-', '')
        const stated = connective || plainWords(unitIn(request)) === plainWords(quoteIn(request)) || !!setup.supported?.includes(unitIn(request))
        return { ...base, responseText: '', json: { claims: connective ? [] : [{ claim: unitIn(request), status: stated ? 'stated' : 'not stated' }], reason: 'Checked.' } }
      }
      return { ...base, responseText: connective ? 'Next, a rewritten transition.' : `${quoteIn(request)}.` }
    } }
  const ctx = { outputPaths: outputs, jobId: '00000000-0000-0000-0000-000000000000', input: {}, signal: new AbortController().signal, reportProgress: () => {},
    runEngine: async (work: { engine: unknown; execute(engine: unknown): Promise<unknown> }) => work.execute(work.engine),
    piece: async (name: string, make: () => Promise<Uint8Array>) => {
      const path = join(directory, name)
      if (!existsSync(path)) writeFileSync(path, await make())
      return path
    } } as unknown as StageContext
  const stage = createNarrationGroundingStage({ engine } as never, 0, 1)
  const result = (await stage.run(ctx) as { json: { narration: VideoNarration[]; expansion?: unknown } }).json
  return { narration: result.narration, requests, directory, output: result }
}
const texts = (chapter: VideoNarration) => chapter.sentences.map(item => item.text)

test('sentences the claim check rewrites onto the same claim words are kept once per slide', async () => {
  const { narration } = await ground([{ slideIndex: 0, sentences: [
    sentence('narration-0-0', 'Probing without examples is said to suit early risers.', hyphenated),
    sentence('narration-0-1', 'Early risers are said to benefit from an example-free probe.', hyphenated),
    sentence('narration-0-2', 'Morning drowsiness is handled by a probe with no examples.', hyphenated),
  ] }])
  expect(texts(narration[0])).toEqual(['Zero-shot probing works best for sleepy mornings.'])
})

test('a rewritten sentence that repeats an earlier slide is dropped when its slide has something else to say', async () => {
  const { narration } = await ground([
    { slideIndex: 0, sentences: [sentence('narration-0-0', 'Probing without examples is said to suit early risers.', hyphenated)] },
    { slideIndex: 1, sentences: [
      sentence('narration-1-0', 'Mirrored lanterns doubled the harvest.', plain),
      sentence('narration-1-1', 'Another loose wording about early risers and probes.', hyphenated),
    ] },
  ])
  expect(texts(narration[0])).toEqual(['Zero-shot probing works best for sleepy mornings.'])
  expect(texts(narration[1])).toEqual(['Mirrored lanterns doubled the harvest.'])
})

test('a slide whose only sentence repeats an earlier slide still says it', async () => {
  const { narration } = await ground([
    { slideIndex: 0, sentences: [sentence('narration-0-0', 'Probing without examples is said to suit early risers.', hyphenated)] },
    { slideIndex: 1, sentences: [sentence('narration-1-0', 'Another loose wording about early risers and probes.', hyphenated)] },
  ])
  expect(narration[1].sentences).toHaveLength(1)
})

test('hyphenated words keep their hyphen when the claim check rewrites a sentence from its quote', async () => {
  const { narration, directory } = await ground([{ slideIndex: 0, sentences: [sentence('narration-0-0', 'Probing without examples is said to suit early risers.', hyphenated)] }])
  expect(narration[0].sentences[0].text).toContain('Zero-shot')
  expect(readFileSync(join(directory, 'slide-0-sentence-0.json'), 'utf8')).not.toContain('Zeroshot')
})

test('a rewritten sentence that repeats a later slide is dropped too, so the Recap is not echoed by an earlier slide', async () => {
  const slides = [slideOf('Bullets', 'Alpha', [hyphenated, plain]), slideOf('Recap', 'Recap', [hyphenated])]
  const { narration } = await ground([
    { slideIndex: 0, sentences: [sentence('narration-0-0', 'Mirrored lanterns doubled the harvest.', plain), sentence('narration-0-1', 'Probing without examples is said to suit early risers.', hyphenated)] },
    { slideIndex: 1, sentences: [sentence('narration-1-0', 'Zero-shot probing works best for sleepy mornings.', hyphenated)] },
  ], { slides })
  expect(texts(narration[0])).toEqual(['Mirrored lanterns doubled the harvest.'])
  expect(texts(narration[1])).toEqual(['Zero-shot probing works best for sleepy mornings.'])
})

test('a transition naming the slide title word for word is kept as written, not rewritten by the claim check', async () => {
  const slides = [slideOf('Bullets', 'Final Results Summary', [plain])]
  const { narration } = await ground([{ slideIndex: 0, sentences: [
    sentence('narration-0-0', 'Mirrored lanterns doubled the harvest.', plain),
    sentence('narration-0-1', 'Next, Final Results Summary.', undefined, 'connective'),
  ] }], { slides })
  expect(texts(narration[0])).toEqual(['Mirrored lanterns doubled the harvest.', 'Next, Final Results Summary.'])
})

test('a transition that is not the slide title still goes through the claim check', async () => {
  const slides = [slideOf('Bullets', 'Final Results Summary', [plain])]
  const { narration } = await ground([{ slideIndex: 0, sentences: [
    sentence('narration-0-0', 'Mirrored lanterns doubled the harvest.', plain),
    sentence('narration-0-1', 'Next, The Harvest Doubled In Full.', undefined, 'connective'),
  ] }], { slides })
  expect(texts(narration[0])).not.toContain('Next, The Harvest Doubled In Full.')
})

// Slides that top-up tests share: a content slide owning three claims and a Recap citing three claims of its own.
const topClaims = [plain, claimOf('c3', 'Copper kettles heated the bread ovens evenly across the valley'), claimOf('c4', 'Wind pumps moved water uphill to the terraced orchards')]
const recapClaims = [claimOf('c5', 'Lantern mirrors raised the yearly harvest'), claimOf('c6', 'Copper kettles warmed ovens for bakers'), claimOf('c7', 'Wind pumps watered the high orchards')]
const topUpSlides = () => [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Harvest Methods', topClaims), slideOf('Recap', 'Recap', recapClaims)]
const topUpNarration = (recap: string[] = []): VideoNarration[] => [{ slideIndex: 0, sentences: [] },
  { slideIndex: 1, sentences: [sentence('narration-1-0', 'Mirrored lanterns doubled the harvest.', plain)] },
  { slideIndex: 2, sentences: recap.map((text, index) => sentence(`narration-2-${index}`, text, recapClaims[index])) }]

test('a slide left under its budget by the claim checks is expanded again with every kept sentence named, and the additions are checked the same way', async () => {
  const expand = (request: LlamaChatRequest) => {
    const prompt = String(request.messages[0].content)
    expect(prompt).toContain('Already said on this slide')
    expect(prompt).toContain('Mirrored lanterns doubled the harvest.')
    return { sentences: [{ text: `${topClaims[1].claim}.`, claimIds: ['c3'] }, { text: 'Loose words on windy pumps that move water.', claimIds: ['c4'] }] }
  }
  const { narration, output } = await ground(topUpNarration(['Lantern mirrors raised the yearly harvest.', 'Copper kettles warmed ovens for bakers.', 'Wind pumps watered the high orchards.']),
    { slides: topUpSlides(), claims: [...topClaims, ...recapClaims], expansion: { minutes: 1, style: 'Standard' }, expand })
  // The loose sentence is rewritten onto its claim's words by the same check as every other sentence.
  // The video is still short of its length, so the slide also opens by naming its title.
  expect(texts(narration[1])).toEqual(['Next, Harvest Methods.', 'Mirrored lanterns doubled the harvest.', `${topClaims[1].claim}.`, `${topClaims[2].claim}.`])
  expect(new Set(narration[1].sentences.map(item => item.id)).size).toBe(narration[1].sentences.length)
  expect('expansion' in output).toBe(false)
})

test('a top-up resumes from saved pieces: the same Job again asks the engine for nothing', async () => {
  const setup = { slides: topUpSlides(), claims: [...topClaims, ...recapClaims], expansion: { minutes: 1, style: 'Standard' },
    expand: () => ({ sentences: [{ text: `${topClaims[1].claim}.`, claimIds: ['c3'] }] }) }
  const recap = ['Lantern mirrors raised the yearly harvest.', 'Copper kettles warmed ovens for bakers.', 'Wind pumps watered the high orchards.']
  const first = await ground(topUpNarration(recap), setup)
  const second = await ground(topUpNarration(recap), { ...setup, directory: first.directory })
  expect(first.requests.length).toBeGreaterThan(0)
  expect(second.requests).toHaveLength(0)
  expect(texts(second.narration[1])).toEqual(texts(first.narration[1]))
})

test('top-up is bounded: a writer that only repeats itself ends the rounds', async () => {
  let calls = 0
  const { narration } = await ground(topUpNarration(['Lantern mirrors raised the yearly harvest.', 'Copper kettles warmed ovens for bakers.', 'Wind pumps watered the high orchards.']),
    { slides: topUpSlides(), claims: [...topClaims, ...recapClaims], expansion: { minutes: 1, style: 'Standard' },
      expand: () => { calls++; return { sentences: [{ text: 'Mirrored lanterns doubled the harvest.', claimIds: ['c2'] }] } } })
  expect(calls).toBeLessThanOrEqual(9)
  expect(texts(narration[1])).toContain('Mirrored lanterns doubled the harvest.')
})

test('a Recap the claim checks cut to one sentence is restored to three from the words of its own claims', async () => {
  const { narration } = await ground(topUpNarration(['Lantern mirrors raised the yearly harvest.']),
    { slides: topUpSlides(), claims: [...topClaims, ...recapClaims], expansion: { minutes: 1, style: 'Standard' } })
  expect(texts(narration[2])).toEqual(['Lantern mirrors raised the yearly harvest.', 'Copper kettles warmed ovens for bakers.', 'Wind pumps watered the high orchards.'])
})

test('a cited content slide left under 20 words is given its own claims read out', async () => {
  const long = [claimOf('c8', 'Terraced orchards along the river valley produced mild apples every autumn season'),
    claimOf('c9', 'Stone bridges linked the orchards to markets across the eastern hills')]
  const slides = [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Orchard Output', long)]
  const { narration } = await ground([{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [sentence('narration-1-0', 'Short words only.', long[0])] }],
    { slides, claims: long, expansion: { minutes: 1, style: 'Standard' } })
  const words = narration[1].sentences.reduce((sum, item) => sum + item.text.split(/\s+/).length, 0)
  expect(words).toBeGreaterThanOrEqual(20)
  expect(narration[1].sentences.some(item => item.kind === 'factual')).toBe(true)
})

test('a sentence the claim check passes as written is dropped when it rewords one the check rewrote earlier on the slide', async () => {
  const slides = [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Harvest Methods', topClaims)]
  const rewording = 'Mirrored lanterns lit the barns at night.'
  const { narration } = await ground([{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [
    sentence('narration-1-0', 'Loose words about the harvest and its lights.', plain),
    sentence('narration-1-1', rewording, plain),
    sentence('narration-1-2', `${topClaims[1].claim}.`, topClaims[1]),
  ] }], { slides, claims: topClaims, expansion: { minutes: 1, style: 'Standard' }, supported: [rewording] })
  expect(texts(narration[1])).toContain('Mirrored lanterns doubled the harvest.')
  expect(texts(narration[1])).not.toContain(rewording)
})

test('a Recap sentence the claim check rewrites into a near-copy of an earlier slide is dropped, and the Recap is restored to three sentences', async () => {
  const said = claimOf('k1', 'Mirrored lanterns doubled the valley harvest')
  const points = [claimOf('r1', 'Mirrored lanterns doubled the valley harvest each autumn'), claimOf('r2', 'Copper kettles warmed ovens for bakers'),
    claimOf('r3', 'Wind pumps watered the high orchards')]
  const slides = [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Harvest Methods', [said]), slideOf('Recap', 'Recap', points)]
  const { narration } = await ground([{ slideIndex: 0, sentences: [] },
    { slideIndex: 1, sentences: [sentence('narration-1-0', 'Mirrored lanterns doubled the valley harvest.', said)] },
    { slideIndex: 2, sentences: [sentence('narration-2-0', 'Lanterns are said to help farms.', points[0]), sentence('narration-2-1', 'Copper kettles warmed ovens for bakers.', points[1])] },
  ], { slides, claims: [said, ...points], expansion: { minutes: 1, style: 'Standard' } })
  // The near-copy and every fallback that would repeat slide 1 are left out; a point not yet said is read, then the Recap is introduced.
  expect(texts(narration[2])).toEqual(['Let us recap the key points.', 'Copper kettles warmed ovens for bakers.', 'Wind pumps watered the high orchards.'])
})

test('a cited slide whose read-outs would only reword what it already says reaches 20 words by naming its title', async () => {
  const only = claimOf('c8', 'Terraced orchards along the river produced mild apples')
  const told = 'The study says terraced orchards by the river gave mild apples to the town in the autumn season.'
  const slides = [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Orchards Along The River', [only])]
  const { narration } = await ground([{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [sentence('narration-1-0', told, only)] }],
    { slides, claims: [only], expansion: { minutes: 1, style: 'Standard' }, supported: [told] })
  expect(texts(narration[1])).toEqual(['Next, Orchards Along The River.', told])
})

test('a video still under its word goal after the top-up reads out the unspoken claims of slides under their budget', async () => {
  const many = [claimOf('c8', 'Terraced orchards along the river produced mild apples every autumn season'),
    claimOf('c9', 'Stone bridges linked the orchards to markets across the eastern hills'),
    claimOf('c10', 'Night frosts rarely reached the lower terraces near the warm river')]
  const slides = [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Orchard Output', many)]
  const { narration } = await ground([{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [sentence('narration-1-0', `${many[0].claim}.`, many[0])] }],
    { slides, claims: many, expansion: { minutes: 1, style: 'Standard' } })
  expect(texts(narration[1])).toEqual(['Next, Orchard Output.', ...many.map(claim => `${claim.claim}.`)])
})

test('a video still under its word goal reads out the ledger’s claims no slide cites that share the words a slide shows', async () => {
  const owned = claimOf('c8', 'Terraced orchards along the river produced mild apples every autumn season')
  const detail = claimOf('c9', 'Orchard output doubled once stone bridges reached the river markets')
  const elsewhere = claimOf('c10', 'Night frosts rarely reached the lower terraces near the warm river')
  const slides = [slideOf('Title', 'Valley Farming'), slideOf('Bullets', 'Orchard Output', [owned])]
  const { narration } = await ground([{ slideIndex: 0, sentences: [] }, { slideIndex: 1, sentences: [sentence('narration-1-0', `${owned.claim}.`, owned)] }],
    { slides, claims: [owned, detail, elsewhere], expansion: { minutes: 1, style: 'Standard' } })
  expect(texts(narration[1])).toEqual(['Next, Orchard Output.', `${owned.claim}.`, `${detail.claim}.`])
})
