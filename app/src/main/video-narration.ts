import type { Deck, DeckSlide } from '../shared/deck'
import { videoTargets, videoSentenceCues, type VideoTarget } from '../shared/video-targets'
import { layoutSpecs } from './slides-layouts'
import type { VideoCue, VideoNarration, VideoSentence } from '../shared/video'
import type { VideoInput } from '../shared/video'
import type { LlamaChatRequest } from './llama-server'
import type { LedgerClaim } from './source-ledger'
import type { Citation } from './grounding'
import { cleanSpokenText } from './narration-text'

export const wordCount = (text: string) => text.match(/\S+/g)?.length ?? 0
export const citationKey = (citation: Pick<Citation, 'sourceId' | 'quote'>) => JSON.stringify([citation.sourceId, citation.quote])
export function welcomeText(title: string, jobId: string): string {
  const subject = title.replace(/[.!?]+$/, '')
  const openings = [`Today we're looking at ${subject}.`, `Welcome to this video on ${subject}.`, `In this video, we'll explore ${subject}.`]
  return openings[(parseInt(jobId.replaceAll('-', '').slice(0, 8), 16) || 0) % openings.length]
}
export type PlannedTarget = VideoTarget & { claimIds: string[] }
export type PlannedSlide = { slideIndex: number; slide: DeckSlide; targets: PlannedTarget[]; claims: LedgerClaim[]; budget: number }
export type NarrationPlan = { slides: PlannedSlide[]; fixedWords: number; welcomeWords: number; targetWords: number }

function localizeSpans(slide: DeckSlide, slideIndex: number): void {
  const spanMap = new Map<string, string>(), used = new Set<string>()
  const localSpan = (id: string) => {
    if (spanMap.has(id)) return spanMap.get(id)!
    const stem = id.replace(/^slide-\d+-/, `slide-${slideIndex}-`)
    let spanId = stem
    for (let suffix = 2; used.has(spanId); suffix++) spanId = `${stem}-${suffix}`
    used.add(spanId)
    spanMap.set(id, spanId)
    return spanId
  }
  for (const bullet of slide.bullets) {
    bullet.spanId = localSpan(bullet.spanId ?? bullet.id)
    for (const sub of bullet.subBullets) sub.spanId = localSpan(sub.spanId ?? sub.id)
  }
  for (const citation of slide.citations) if (citation.spanId) citation.spanId = localSpan(citation.spanId)
  if (slide.spanIds) for (const path of Object.keys(slide.spanIds)) slide.spanIds[path] = localSpan(slide.spanIds[path])
}

type SpecField = { items?: SpecField; properties?: Record<string, SpecField> }

/**
 * The layout fields of a slide in the order the Slides Job numbers their units (`slide-N-span-K`: the fields first, in layout order,
 * then the title, the bullets and the speaker notes). A field slide's Targets come from the layout, not from numbered bullets.
 */
function layoutUnitPaths(slide: DeckSlide): string[] {
  const fields = slide.layout ? (layoutSpecs as Record<string, { fields: Record<string, unknown> } | undefined>)[slide.layout]?.fields : undefined
  const paths: string[] = []
  const walk = (field: SpecField, value: unknown, path: string) => {
    if (field.items) { if (Array.isArray(value)) value.forEach((item, index) => walk(field.items!, item, `${path}.${index}`)); return }
    if (field.properties) { for (const [key, child] of Object.entries(field.properties)) walk(child, (value as Record<string, unknown> | undefined)?.[key], `${path}.${key}`); return }
    paths.push(path)
  }
  for (const [key, field] of Object.entries(fields ?? {})) walk(field as SpecField, (slide as unknown as Record<string, unknown>)[key], key)
  return paths
}

/** The Target path a layout field is shown in: a card or a timeline point is one Target for its two fields. */
const targetPathOfField = (path: string) => path.replace(/^(cards|points)\.(\d+)\..+$/, '$1.$2').replace(/^numbers\.(\d+)\.(?:value|label)$/, 'numbers.$1.value')
  .replace(/^sections\.(\d+)\.title$/, 'sections.$1').replace(/^(?:sectionTitle|subtitle)$/, 'title').replace(/^label$/, 'figure')

/**
 * Citations of a layout-field slide name positional span ids (`slide-4-span-3`), which no Target carries, and the number in them may even
 * belong to another slide. They are mapped, by the position alone, to the layout field they were numbered for, and renamed to that
 * Target's span id, so each claim is tied to the unit that states it. Bullet slides already match and are left alone.
 */
export function resolveCitationSpans(slide: DeckSlide, slideIndex: number): void {
  if (!slide.citations.some(citation => citation.spanId)) return
  const targets = videoTargets(slide, slideIndex)
  const known = new Set([...targets.map(target => target.spanId), ...slide.bullets.flatMap(bullet => [bullet, ...bullet.subBullets]).map(bullet => bullet.spanId ?? bullet.id)])
  if (slide.citations.every(citation => !citation.spanId || known.has(citation.spanId))) return
  const fields = layoutUnitPaths(slide)
  for (const citation of slide.citations) {
    if (!citation.spanId || known.has(citation.spanId)) continue
    const position = /-span-(\d+)$/.exec(citation.spanId)
    const field = position ? fields[Number(position[1])] : undefined
    const spanId = field ? slide.spanIds?.[targetPathOfField(field)] : undefined
    if (spanId) citation.spanId = spanId
  }
}

/** A Target's own citations (by span or marker), or an empty list when the slide gives none for it. */
function specificEvidence(slide: DeckSlide, target: VideoTarget) {
  const bullet = slide.bullets.flatMap(bullet => [bullet, ...bullet.subBullets]).find(bullet => bullet.spanId === target.spanId)
  const path = Object.keys(slide.spanIds ?? {}).find(path => slide.spanIds![path] === target.spanId) ?? ''
  const markers = bullet?.citationMarkers ?? slide.fieldCitationMarkers?.[path]
  const direct = slide.citations.filter(citation => citation.spanId === target.spanId)
  return direct.length ? direct : markers?.length ? slide.citations.filter(citation => markers.includes(citation.marker)) : []
}
const supports = (evidence: DeckSlide['citations'], claim: LedgerClaim) => evidence.some(citation => citation.citation && citationKey(citation.citation) === citationKey(claim))
/** The Target's text says what the claim says: two or more shared content words, half or more of the shorter one's. */
function matchesText(target: VideoTarget, claim: LedgerClaim): boolean {
  const left = contentWords(target.text), right = contentWords(claim.claim), shared = [...left].filter(word => right.has(word)).length
  return shared >= 2 && shared / Math.min(left.size, right.size) >= 0.5
}

