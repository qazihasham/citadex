import type { LedgerClaim } from './source-ledger'
import { claimCitation, contentWords, wordCount } from './video-narration'
import { cleanSpokenText } from './narration-text'
import type { VideoSentence } from '../shared/video'

/** A page counts as at least this many words when time is shared, so a picture or a title page still gets a sentence or two. */
export const PAGE_WORDS_FLOOR = 30
/** A page counts as at most this many words, so one dense page cannot take the time of all the others. */
export const PAGE_WORDS_CAP = 120
/** A page the Sources give nothing to say about can only be named, so it gets a short line. */
export const BARE_PAGE_WORDS = 12
/** The deck's own claims for one page; more would let a page crowd out the others. */
export const MAX_DECK_CLAIMS_PER_PAGE = 4
/** A page with at least this many words of text is explained, even when the ledger found no claim in it. */
export const MIN_EXPLAINED_PAGE_WORDS = 5
/** A page's own text, used as claims, is cut into pieces of about this many words (at most MAX_DECK_CLAIMS_PER_PAGE of them). */
const FALLBACK_CLAIM_WORDS = 15
/** Other Sources add detail to a page, but only a few claims per page. */
export const MAX_EXTRA_CLAIMS_PER_PAGE = 3
/** Content words a claim must share with a page's text before it can add detail there. */
export const MIN_SHARED_WORDS = 2
/** More pages than this per minute and the narration for each page will be brief. */
export const MAX_PAGES_PER_MINUTE = 4

/** Whole numbers close to `raw` that add up to `total`: the largest fractions get the spare units, earlier pages first. */
function roundToTotal(raw: number[], total: number): number[] {
  const whole = raw.map(Math.floor)
  const order = raw.map((value, index) => ({ index, fraction: value - Math.floor(value) })).sort((a, b) => b.fraction - a.fraction || a.index - b.index)
  for (let spare = total - whole.reduce((a, b) => a + b, 0), i = 0; spare > 0 && i < order.length; spare--, i++) whole[order[i].index]++
  return whole
}

/**
 * Share `totalWords` of narration across the pages by how much is on each: the page's words, held between the floor and the cap.
 * A page without claims gets a short line at most, and its words go to the pages that have claims; a page with neither text nor
 * claims is silent and takes no part. The budgets add up to `totalWords` (or to less when no page has claims to talk about).
 */
export function sharePageWords(pages: { words: number; hasClaims: boolean }[], totalWords: number): number[] {
  const total = Math.max(0, totalWords)
  // A page with no text and no claims has nothing to say or show, so it takes no part in the sharing.
  const weights = pages.map(page => !page.hasClaims && !page.words ? 0 : Math.min(PAGE_WORDS_CAP, Math.max(PAGE_WORDS_FLOOR, page.words)))
  const weightSum = weights.reduce((a, b) => a + b, 0)
  if (!pages.length || !weightSum) return pages.map(() => 0)
  const raw = weights.map(weight => total * weight / weightSum)
  let freed = 0
  pages.forEach((page, index) => {
    if (page.hasClaims) return
    const short = Math.min(raw[index], BARE_PAGE_WORDS)
    freed += raw[index] - short
    raw[index] = short
  })
  const claimedWeight = pages.reduce((sum, page, index) => sum + (page.hasClaims ? weights[index] : 0), 0)
  if (claimedWeight) pages.forEach((page, index) => { if (page.hasClaims) raw[index] += freed * weights[index] / claimedWeight })
  return roundToTotal(raw, Math.round(raw.reduce((a, b) => a + b, 0)))
}

/**
 * The claims each page talks about. A claim from the deck Source belongs to the page in its location. A claim from another
 * Source adds detail to the page whose text it shares the most content words with (at least two), a few per page at most;
 * ties go to the page with fewer claims so far, then the earlier page. Claims that fit no page are left out.
 */