export function mapTargets(slide: DeckSlide, slideIndex: number, claims: LedgerClaim[]): PlannedTarget[] {
  return videoTargets(slide, slideIndex).map(target => {
    const specific = specificEvidence(slide, target)
    if (specific.length) {
      // Claims worded as this very unit (Make video makes one per cited unit) belong to it alone, even when other units cite the same quote.
      const supporting = claims.filter(claim => supports(specific, claim))
      const exact = supporting.filter(claim => claim.claim === target.text)
      return { ...target, claimIds: (exact.length ? exact : supporting).map(claim => claim.id) }
    }
    const cited = claims.filter(claim => supports(slide.citations, claim))
    const matched = cited.filter(claim => matchesText(target, claim))
    return { ...target, claimIds: (matched.length ? matched : cited).map(claim => claim.id) }
  })
}

/** How strongly a slide shows a claim: 2 a Target cites it, 1 a Target's text states it, 0 only the slide cites it. */
function affinity(slide: DeckSlide, slideIndex: number, claim: LedgerClaim): number {
  const targets = videoTargets(slide, slideIndex)
  if (targets.some(target => supports(specificEvidence(slide, target), claim))) return 2
  return targets.some(target => matchesText(target, claim)) ? 1 : 0
}

/** Ownership and budgets are decided once, before the first narration request. */
export function planNarration(deck: Pick<Deck, 'title' | 'slides'>, claims: LedgerClaim[], minutes: number, jobId: string): NarrationPlan {
  deck.slides.forEach(resolveCitationSpans)
  deck.slides.forEach(localizeSpans)
  const isContent = (slide: DeckSlide) => !['Title', 'Recap', 'Closing', 'Sources'].includes(slide.layout ?? '')
  const cites = (slide: DeckSlide, claim: LedgerClaim) => slide.citations.some(citation => citation.citation && citationKey(citation.citation) === citationKey(claim))
  // Each claim belongs to one slide: among the content slides citing it, the one that shows it most directly,
  // then the one owning the fewest claims so far, then the earliest.
  // Claims sharing one quote travel together, so the slide that shows the quote can narrate each of them.
  const owned = deck.slides.map(() => [] as LedgerClaim[])
  const owners = new Map<string, number>()
  for (const claim of claims) {
    if (!claim.claim.trim()) continue
    const key = citationKey(claim)
    if (!owners.has(key)) {
      const candidates = deck.slides.map((_slide, index) => index).filter(index => isContent(deck.slides[index]) && cites(deck.slides[index], claim))
      if (!candidates.length) continue
      const rank = (index: number) => [affinity(deck.slides[index], index, claim), -owned[index].length]
      owners.set(key, candidates.reduce((best, index) => {
        const [a, b] = [rank(index), rank(best)]
        return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]) ? index : best
      }))
    }
    owned[owners.get(key)!].push(claim)
  }
  // A content slide whose cited claims all went to others (a continuation page, say) would only be named. Each such slide takes one
  // claim from a slide that has more than one, the claim it shows best and its owner shows least; a claim is still narrated once.
  const quotesOf = (index: number) => new Set(owned[index].map(citationKey))
  for (const [index, slide] of deck.slides.entries()) {
    if (!isContent(slide) || owned[index].length || !slide.citations.some(citation => citation.citation)) continue
    const candidates = [...owners].filter(([key, owner]) => owner !== index && quotesOf(owner).size > 1
      && slide.citations.some(citation => citation.citation && citationKey(citation.citation) === key))
    if (!candidates.length) continue
    const claimOf = (key: string) => owned[owners.get(key)!].find(claim => citationKey(claim) === key)!
    const score = ([key, owner]: [string, number]) => [affinity(slide, index, claimOf(key)), -affinity(deck.slides[owner], owner, claimOf(key)), owned[owner].indexOf(claimOf(key))]
    const [key, owner] = candidates.reduce((best, next) => {
      const [a, b] = [score(next), score(best)]
      return a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2]))) ? next : best
    })
    owned[index].push(...owned[owner].filter(claim => citationKey(claim) === key))
    owned[owner] = owned[owner].filter(claim => citationKey(claim) !== key)
    owners.set(key, index)
  }
  const slides = deck.slides.map((slide, slideIndex): PlannedSlide =>
    ({ slideIndex, slide, claims: owned[slideIndex], targets: mapTargets(slide, slideIndex, owned[slideIndex]), budget: 0 }))
  const welcomeWords = wordCount(welcomeText(deck.title, jobId))
  const fixedWords = welcomeWords + slides.reduce((sum, { slide }) => sum
    + (slide.layout === 'Recap' ? slide.bullets.slice(0, 4).reduce((n, point) => n + wordCount(point.text) + 5, 0)
      : slide.layout === 'Closing' ? wordCount(deck.title) + 8 : 0), 0)
  const content = slides.filter(({ slide }) => isContent(slide))
  allocateBudgets(content, Math.max(0, minutes * 150 - fixedWords))
  return { slides, fixedWords, welcomeWords, targetWords: minutes * 150 }
}

/** A ledger claim no slide cites goes to the slide whose shown words it shares most, at least this many content words. */
const DETAIL_SHARED_WORDS = 2

/**
 * Widens the claims of the content slides that own claims with the ledger's claims that no slide cites: detail on what the slide shows,
 * each grounded in a quote of its own, so a deeper sentence can cite what it adds. Each goes to the one slide whose title and Targets share
 * the most of its content words (DETAIL_SHARED_WORDS or more; the earliest on a tie). Budgets and Targets stay as planned.
 */
export function withSlideDetail(plan: NarrationPlan, claims: LedgerClaim[]): NarrationPlan {
  const cited = new Set(plan.slides.flatMap(item => item.slide.citations.flatMap(citation => citation.citation ? [citationKey(citation.citation)] : [])))
  const owned = new Set(plan.slides.flatMap(item => item.claims.map(claim => claim.id)))
  const shown = new Map(plan.slides.filter(item => item.claims.length && !['Title', 'Recap', 'Closing', 'Sources'].includes(item.slide.layout ?? ''))
    .map(item => [item.slideIndex, contentWords([item.slide.title ?? '', ...item.targets.map(target => target.text)].join(' '))]))
  const detail = new Map<number, LedgerClaim[]>()
  for (const claim of claims) {
    if (!claim.claim.trim() || owned.has(claim.id) || cited.has(citationKey(claim))) continue
    const words = [...contentWords(claim.claim)]
    let best: [number, number] | undefined
    for (const [slideIndex, topic] of shown) {
      const shared = words.filter(word => topic.has(word)).length
      if (shared >= DETAIL_SHARED_WORDS && shared > (best?.[1] ?? 0)) best = [slideIndex, shared]
    }
    if (best) detail.set(best[0], [...detail.get(best[0]) ?? [], claim])
  }
  return { ...plan, slides: plan.slides.map(item => detail.has(item.slideIndex) ? { ...item, claims: [...item.claims, ...detail.get(item.slideIndex)!] } : item) }
}

/**
 * Budgets sum to the words available. A slide with claims gets 0.6–1.4× the average share, weighted by its claims and
 * Targets; a slide without claims can only name its Targets, so it gets a short budget and its words go to the others.
 */
export function allocateBudgets(content: PlannedSlide[], available: number): void {
  if (!content.length) return
  const share = available / content.length
  const bare = content.filter(item => !item.claims.length)
  for (const item of bare) item.budget = Math.min(Math.round(share * 0.4), 8 + item.targets.reduce((sum, target) => sum + wordCount(target.text) + 3, 0))
  const supported = content.filter(item => item.claims.length)
  if (!supported.length) return
  const pool = available - bare.reduce((sum, item) => sum + item.budget, 0)
  const mean = pool / supported.length
  const weights = supported.map(item => item.claims.length + item.targets.length / 2)
  const meanWeight = weights.reduce((a, b) => a + b, 0) / weights.length
  const raw = weights.map(weight => mean * Math.min(1.4, Math.max(0.6, weight / meanWeight)))
  const scale = pool / raw.reduce((a, b) => a + b, 0)
  supported.forEach((item, index) => { item.budget = Math.floor(raw[index] * scale) })
  supported[0].budget += Math.max(0, Math.floor(pool) - supported.reduce((sum, item) => sum + item.budget, 0))
}

const stopWords = new Set('a an the and or of to in on for with by from at as is are was were be been this that these those it its into than then there their which who what when where how also both each while using used use across over per via not no can could may might will would should our we us you your next finally first second third let lets'.split(' '))
export const contentWords = (text: string) => new Set((text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []).filter(word => word.length > 1 && !stopWords.has(word)))
export function repeatsSentence(a: string, b: string): boolean {
  const normalize = (text: string) => (text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []).join(' ')
  if (normalize(a) === normalize(b)) return true
  const left = contentWords(a), right = contentWords(b), shorter = Math.min(left.size, right.size)
  return shorter >= 3 && [...left].filter(word => right.has(word)).length / shorter >= 0.7
}
/** Share of the shorter sentence's content words that the other sentence also uses. */
function overlap(a: string, b: string): number {
  const left = contentWords(a), right = contentWords(b), shorter = Math.min(left.size, right.size)
  return shorter ? [...left].filter(word => right.has(word)).length / shorter : 0
}
function stripClaimIds(text: string): string {
  const hadId = /\bc\d+\b|\bclaim\s+c?\d+/i.test(text)
  const stripped = text.replace(/\bclaim\s+c?\d+\s*(?:(?:states|notes|indicates|reports|suggests|shows|explains|says|describes|demonstrates|finds|confirms)\s+(?:that\s+)?|:\s*)?/gi, '')
    .replace(/\bclaimIds?\b/g, '').replace(/^(?:pros|cons|note|details|summary)\s*:\s*/i, '')
    .replace(/\bc\d+\b/gi, '').replace(/\(\s*\)|\[\s*\]/g, '').replace(/\s+([,.!?])/g, '$1').replace(/\s+/g, ' ').trim()
  // An attribution left without its id ("as indicated by c3." or the model's own "as indicated by.") must not dangle.
  const dangling = hadId ? /,?\s*(?:as (?:indicated|shown|noted|stated|reported|described|seen|supported) (?:by|in)|according to|per|see|from|in|by)\s*([.!?])$/i
    : /,?\s*(?:as (?:indicated|shown|noted|stated|reported|described|seen|supported) (?:by|in)|according to|per)\s*([.!?])$/i
  return stripped.replace(dangling, '$1').replace(/^\p{L}/u, letter => letter.toUpperCase())
}
export const claimCitation = (claim: LedgerClaim): Citation => ({ sourceId: claim.sourceId, quote: claim.quote,
  passage: { page: claim.location.number, text: claim.passageText }, ...(claim.figureId ? { figureId: claim.figureId } : {}) })
type DraftSentence = { kind: string; text: string; claimIds: string[]; cues?: unknown; revealSpanIds?: unknown }

const isPage = (slide: DeckSlide) => slide.layout === 'SourcePage'
const MAX_PAGE_CUES = 2

/**
 * The marks for a sentence on a Source page. The writer names the lines it is about (laser, ring or highlighter); any it names that
 * are not on this page are dropped. A sentence with none left points at the line it shares the most words with, as a laser,
 * a ring when the line holds a number the sentence says, or a highlighter when the sentence reads the line out. When it shares no
 * word with any line, only the page's first sentence points (at the first line); later ones leave the page alone.
 */
export function pageCues(draft: unknown, text: string, targets: PlannedTarget[], introducing: boolean): VideoCue[] {
  const named = videoSentenceCues(draft, targets).slice(0, MAX_PAGE_CUES)
  if (named.length) return named
  const spoken = contentWords(text)
  const best = targets.map((target, index) => {
    const words = contentWords(target.text)
    return { target, index, size: words.size, shared: [...words].filter(word => spoken.has(word)).length }
  }).filter(candidate => candidate.shared > 0).sort((a, b) => b.shared - a.shared || a.size - b.size || a.index - b.index)[0]
  if (!best) return introducing && targets[0] ? [{ type: 'laser', spanId: targets[0].spanId }] : []
  const numbers = best.target.text.match(/\p{N}+(?:[.,]\p{N}+)*/gu) ?? []
  const type = best.size >= 3 && best.shared === best.size ? 'highlight' : numbers.some(number => text.includes(number)) ? 'emphasis' : 'laser'
  return [{ type, spanId: best.target.spanId }]
}

/**
 * Spreads the pointing over a slide that reveals three or more Targets, as the video checker asks: when three or more sentences point and
 * one unit takes more than 60% of their first marks (or every one), the latest sentences pointing there stop pointing at it.
 */
export function spreadCues(sentences: VideoSentence[]): void {
  if (new Set(sentences.flatMap(sentence => sentence.revealSpanIds)).size < 3) return
  for (;;) {
    const first = sentences.flatMap(sentence => sentence.cues.slice(0, 1).map(cue => cue.spanId))
    if (first.length < 3) return
    const counts = new Map<string, number>()
    for (const spanId of first) counts.set(spanId, (counts.get(spanId) ?? 0) + 1)
    const [top, count] = [...counts].reduce((best, next) => next[1] > best[1] ? next : best)
    if (counts.size >= 2 && count <= Math.ceil(6 * first.length / 10)) return
    const last = [...sentences].reverse().find(sentence => sentence.cues[0]?.spanId === top)!
    last.cues = last.cues.filter(cue => cue.spanId !== top)
  }
}

/** Transitions that name no topic, for a slide whose title cannot be spoken (it holds a number) or is too long. Each is used once in a video. */
const topicless = /^(?:moving on|let us move on|turning to the next part|on to the next slide|let us continue|continuing)[.!]$/i
export const topiclessTransitions = ['Moving on.', 'Let us move on.', 'Turning to the next part.', 'On to the next slide.', 'Let us continue.', 'Continuing.']