export function assignClaims(pages: { number: number; text: string }[], claims: LedgerClaim[], deckSourceId: string): LedgerClaim[][] {
  const owned = pages.map(() => [] as LedgerClaim[])
  const extras = pages.map(() => 0)
  const pageWords = pages.map(page => contentWords(page.text))
  for (const claim of claims) {
    if (claim.sourceId === deckSourceId) {
      const index = pages.findIndex(page => page.number === claim.location.number)
      if (index >= 0 && owned[index].length < MAX_DECK_CLAIMS_PER_PAGE) owned[index].push(claim)
      continue
    }
    const words = contentWords(`${claim.claim} ${claim.quote}`)
    const best = pages.map((_page, index) => ({ index, score: [...words].filter(word => pageWords[index].has(word)).length }))
      .filter(candidate => candidate.score >= MIN_SHARED_WORDS && extras[candidate.index] < MAX_EXTRA_CLAIMS_PER_PAGE)
      .sort((a, b) => b.score - a.score || extras[a.index] - extras[b.index] || a.index - b.index)[0]
    if (!best) continue
    owned[best.index].push(claim)
    extras[best.index]++
  }
  return owned
}

/** The page's first line of text, or "Page N" when it has none. */
export function pageTitle(page: { number: number; text: string }): string {
  const first = page.text.split('\n').map(line => line.trim()).find(Boolean)
  return first ? first.slice(0, 80).trim() : `Page ${page.number}`
}

/** A warning (never a block) when the deck has more pages than the length leaves time for. */
export function briefPagesWarning(pageCount: number, lengthMinutes: number): string | undefined {
  if (pageCount / lengthMinutes <= MAX_PAGES_PER_MINUTE) return undefined
  return `This deck has ${pageCount} pages in ${lengthMinutes} ${lengthMinutes === 1 ? 'minute' : 'minutes'} (more than ${MAX_PAGES_PER_MINUTE} pages a minute), so the narration will be brief for each page.`
}

/**
 * Claims taken straight from a page's own text, for each text page the ledger found no claim in. The deck's words are grounded
 * material for its own page: a claim is a few consecutive lines, and its quote is those same lines (contiguous in the page text).
 */
export function fallbackPageClaims(pages: { number: number; text: string }[], claims: LedgerClaim[], deck: { sourceId: string; title: string }): Omit<LedgerClaim, 'id'>[] {
  const covered = new Set(claims.filter(claim => claim.sourceId === deck.sourceId).map(claim => claim.location.number))
  return pages.flatMap(page => {
    const lines = page.text.split('\n').map(line => line.trim()).filter(Boolean)
    const words = wordCount(lines.join(' '))
    if (covered.has(page.number) || words < MIN_EXPLAINED_PAGE_WORDS) return []
    const size = Math.max(FALLBACK_CLAIM_WORDS, Math.ceil(words / MAX_DECK_CLAIMS_PER_PAGE))
    const pieces: string[][] = []
    let current: string[] = []
    for (const line of lines) {
      current.push(line)
      if (wordCount(current.join(' ')) >= size) { pieces.push(current); current = [] }
    }
    if (current.length) { if (pieces.length && wordCount(current.join(' ')) < MIN_EXPLAINED_PAGE_WORDS) pieces[pieces.length - 1].push(...current); else pieces.push(current) }
    const passageText = lines.join(' ')
    return pieces.map(piece => ({ sourceId: deck.sourceId, sourceTitle: deck.title, location: { type: 'page' as const, number: page.number }, passageText,
      quote: piece.join(' '), claim: piece.map(line => /[.!?:;]$/.test(line) ? line : `${line}.`).join(' ') }))
  })
}

/** A passage of a page's own text the Presenter can read out: whole lines ending a sentence, or about this many words. */
const READ_OUT_WORDS = 20
export type ReadOutPage = { number: number; text: string; spans: { id: string; text: string }[] }
export type ReadOutPiece = { text: string; spanId?: string }

const readOutLeadIns = ['The slide reads:', "In the slide's own words:", 'The slide puts it this way:']

/**
 * What a page says, in reading order: its lines after the title, grouped until one ends a sentence or runs to about 20 words.
 * The groups the narration has not said yet come first; a group of which 70% or more of the content words were already spoken on the
 * page comes after them (it is still the page's own words, for a page the narration left too short).
 */