/** A transition that names its slide's title ("Next, <title>."): the narration's own words, which repeat no fact. */
const namesSlide = (sentence: Pick<VideoSentence, 'kind' | 'text'>) => sentence.kind === 'connective' && /^Next, /.test(sentence.text)

/**
 * The sentence a new one repeats, if any, judged as the video checker judges a script. `earlier` is the rest of the video; `sameSlide` is
 * what its own slide already says. Anywhere in the video, a sentence repeats one with the same words, or one sharing 70% or more of the
 * shorter sentence's content words (three or more). On one slide, a sentence citing the same quote as another also repeats it when half
 * the shorter one's content words are shared: restating the same evidence adds length, not explanation. A title transition only repeats
 * the same transition. Every path that keeps a sentence (writing, expansion, read-outs and the claim checks) uses this one rule.
 */
export function repeatedSentence(sentence: Pick<VideoSentence, 'kind' | 'text' | 'citations'>, earlier: readonly VideoSentence[], sameSlide: readonly VideoSentence[] = []): VideoSentence | undefined {
  const spoken = (value: string) => (value.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []).join(' ')
  const all = [...earlier, ...sameSlide]
  if (namesSlide(sentence)) return all.find(other => other.kind === 'connective' && spoken(other.text) === spoken(sentence.text))
  const quotes = new Set(sentence.citations.map(citation => citation.quote))
  return all.find(other => !namesSlide(other) && repeatsSentence(other.text, sentence.text))
    ?? sameSlide.find(other => other.citations.some(citation => quotes.has(citation.quote)) && overlap(other.text, sentence.text) >= 0.5)
}

/**
 * The unit a sentence is about, when the cited unit shares its quote with other units on the slide: the unit (not a heading, and not one the
 * sentence already covers) whose text shares the most content words with the sentence. A tie keeps the cited unit.
 */
function closestSharingUnit(cited: PlannedTarget, covered: PlannedTarget[], plan: PlannedSlide, claimIds: string[], text: string): PlannedTarget {
  if (/heading$/.test(cited.kind)) return cited
  const keys = new Set(plan.claims.filter(claim => claimIds.includes(claim.id) && cited.claimIds.includes(claim.id)).map(citationKey))
  const sharing = (target: PlannedTarget) => target.claimIds.some(id => { const claim = plan.claims.find(item => item.id === id); return claim && keys.has(citationKey(claim)) })
  const spoken = contentWords(text)
  const score = (target: PlannedTarget) => [...contentWords(target.text)].filter(word => spoken.has(word)).length
  let best = cited
  for (const target of plan.targets)
    if (target !== cited && !/heading$/.test(target.kind) && sharing(target) && !covered.includes(target) && score(target) > score(best)) best = target
  return best
}

/** All generated and fallback text goes through the same deterministic checks. */
export function checkNarration(value: unknown, plan: PlannedSlide, previous: VideoSentence[], sameSlide: VideoSentence[] = []): VideoSentence[] {
  const draft = value as { sentences?: DraftSentence[] } | undefined
  if (!Array.isArray(draft?.sentences)) return []
  const kept: VideoSentence[] = []
  let transitions = 0
  for (const sentence of draft.sentences) {
    if (!sentence || typeof sentence.text !== 'string' || !Array.isArray(sentence.claimIds)) continue
    // Cue marks the writer put into the words are taken out (and kept as cues); a sentence that was only marks is dropped.
    const cleaned = cleanSpokenText(sentence.text)
    let text = stripClaimIds(cleaned.text)
    // A fact never opens with a borrowed "Next, <label>:" (the writer echoes the previous slide's transition): the label is dropped.
    if (sentence.kind === 'factual') text = text.replace(/^(?:next|now|finally),\s+[^.:!?]{1,80}:\s+(?=\S)/i, '').replace(/^\p{L}/u, letter => letter.toUpperCase())
    if (cleaned.text !== sentence.text && wordCount(text) < 3) continue
    const named = Array.isArray(sentence.cues) || cleaned.cues.length ? [...(Array.isArray(sentence.cues) ? sentence.cues : []), ...cleaned.cues] : sentence.cues
    if (!text || !['factual', 'connective'].includes(sentence.kind)) continue
    if (sentence.claimIds.some(id => !plan.claims.some(claim => claim.id === id))) continue
    const citations = plan.claims.filter(claim => sentence.claimIds.includes(claim.id)).map(claimCitation)
    if (sentence.kind === 'factual' && !citations.length) continue
    const earlier = [...previous.filter(sentence => sentence.id !== 'narration-welcome'), ...kept]
    if (repeatedSentence({ kind: sentence.kind as VideoSentence['kind'], text, citations }, earlier, [...sameSlide, ...kept])) continue
    // The Presenter reports the Sources; a factual sentence in the first person reads as the Presenter's own work.
    if (sentence.kind === 'factual' && /\b(?:we|we're|we've|our|ours|us)\b/i.test(text)) continue
    if (/\b(?:our (?:model|study|work|approach|results|method)|we (?:trained|found|built|propose|developed|achieved|used))\b/i.test(text)) continue
    let covered = plan.targets.filter(target => target.claimIds.some(id => sentence.claimIds.includes(id)))
    if (sentence.kind === 'connective') {
      if (/\p{N}/u.test(text) || transitions || wordCount(text) > 24 || sentence.claimIds.length) continue
      const topic = text.match(/^(?:(?:now|next|finally)[,:]?\s+|let(?:'s| us) (?:consider|look at|turn to)\s+)(.+?)[.!]?$/i)?.[1]
      const visible = contentWords([plan.slide.title, ...plan.targets.map(target => target.text)].join(' '))
      // A transition that names no topic ("Moving on.") is fine; one that does must name words the slide shows.
      if (!topicless.test(text) && (!topic || wordCount(topic) > 6 || [...contentWords(topic)].some(word => !visible.has(word)))) continue
      // "Next, <title>" is the slide's own title, word for word: the writer's casing is put right, any other topic is dropped.
      // (A Source page's "title" is only a heading of its text, so pages keep what was written.)
      const next = isPage(plan.slide) ? undefined : /^next,\s+(.+?)\.?$/i.exec(text)?.[1]
      if (next !== undefined) {
        const title = (plan.slide.title ?? '').trim().replace(/\.$/, '')
        const plain = (value: string) => value.trim().toLowerCase().replace(/^(?:the|a|an)\s+/, '')
        if (!title || plain(next) !== plain(title)) continue
        text = `Next, ${title}.`
      }
      const prefix = text.match(/^(\w+)/)?.[1].toLowerCase()
      if (prefix === 'finally' && earlier.some(sentence => sentence.kind === 'connective' && /^finally\b/i.test(sentence.text))) continue
      transitions++
      covered = plan.targets.filter(target => [...contentWords(target.text)].some(word => contentWords(text).has(word)))
    }
    if (isPage(plan.slide)) {
      // A page is shown whole from the start, so nothing is revealed; the marks go on the lines the sentence is about.
      const cues = pageCues(named, text, plan.targets, !sameSlide.length && !kept.length)
      kept.push({ id: '', text, kind: sentence.kind as VideoSentence['kind'], citations, cues, revealSpanIds: [...new Set(cues.map(cue => cue.spanId))] })
      continue
    }
    // Units that share one quote may be cited through any of their claims: the sentence is about the unit whose words it says.
    let said = named
    if (sentence.kind === 'factual') {
      const moved = new Map<string, string>()
      covered = covered.map(target => { const better = closestSharingUnit(target, covered, plan, sentence.claimIds, text); if (better !== target) moved.set(target.spanId, better.spanId); return better })
      covered = covered.filter((target, index) => covered.indexOf(target) === index)
      if (moved.size && Array.isArray(named)) said = named.map(cue => cue && moved.has(cue.spanId) ? { ...cue, spanId: moved.get(cue.spanId) } : cue)
    }
    const cues = videoSentenceCues(said, covered)
    const range = covered.find(target => target.lineRange)
    if (range && !cues.some(cue => cue.type === 'highlight')) cues.push({ type: 'highlight', spanId: range.spanId, lineRange: range.lineRange })
    // The laser goes to the unit that states the claim: a part heading is covered by all its bullets' claims, so it points there last.
    const pointed = covered.find(target => !/heading$/.test(target.kind)) ?? covered[0]
    if (named === undefined && !range && pointed) cues.push({ type: 'laser', spanId: pointed.spanId })
    kept.push({ id: '', text, kind: sentence.kind as VideoSentence['kind'], citations, cues, revealSpanIds: covered.map(target => target.spanId) })
  }
  return kept
}

const thirdPerson = 'The Presenter reports on the Sources, so write in the third person ("the study", "the authors", "the classifier"); never say "we", "our" or "us" about the Sources’ work.'
export type NarrationWriter = (request: LlamaChatRequest) => Promise<unknown>
// The words of a sentence never hold tags, brackets or braces: marks go in `cues` only. (A `pattern` here makes the model's own
// output format fail on llama-server, so the rule is a description, the prompt, and the cleaning in `checkNarration`.)
const plainText = { type: 'string', description: 'Plain spoken words only: no tags, brackets, braces, span ids or cue names.' }
const sentenceSchema = { type: 'object', additionalProperties: false, required: ['sentences'], properties: {
  sentences: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'claimIds'], properties: {
    text: plainText, claimIds: { type: 'array', items: { type: 'string' } },
  } } },
} }
const pageSentenceSchema = { type: 'object', additionalProperties: false, required: ['sentences'], properties: {
  sentences: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'claimIds', 'cues'], properties: {
    text: plainText, claimIds: { type: 'array', items: { type: 'string' } },
    cues: { type: 'array', maxItems: MAX_PAGE_CUES, items: { type: 'object', additionalProperties: false, required: ['type', 'spanId'], properties: {
      type: { type: 'string', enum: ['laser', 'emphasis', 'highlight'] }, spanId: { type: 'string' },
    } } },
  } } },
} }
const vocabulary = (style: VideoInput['teachingStyle']) => style === 'Simple' ? 'Use plain words and explain terms.' : style === 'Expert'
  ? "Assume the field's vocabulary; do not explain familiar terms." : 'Use clear language with brief explanations where helpful.'
/** The source text around a claim's quote: grounded detail an expansion can explain without inventing. */
export function claimContext(claim: LedgerClaim): string {
  const text = claim.passageText.replace(/\s+/g, ' ').trim()
  const at = text.indexOf(claim.quote.replace(/\s+/g, ' ').trim())
  return at < 0 ? text.slice(0, contextChars) : text.slice(Math.max(0, at - contextChars * 0.4), at + claim.quote.length + contextChars * 0.6).trim()
}
const contextChars = 500
const pageMarks = 'Each sentence has cues: the marks the Presenter makes on the page while saying it, on the Targets that sentence is about. laser: points at a line being discussed (the usual mark). emphasis: a ring round a line holding a key number or term. highlight: marks a line the sentence reads out or quotes. Use only spanIds from the Targets, vary the marks, and point at the first line (the page title) only to introduce the page. A sentence about no particular line has empty cues. The marks go ONLY in cues: a sentence\'s text is plain spoken words, never with span ids, tags, brackets, braces or the words laser, emphasis or highlight used as marks.'
function narrationRequest(plan: PlannedSlide, style: VideoInput['teachingStyle'], previous: VideoSentence[], feedback = '', withContext = false): LlamaChatRequest {
  const page = isPage(plan.slide)
  return { messages: [{ role: 'user', content: [
    `Write approximately ${plan.budget} words of Presenter narration. Spend this budget explaining the meaning of the claims in the order of the Targets, using complete sentences. Cite claim ids in claimIds. At most one transition sentence naming the slide subject, with no numbers and empty claimIds. ${thirdPerson}`,
    `Teaching style: ${style}. ${vocabulary(style)}`,
    `Slide: ${JSON.stringify({ layout: plan.slide.layout, title: plan.slide.title, kicker: plan.slide.kicker })}`,
    ...(page ? [pageMarks, `Go through the page's lines in order. For each one say what it says in your own words and what it means for the topic, in a sentence or two, so the whole page is explained. Use the whole budget: at least ${Math.round(plan.budget * 0.8)} words, unless the page says less than that.`] : []),
    `Targets:\n${JSON.stringify(page ? plan.targets.map(({ spanId, text }) => ({ spanId, text })) : plan.targets)}`,
    `Target words: ${plan.budget}.`,
    `Previous sentences (continuity only): ${JSON.stringify(previous.slice(-2).map(sentence => sentence.text))}`,
    ...(feedback ? [feedback] : []),
    `Claims:\n${JSON.stringify(plan.claims.map(claim => withContext ? { id: claim.id, claim: claim.claim, sourceText: claimContext(claim) } : { id: claim.id, claim: claim.claim }))}`,
  ].join('\n\n') }], temperature: 0.7, max_tokens: 3072,
  response_format: { type: 'json_schema', json_schema: { name: 'video_narration', strict: true, schema: page ? pageSentenceSchema : sentenceSchema } } }
}
function inferKinds(value: unknown): unknown {
  const draft = value as { sentences?: DraftSentence[] } | undefined
  return { sentences: Array.isArray(draft?.sentences) ? draft.sentences.map(sentence => ({ ...sentence,
    kind: sentence.kind ?? (sentence.claimIds?.length ? 'factual' : 'connective'),
  })) : [] }
}
// A Source page is on screen whole, so none of its Targets has to be revealed by a sentence; a page with no claims is the exception: it can only name its lines.
const missingTargets = (plan: PlannedSlide, sentences: VideoSentence[]) => isPage(plan.slide) && plan.claims.length ? [] : plan.targets.filter(target => !sentences.some(sentence => sentence.revealSpanIds.includes(target.spanId)))