export function readOutPieces(page: ReadOutPage, spoken: string[]): ReadOutPiece[] {
  const lines = page.text.split('\n').map(line => line.trim()).filter(Boolean)
  if (lines.length < 2) return []
  const said = new Set(spoken.flatMap(text => [...contentWords(text)]))
  const groups: string[][] = []
  let current: string[] = []
  for (const line of lines.slice(1)) {
    current.push(line)
    if (/[.!?]$/.test(line) || wordCount(current.join(' ')) >= READ_OUT_WORDS) { groups.push(current); current = [] }
  }
  if (current.length) groups.push(current)
  const pieces = groups.flatMap(group => {
    const text = group.join(' ')
    const words = [...contentWords(text)]
    if (!words.length) return []
    const repeated = words.filter(word => said.has(word)).length / words.length >= 0.7
    // The highlighter goes on the page line the piece shares the most words with.
    const best = page.spans.map((span, index) => ({ span, index, shared: [...contentWords(span.text)].filter(word => words.includes(word)).length }))
      .filter(candidate => candidate.shared > 0).sort((a, b) => b.shared - a.shared || a.index - b.index)[0]
    return [{ text, repeated, ...(best ? { spanId: best.span.id } : {}) }]
  })
  return [...pieces.filter(piece => !piece.repeated), ...pieces.filter(piece => piece.repeated)].map(({ text, spanId }) => ({ text, ...(spanId ? { spanId } : {}) }))
}

/**
 * When the writer says too little about a text page, the Presenter reads out what the page itself says, until the page has at least
 * `minimumWords` (or its budget, if that is less). Reading a page's own words is grounded in it (each sentence quotes what it reads)
 * and adds nothing the page does not say. `chapters` are the sentence lists of the pages, changed in place.
 */
export function addReadOuts(chapters: VideoSentence[][], pages: ReadOutPage[], budgets: number[], options: {
  minimumWords: number; source: { sourceId: string; title: string }
}): void {
  const words = (index: number) => chapters[index].reduce((sum, sentence) => sum + wordCount(sentence.text), 0)
  const queues = pages.map((page, index) => readOutPieces(page, chapters[index].map(sentence => sentence.text)))
  const read = (index: number) => {
    const piece = queues[index].shift()!
    const page = pages[index]
    const passageText = page.text.split('\n').map(line => line.trim()).filter(Boolean).join(' ')
    const lead = readOutLeadIns[chapters[index].filter(sentence => sentence.text.startsWith('The slide') || sentence.text.startsWith('In the slide')).length % readOutLeadIns.length]
    const claim = { id: '', sourceId: options.source.sourceId, sourceTitle: options.source.title, location: { type: 'page' as const, number: page.number }, passageText, quote: piece.text, claim: piece.text }
    chapters[index].push({ id: '', kind: 'factual', text: cleanSpokenText(`${lead} ${piece.text}`).text, citations: [claimCitation(claim)],
      cues: piece.spanId ? [{ type: 'highlight', spanId: piece.spanId }] : [], revealSpanIds: piece.spanId ? [piece.spanId] : [] })
  }
  for (const [index] of pages.entries()) while (queues[index].length && words(index) < Math.min(options.minimumWords, budgets[index])) read(index)
}

/** A Source's title without what a file name leaves on it: the extension and a leading "Copy of". */
export function cleanSourceTitle(title: string): string {
  return title.replace(/\.(?:pdf|pptx?|docx?|xlsx?)$/i, '').replace(/^copy of\s+/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * The deck's own title: the lines at the top of page 1 set in the largest type (a title is set larger than the rest), read in order.
 * A page 1 with no such contrast, or no text, falls back to the Source's title without its file extension.
 */
export function deckTitle(firstPage: { spans: { text: string; box: { y: number; height: number } }[] } | undefined, sourceTitle: string): string {
  const spans = [...(firstPage?.spans ?? [])].sort((a, b) => a.box.y - b.box.y)
  const largest = Math.max(0, ...spans.map(span => span.box.height))
  const lead = spans.filter(span => span.box.height >= largest * 0.9)
  const title = lead.length < spans.length ? lead.map(span => span.text.trim()).join(' ').replace(/\s+/g, ' ').trim() : ''
  return title.length >= 3 ? title : cleanSourceTitle(sourceTitle) || sourceTitle
}