function repairTargets(plan: PlannedSlide, sentences: VideoSentence[], previous: VideoSentence[]): VideoSentence[] {
  for (const target of missingTargets(plan, sentences)) {
    const supporting = plan.claims.filter(claim => target.claimIds.includes(claim.id))
    for (const claim of supporting) {
      const fallback = checkNarration({ sentences: [{ kind: 'factual', text: claim.claim.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? `${claim.claim}.`, claimIds: [claim.id] }] }, plan, [...previous, ...sentences])
      if (fallback.length) { sentences.push(...fallback); break }
    }
    if (sentences.some(sentence => sentence.revealSpanIds.includes(target.spanId))) continue
    // If the evidence is already spoken on this slide, its sentence reveals the Target too.
    const covered = sentences.find(sentence => sentence.citations.some(citation => supporting.some(claim => citationKey(claim) === citationKey(citation))))
    if (covered) { covered.revealSpanIds.push(target.spanId); continue }
    // One transition per slide: later uncovered Targets appear with the slide's last sentence.
    if (sentences.some(sentence => sentence.kind === 'connective')) { sentences.at(-1)!.revealSpanIds.push(target.spanId); continue }
    // A Target with numbers or more than a short phrase is a statement, and a transition must not state it uncited
    // (or leave a dangling "The rate was"), so it is named by the slide title.
    const topic = /\p{N}/u.test(target.text) || contentWords(target.text).size < 2 || wordCount(target.text) > 4 ? plan.slide.title || target.text : target.text
    const subject = topic.replace(/\p{N}+(?:[.,]\p{N}+)*%?/gu, '').replace(/[.!?:]+$/, '').replace(/\s+/g, ' ').trim()
      .replace(/^(The|A|An)\b/, article => article.toLowerCase())
    // A Source page's heading is only a line of its text, so pages keep naming it the old way.
    const named = titleTransition(plan.slide)
    const lowered = (plan.slide.title ?? '').trim().replace(/\.$/, '').replace(/^(The|A|An)\b/, article => article.toLowerCase())
    const transitions = isPage(plan.slide) ? [`Next, ${subject}.`, `Now, ${subject}.`, `Let us consider ${subject}.`, `Finally, ${subject}.`] : named ? [named, `Now, ${lowered}.`, `Let us consider ${lowered}.`, `Finally, ${lowered}.`]
      : [...(subject && !/\p{N}/u.test(topic) && wordCount(subject) <= 6 ? [`Now, ${subject}.`, `Let us consider ${subject}.`] : []), ...topiclessTransitions]
    for (const text of transitions) {
      const fallback = checkNarration({ sentences: [{ kind: 'connective', text, claimIds: [] }] }, { ...plan, targets: [target] }, [...previous, ...sentences])
      if (fallback.length) { fallback[0].revealSpanIds = [target.spanId]; sentences.push(...fallback); break }
    }
    // A slide is never silent: with nothing else to say it announces its own title, so its Targets still appear.
    if (!sentences.length) sentences.push({ id: '', kind: 'connective', text: `Continuing with ${subject}.`, citations: [],
      cues: [{ type: 'laser', spanId: target.spanId }], revealSpanIds: [target.spanId] })
    if (!sentences.some(sentence => sentence.revealSpanIds.includes(target.spanId))) sentences.at(-1)?.revealSpanIds.push(target.spanId)
  }
  return sentences
}

export async function writeNarration(plan: PlannedSlide, style: VideoInput['teachingStyle'], previous: VideoSentence[], write: NarrationWriter): Promise<VideoSentence[]> {
  let sentences = checkNarration(inferKinds(await write(narrationRequest(plan, style, previous))), plan, previous)
  const missing = missingTargets(plan, sentences)
  if (missing.length) {
    const feedback = `Missing Targets: ${JSON.stringify(missing.map(target => target.text))}. Write a replacement explaining these Targets as well.`
    const retry = checkNarration(inferKinds(await write(narrationRequest(plan, style, previous, feedback))), plan, previous)
    sentences = checkNarration({ sentences: [...sentences, ...retry].map(sentence => ({ ...sentence,
      claimIds: plan.claims.filter(claim => sentence.citations.some(citation => citationKey(citation) === citationKey(claim))).map(claim => claim.id),
    })) }, plan, previous)
  }
  sentences = repairTargets(plan, sentences, previous)
  if (!plan.claims.length || sentences.some(sentence => sentence.kind === 'factual')) return sentences
  // The slide owns claims but nothing factual survived (a writer answer lost to repeats of earlier slides, say): ask once more with
  // the earlier wording named, unless the Targets retry above already did, then read out the slide's own units, which are the claims.
  if (!missing.length) {
    const feedback = `Your sentences repeated earlier narration or cited no claim. Write about this slide's own claims, each sentence citing its claim id in claimIds, in different words from these earlier sentences: ${JSON.stringify(previous.slice(-6).map(sentence => sentence.text))}.`
    const again = checkNarration(inferKinds(await write(narrationRequest(plan, style, previous, feedback))), plan, previous, sentences)
    sentences = repairTargets(plan, [...sentences, ...again.filter(sentence => sentence.kind === 'factual')], previous)
    if (sentences.some(sentence => sentence.kind === 'factual')) return sentences
  }
  return repairTargets(plan, [...sentences, ...readOuts(plan, previous)], previous)
}

/**
 * The slide's own units as spoken facts, so a slide that owns claims is never only a transition: each owned claim is read as the unit that
 * states it (the claim's words), citing its quote. Units that do not repeat earlier narration come first; if every one repeats, they are
 * all read anyway, since an owning slide must say something. Only the same-slide checks apply.
 */
function readOuts(plan: PlannedSlide, previous: VideoSentence[]): VideoSentence[] {
  const fresh = plan.claims.filter(claim => !previous.some(sentence => repeatsSentence(sentence.text, claimText(claim))))
  return checkNarration({ sentences: (fresh.length ? fresh : plan.claims).map(claim => ({ kind: 'factual', text: claimText(claim), claimIds: [claim.id] })) }, plan, [])
}
/** A claim's own words as one spoken sentence. */
const claimText = (claim: LedgerClaim) => claim.claim.trim().replace(/[.!?]*$/, '.')

/**
 * The transition that names a slide by its title, "Next, <title>.", when the title can be said: it is spoken exactly or not at all, so a
 * title holding a number (which a transition may not say, and must not mangle), ending in a question mark or colon, or longer than six
 * words has none. A Source page's heading is only a line of its text, so a page has none either.
 */
export function titleTransition(slide: DeckSlide): string | undefined {
  const title = (slide.title ?? '').trim().replace(/\.$/, '')
  return !isPage(slide) && title && !/\p{N}/u.test(title) && !/[?!:]$/.test(title) && wordCount(title) <= 6 ? `Next, ${title}.` : undefined
}
/** The Recap's own opening line. It names no fact, so it is said as written. */
export const RECAP_OPENER = 'Let us recap the key points.'

/**
 * Whether a transition is one the narration itself writes, word for word: "Next, <the slide's own title>." (casing and the title's
 * trailing full stop aside). Such a sentence names no fact; its words are the title's, so the claim checks must not rewrite it.
 */
export function isTitleTransition(text: string, slide: DeckSlide): boolean {
  if (isPage(slide)) return false
  const next = /^next,\s+(.+?)\.?$/i.exec(text.trim())?.[1]
  const plain = (value: string) => value.trim().toLowerCase().replace(/\.$/, '').replace(/^(?:the|a|an)\s+/, '')
  return next !== undefined && !!slide.title?.trim() && plain(next) === plain(slide.title)
}

/**
 * Sentences that restore a Recap cut short by the claim checks, none repeating `kept` (the Recap's own sentences) or `earlier` (the rest of
 * the video). Each Recap point whose evidence no kept sentence cites is read as the words of its supporting claims, which are grounded in
 * their quotes, or else as its takeaway, built from the point's own words. One sentence per point first; the spares replace any the claim
 * checks cut.
 */
export function recapFallbacks(plan: PlannedSlide, claims: LedgerClaim[], kept: VideoSentence[], earlier: VideoSentence[]): VideoSentence[] {
  const available = claims.filter(claim => plan.slide.citations.some(citation => citation.citation && citationKey(citation.citation) === citationKey(claim)))
  const spoken = new Set(kept.flatMap(sentence => sentence.citations.map(citationKey)))
  const primary: VideoSentence[] = [], spare: VideoSentence[] = []
  for (const target of mapTargets(plan.slide, plan.slideIndex, available).slice(0, 4)) {
    const supporting = available.filter(claim => target.claimIds.includes(claim.id))
    if (!supporting.length || supporting.some(claim => spoken.has(citationKey(claim)))) continue
    const point = { ...plan, targets: [target], claims: supporting }
    const drafts = [...supporting.map(claim => ({ text: claimText(claim), claimIds: [claim.id] })), { text: spokenTakeaway(target.text), claimIds: supporting.map(claim => claim.id) }]
    const options = drafts.flatMap(draft => checkNarration({ sentences: [{ kind: 'factual', ...draft }] }, point, earlier, kept)
      .map(sentence => ({ ...sentence, revealSpanIds: [target.spanId] })))
    primary.push(...options.slice(0, 1))
    spare.push(...options.slice(1))
  }
  return [...primary, ...spare]
}

/** The slide's own claims as spoken facts, for a slide the claim checks left short: only those that repeat nothing in `earlier` or `sameSlide`. */
export function claimReadOuts(plan: PlannedSlide, earlier: VideoSentence[], sameSlide: VideoSentence[]): VideoSentence[] {
  return plan.claims.flatMap(claim => checkNarration({ sentences: [{ kind: 'factual', text: claimText(claim), claimIds: [claim.id] }] }, plan, earlier, sameSlide))
}

const narrationWords = (sentences: VideoSentence[]) => sentences.reduce((sum, sentence) => sum + wordCount(sentence.text), 0)
/** A Source page's narration is cut from the end to 1.25 times its budget, so no page takes more than its share of the video. */
const PAGE_TRIM_FACTOR = 1.25
export function trimNarration(sentences: VideoSentence[], plan: PlannedSlide): VideoSentence[] {
  if (isPage(plan.slide)) {
    const trimmed = [...sentences]
    while (trimmed.length > 1 && narrationWords(trimmed) > Math.floor(plan.budget * PAGE_TRIM_FACTOR)) trimmed.pop()
    return trimmed
  }
  const kept = [...sentences]
  for (let i = kept.length - 1; i >= 0 && narrationWords(kept) > Math.floor(plan.budget * 1.5); i--) {
    if (kept[i].revealSpanIds.every(id => kept.some((sentence, index) => index !== i && sentence.revealSpanIds.includes(id)))) kept.splice(i, 1)
  }
  if (narrationWords(kept) <= Math.floor(plan.budget * 1.5)) return kept
  // Over its share even with every redundant sentence gone (a short video, a slide with many Targets): a Job never fails for length, so the
  // slide keeps the fewest sentences that still reveal all its Targets, even if that goes over 1.5 times its budget.
  const uncovered = new Set(sentences.flatMap(sentence => sentence.revealSpanIds))
  const cover = new Set<VideoSentence>()
  while (uncovered.size) {
    const gain = (sentence: VideoSentence) => sentence.revealSpanIds.filter(id => uncovered.has(id)).length
    const best = sentences.filter(sentence => !cover.has(sentence) && gain(sentence)).sort((a, b) => gain(b) - gain(a) || wordCount(a.text) - wordCount(b.text))[0]
    cover.add(best)
    best.revealSpanIds.forEach(id => uncovered.delete(id))
  }
  const fewest = sentences.filter(sentence => cover.has(sentence))
  return narrationWords(fewest) < narrationWords(kept) ? fewest : kept
}

export async function expandNarration(plan: NarrationPlan, narration: VideoNarration[], style: VideoInput['teachingStyle'], write: (slideIndex: number, request: LlamaChatRequest) => Promise<unknown>): Promise<void> {
  const total = () => narration.reduce((sum, chapter) => sum + narrationWords(chapter.sentences), 0) + plan.welcomeWords
  const shortfall = (item: PlannedSlide) => item.budget - narrationWords(narration[item.slideIndex].sentences)
  const exhausted = new Set<number>()
  for (let pass = 0; pass < expansionPasses; pass++) {
    const candidates = plan.slides.filter(item => item.claims.length && shortfall(item) > 0 && !exhausted.has(item.slideIndex))
      .sort((a, b) => shortfall(b) - shortfall(a))
    for (const item of candidates) {
      // The length goal stops expansion, except for a Source page still shorter than its minimum: each text page is explained.
      if (total() >= plan.targetWords * expansionGoal && narrationWords(narration[item.slideIndex].sentences) >= pageMinimum(item)) continue
      const chapter = narration[item.slideIndex]
      const remaining = shortfall(item)
      if (remaining <= 0) continue
      const previous = narration.flatMap(chapter => chapter.sentences)
      const expansion = { ...item, budget: remaining }
      // Expansion may explain the slide's own claims in more depth; near-duplicates are still dropped by the checks.
      const request = narrationRequest(expansion, style, chapter.sentences, [
        `Already said on this slide: ${JSON.stringify(chapter.sentences.map(sentence => sentence.text))}`,
        `Write about ${remaining} more words that go deeper into these claims using only what each claim and its sourceText say: add the details, conditions, definitions and reasons the sourceText gives, and how the claims relate to each other and to the Targets. Cite the claim whose sourceText you use. Add no judgements (robust, effective, significant) and nothing the sourceText does not state. Say new things; do not restate the sentences already said.`,
      ].join('\n\n'), true)
      // The slide already has its one transition; an expansion adds explanation only.
      const additions = checkNarration(inferKinds(await write(item.slideIndex, request)), expansion, previous, chapter.sentences).filter(sentence => sentence.kind === 'factual')
      if (!additions.length) { exhausted.add(item.slideIndex); continue }
      chapter.sentences = trimNarration(repairTargets(item, [...chapter.sentences, ...additions], narration.filter(other => other !== chapter).flatMap(chapter => chapter.sentences)), item)
    }
  }
}
/** A Source page with text is explained in at least this many words (or its whole budget, when that is less). */
export const PAGE_MINIMUM_WORDS = 30
const pageMinimum = (item: PlannedSlide) => isPage(item.slide) && item.targets.length ? Math.min(item.budget, PAGE_MINIMUM_WORDS) : 0
const expansionPasses = 3
const expansionGoal = 0.9

/** Reframe a takeaway as a spoken sentence without adding a factual assertion. */
function spokenTakeaway(text: string): string {
  const point = stripClaimIds(text).replace(/[.!?]+$/, '')
  const substitutions: [RegExp, string][] = [
    [/\bused\b/gi, 'employed'], [/\buses\b/gi, 'employs'], [/\bshowed\b/gi, 'demonstrated'],
    [/\bimproved\b/gi, 'enhanced'], [/\breduced\b/gi, 'lowered'], [/\bhelped\b/gi, 'was beneficial'],
    [/\btraining\b/gi, 'practice'], [/\bresults\b/gi, 'findings'], [/\bparticipants\b/gi, 'people taking part'],
  ]
  const rephrased = substitutions.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), point)
  return `The takeaway is that ${rephrased.replace(/^The /, 'the ')}.`
}

export async function writeEnding(plan: PlannedSlide, claims: LedgerClaim[], title: string, style: VideoInput['teachingStyle'], previous: VideoSentence[], jobId: string, write: NarrationWriter): Promise<VideoSentence[]> {
  if (plan.slide.layout === 'Closing') {
    const subject = stripClaimIds(title).replace(/\p{N}+(?:[.,]\p{N}+)*%?/gu, '').replace(/[.!?]+$/, '').trim()
    const signOffs = [`Thank you for exploring ${subject} with me.`, `This concludes our look at ${subject}.`, `Thanks for joining this introduction to ${subject}.`]
    const offset = (parseInt(jobId.replaceAll('-', '').slice(0, 8), 16) || 0) % signOffs.length
    const text = [...signOffs.slice(offset), ...signOffs.slice(0, offset)].find(text => !previous.some(sentence => repeatsSentence(sentence.text, text)))
    if (!text) throw new Error('Video Closing repeats earlier narration')
    return [{ id: '', text, kind: 'connective', citations: [], cues: [], revealSpanIds: plan.targets.map(target => target.spanId) }]
  }
  const available = claims.filter(claim => plan.slide.citations.some(citation => citation.citation && citationKey(citation.citation) === citationKey(claim)))
  const recap = { ...plan, claims: available, targets: mapTargets(plan.slide, plan.slideIndex, available).slice(0, 4) }
  const recapRequest = (feedback = '') => {
    const request = narrationRequest(recap, style, previous)
    request.messages[0].content = [
      `Write 3–4 complete spoken sentences, one per Recap point in order. Summarise each point in new words. Cite its supporting claim ids in claimIds. ${thirdPerson}`,
      `Teaching style: ${style}. ${vocabulary(style)}`,
      `Slide: ${JSON.stringify({ layout: 'Recap', title: plan.slide.title })}`,
      `Targets:\n${JSON.stringify(recap.targets)}`,
      ...(feedback ? [feedback] : []),
      `Claims:\n${JSON.stringify(available.map(({ id, claim }) => ({ id, claim })))}`,
    ].join('\n\n')
    return request
  }
  const kept = new Map<string, VideoSentence>()
  const take = (target: PlannedTarget, text: string | undefined, earlier: VideoSentence[], cues?: unknown) => {
    if (kept.has(target.spanId) || !text) return
    const point = { ...recap, targets: [target], claims: available.filter(claim => target.claimIds.includes(claim.id)) }
    const checked = checkNarration({ sentences: [{ kind: 'factual', text, claimIds: target.claimIds, cues }] }, point, [...earlier, ...kept.values()])
      .filter(sentence => sentence.kind === 'factual')[0]
    if (checked) kept.set(target.spanId, { ...checked, revealSpanIds: [target.spanId] })
  }
  const fromDraft = (value: unknown, missing: PlannedTarget[]) => {
    const sentences = (inferKinds(value) as { sentences: DraftSentence[] }).sentences
    // The model writes one sentence per point it was given, in order.
    const asked = missing.length === recap.targets.length ? recap.targets : missing
    for (const [index, target] of asked.entries()) {
      const candidate = sentences[index]
      take(target, candidate && /[.!?]$/.test(candidate.text) ? candidate.text : undefined, previous, candidate?.cues)
    }
  }
  const missing = () => recap.targets.filter(target => !kept.has(target.spanId))
  fromDraft(await write(recapRequest()), recap.targets)
  if (missing().length && kept.size < Math.min(3, recap.targets.length)) {
    const feedback = `Rewrite these points, ${JSON.stringify(missing().map(target => target.text))}, each as one complete sentence in the third person that says the point in new words.`
    fromDraft(await write(recapRequest(feedback)), missing())
  }
  // A point that still only repeats what an earlier slide said is asked once more, with those sentences named, so the Recap rewords
  // instead of restating (the takeaways below are the last resort).
  const repeated = previous.filter(sentence => missing().some(target => repeatsSentence(sentence.text, target.text)
    || sentence.citations.some(citation => target.claimIds.some(id => available.some(claim => claim.id === id && citationKey(claim) === citationKey(citation))))))
  if (missing().length && repeated.length) {
    const feedback = `Rewrite these points, ${JSON.stringify(missing().map(target => target.text))}, each as one complete sentence in the third person. Use completely different words and sentence structure from these sentences that were already spoken earlier in the video: ${JSON.stringify(repeated.slice(0, 6).map(sentence => sentence.text))}.`
    fromDraft(await write(recapRequest(feedback)), missing())
  }
  // A takeaway built from the point's own words: first against the whole video, then (a Recap restates earlier slides
  // by design) against the Recap's own sentences only. A style problem never fails the Job.
  for (const target of missing()) take(target, spokenTakeaway(target.text), previous)
  for (const target of missing()) take(target, spokenTakeaway(target.text), [])
  const sentences = recap.targets.flatMap(target => kept.get(target.spanId) ?? [])
  if (!sentences.length) return [{ id: '', text: RECAP_OPENER, kind: 'connective', citations: [], cues: [],
    revealSpanIds: recap.targets.map(target => target.spanId) }]
  return sentences
}
