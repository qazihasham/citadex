import { readFile } from 'node:fs/promises'
import type { JobType } from './jobs'
import type { SlidesStageDeps } from './slides-job'
import type { Deck, DeckCitation, DeckSlide, SourceDeck } from '../shared/deck'
import type { SlidesVideoSettings, VideoNarration, VideoScript } from '../shared/video'
import { orderVideoReveals, videoTargets } from '../shared/video-targets'
import type { VerificationReport } from './grounding'
import { readSourceLedger, type LedgerClaim } from './source-ledger'
import { readSourceDeck } from './source-deck'
import { createBibliography } from './bibliography'
import { fitSlidesSourceRequest } from './slides-context'
import { createNarrationGroundingStage, narrationPieceWriter } from './video-narration-stages'
import { createNarrationAudioStage, type NarrationAudioDeps } from './video-audio'
import { createSaveVideoStage, createVideoRenderStage, type VideoRenderDeps } from './video-render-job'
import { claimCitation, expandNarration, mapTargets, PAGE_MINIMUM_WORDS, trimNarration, welcomeText, wordCount, writeNarration,
  type NarrationPlan, type PlannedSlide, type NarrationWriter } from './video-narration'
import { addReadOuts, assignClaims, briefPagesWarning, deckTitle, fallbackPageClaims, pageTitle, sharePageWords } from './slides-video-plan'
import type { VideoSentence } from '../shared/video'

export interface SlidesVideoDeps extends SlidesStageDeps {
  /** The app data folder, where the LibreOffice runtime and profile live (PPTX decks are converted with it). */
  appDataDirectory: string
  /** Reads a deck Source into page images and text spans; tests give a fake one. */
  readDeck?: typeof readSourceDeck
  audio?: NarrationAudioDeps
  render?: VideoRenderDeps
}

/** Claims asked of the ledger per minute of video. */
const CLAIMS_PER_MINUTE = 8
/** The ledger returns at most this many claims for one batch (one page of the deck). */
const MAX_LEDGER_CLAIMS_PER_PAGE = 12
const WORDS_PER_MINUTE = 150

function assertInput(input: SlidesVideoSettings): void {
  if (!Number.isInteger(input.lengthMinutes) || input.lengthMinutes < 1 || input.lengthMinutes > 60) throw new Error('Video length must be 1–60 minutes')
  if (!['Simple', 'Standard', 'Expert'].includes(input.teachingStyle)) throw new Error('Invalid Teaching style')
}

/** The deck Source first, then the other ticked Sources: the order of the Sources card and of the citation markers. */
const orderedSourceIds = (input: SlidesVideoSettings) => [input.deckSourceId, ...input.sourceIds.filter(id => id !== input.deckSourceId)]

/** Trimming only shortens; a page whose every sentence is needed to show its Targets keeps them all rather than failing the Job. */
function trimToBudget(sentences: VideoSentence[], item: PlannedSlide): VideoSentence[] {
  try { return trimNarration(sentences, item) } catch { return sentences }
}

/**
 * Slides to video: narrates a deck Source page by page, shown as it is, with the Notebook's other Sources adding detail.
 * Stages: reading the deck, the Sources, the script, the claim checks, the saved script, then (when configured) the recording,
 * the render and the saved video. Without `audio` and `render` the Job ends at the saved script (dev runs and script tests).
 */
export function createSlidesVideoJobType(deps: SlidesVideoDeps): JobType {
  if (deps.render && !deps.audio) throw new Error('Rendering the video needs the narration audio stage')
  const readDeck = deps.readDeck ?? readSourceDeck
  const sourceTitle = (sourceId: string) => String(deps.database.get('SELECT title FROM sources WHERE id = ?', sourceId)?.title ?? sourceId)
  return { type: 'slides-video', stages: [{
    name: 'deck', step: 'Reading the slides',
    run: async ctx => {
      const input = ctx.input as SlidesVideoSettings
      assertInput(input)
      const source = deps.database.get('SELECT title, stored_path FROM sources WHERE id = ?', input.deckSourceId)
      if (!source) throw new Error('The deck Source was not found')
      // The pages are written beside the piece, so a resumed Job reads the deck only once.
      const path = await ctx.piece('source-deck.json', async () => {
        const deck = await readDeck({ id: input.deckSourceId, title: String(source.title), path: String(source.stored_path),
          workDir: ctx.workDirectory, appDataDirectory: deps.appDataDirectory, signal: ctx.signal })
        if (!deck.pages.length) throw new Error('The deck has no pages')
        return Buffer.from(JSON.stringify(deck))
      })
      return { json: JSON.parse(await readFile(path, 'utf8')) as SourceDeck }
    },
  }, {
    name: 'ledger', step: 'Reading the Sources',
    run: async ctx => {
      const input = ctx.input as SlidesVideoSettings
      const groundingEnabled = deps.groundingEnabled ?? deps.database.get("SELECT value FROM settings WHERE key = 'grounding.enabled'")?.value === '1'
      const sourceDeck = JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as SourceDeck
      const ledgerDeps = { ...deps, fitRequest: (engine: Parameters<typeof fitSlidesSourceRequest>[0], request: Parameters<typeof fitSlidesSourceRequest>[2]) => fitSlidesSourceRequest(engine, ctx.signal, request) }
      // The deck is read a page at a time, so every page has its own claims; the other Sources add detail, a few claims a minute.
      const deckClaims = await readSourceLedger(ledgerDeps, ctx, { sourceIds: [input.deckSourceId], focus: input.focus, perLocation: true, allowEmpty: true,
        maxClaims: sourceDeck.pages.length * MAX_LEDGER_CLAIMS_PER_PAGE })
      const others = orderedSourceIds(input).slice(1)
      const detail = others.length ? await readSourceLedger(ledgerDeps, ctx, { sourceIds: others, focus: input.focus, allowEmpty: true, maxClaims: input.lengthMinutes * CLAIMS_PER_MINUTE }) : []
      // A text page the ledger found nothing in still has its own words: they count as grounded material for that page.
      const own = fallbackPageClaims(sourceDeck.pages.map((page, index) => ({ number: index + 1, text: page.text })), deckClaims, { sourceId: input.deckSourceId, title: sourceDeck.title })
      const claims = [...deckClaims, ...detail, ...own].map((claim, index) => ({ ...claim, id: `c${index + 1}` }))
      if (!claims.length) throw new Error("Couldn't find claims to talk about in the selected Sources.")
      return { json: { claims, groundingEnabled } }
    },
  }, {
    name: 'narration', step: 'Writing the script',
    run: async ctx => {
      const sourceDeck = JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as SourceDeck
      const { claims, groundingEnabled } = JSON.parse(await readFile(ctx.outputPaths[1], 'utf8')) as { claims: LedgerClaim[]; groundingEnabled: boolean }
      const input = ctx.input as SlidesVideoSettings
      assertInput(input)
      const sourceIds = orderedSourceIds(input)
      const pageSlides: DeckSlide[] = sourceDeck.pages.map((page, index) => ({ layout: 'SourcePage', title: pageTitle({ number: index + 1, text: page.text }),
        bullets: [], citations: [], notes: '', pageNumber: index + 1, image: page.image, width: page.width, height: page.height,
        spans: page.spans, imageOnly: page.imageOnly }))
      const bibliography = createBibliography(deps.database)
      const sourcesSlide: DeckSlide = { layout: 'Sources', title: 'Sources', citations: [], notes: '', bullets: sourceIds.map((sourceId, index) => {
        const source = deps.database.get('SELECT title, type FROM sources WHERE id = ?', sourceId)!
        const fields = bibliography.details(sourceId).fields
        const label = [source.type === 'note' ? 'Your note' : fields.authors.map(author => [author.given, author.family].filter(Boolean).join(' ')).join(', '),
          fields.year, source.title, fields.venue, fields.volume, fields.issue, fields.pages, fields.doi, fields.url].filter(Boolean).join(' · ')
        return { id: `source-${sourceId}`, spanId: `source-${sourceId}`, text: `[${index + 1}] ${label}`, subBullets: [] }
      }) }
      const deck: Deck = { id: ctx.jobId, title: deckTitle(sourceDeck.pages[0], sourceDeck.title), theme: input.snapshot.theme,
        style: { illustrationStyle: input.snapshot.style.id, illustrationPalette: input.snapshot.theme.illustrationPalette },
        slides: [...pageSlides, sourcesSlide] }
      const report: VerificationReport = { checked: groundingEnabled, units: [], cuts: [], passedAfterRepair: [] }
      const warning = briefPagesWarning(sourceDeck.pages.length, input.lengthMinutes)

      // Planning: the claims each page talks about, its Targets (the page's own text spans) and its share of the words.
      const owned = assignClaims(sourceDeck.pages.map((page, index) => ({ number: index + 1, text: page.text })), claims, input.deckSourceId)
      const welcomeWords = wordCount(welcomeText(deck.title, ctx.jobId))
      const budgets = sharePageWords(sourceDeck.pages.map((page, index) => ({ words: wordCount(page.text), hasClaims: owned[index].length > 0 })),
        input.lengthMinutes * WORDS_PER_MINUTE - welcomeWords)
      const plan: NarrationPlan = { fixedWords: welcomeWords, welcomeWords, targetWords: input.lengthMinutes * WORDS_PER_MINUTE,
        slides: pageSlides.map((slide, slideIndex): PlannedSlide => {
          // The Targets' own evidence is every claim the page owns, matched to a Target by the words they share.
          const evidence: DeckCitation[] = owned[slideIndex].map(claim => ({ marker: String(sourceIds.indexOf(claim.sourceId) + 1),
            sourceId: claim.sourceId, label: sourceTitle(claim.sourceId), citation: claimCitation(claim) }))
          return { slideIndex, slide, claims: owned[slideIndex], budget: budgets[slideIndex], targets: mapTargets({ ...slide, citations: evidence }, slideIndex, owned[slideIndex]) }
        }) }

      const narration: VideoNarration[] = deck.slides.map((_slide, slideIndex) => ({ slideIndex, sentences: [] }))
      const write = narrationPieceWriter(deps, ctx)
      // A page with nothing grounded to say and nothing written on it stays silent; one with only text is named, not described.
      const nothingToSay: NarrationWriter = async () => ({ sentences: [] })
      for (const item of plan.slides) {
        if (!item.claims.length && !item.targets.length) continue
        const previous = narration.slice(0, item.slideIndex).flatMap(chapter => chapter.sentences)
        const written = await writeNarration(item, input.teachingStyle, previous, item.claims.length ? write('write', item.slideIndex) : nothingToSay)
        narration[item.slideIndex].sentences = trimToBudget(written, item)
        ctx.reportProgress((item.slideIndex + 1) / deck.slides.length, 'Writing the script')
      }
      await expandNarration(plan, narration, input.teachingStyle, (index, request) => write('expand', index)(request))
      // A text page the writer said too little about is read out to its minimum: the Presenter reads what the page itself says, never anything else.
      const reading = plan.slides.map(item => item.slideIndex)
      addReadOuts(reading.map(index => narration[index].sentences), reading.map(index => ({ number: index + 1, text: sourceDeck.pages[index].text, spans: sourceDeck.pages[index].spans })),
        plan.slides.map(item => item.budget), { minimumWords: PAGE_MINIMUM_WORDS,
          source: { sourceId: input.deckSourceId, title: deck.title } })
      for (const item of plan.slides) {
        const chapter = narration[item.slideIndex]
        orderVideoReveals(chapter.sentences, item.targets)
        chapter.sentences.forEach((sentence, index) => { sentence.id = `narration-${chapter.slideIndex}-${index}` })
      }
      return { json: { deck, report, narration, ...(warning ? { warnings: [warning] } : {}) } }
    },
  }, createNarrationGroundingStage(deps, 1, 2), {
    name: 'save', step: 'Saving the script',
    run: async ctx => {
      const result = JSON.parse(await readFile(ctx.outputPaths[3], 'utf8')) as Pick<VideoScript, 'deck' | 'report' | 'narration' | 'warnings'>
      const input = ctx.input as SlidesVideoSettings
      const sourceIds = orderedSourceIds(input)
      // The fixed opening adds no Source claims, so it is added after the claim checks.
      result.narration[0].sentences.unshift({ id: 'narration-welcome', kind: 'connective', text: welcomeText(result.deck.title, ctx.jobId), citations: [], cues: [],
        revealSpanIds: videoTargets(result.deck.slides[0], 0).map(target => target.spanId) })
      orderVideoReveals(result.narration[0].sentences, videoTargets(result.deck.slides[0], 0))
      // Each page's small citation line lists the Sources its narration cites, numbered as on the Sources card.
      for (const chapter of result.narration) {
        const slide = result.deck.slides[chapter.slideIndex]
        if (slide.layout !== 'SourcePage') continue
        const cited = new Set(chapter.sentences.flatMap(sentence => sentence.citations.map(citation => citation.sourceId)))
        slide.citations = sourceIds.filter(sourceId => cited.has(sourceId)).map(sourceId => ({ marker: String(sourceIds.indexOf(sourceId) + 1), sourceId, label: sourceTitle(sourceId) }))
      }
      const words = result.narration.flatMap(chapter => chapter.sentences).reduce((sum, sentence) => sum + wordCount(sentence.text), 0)
      const script: VideoScript = { ...result, settings: input, wordCount: words, estimatedMinutes: words / WORDS_PER_MINUTE,
        chapters: result.deck.slides.map((slide, slideIndex) => ({ slideIndex, title: slide.title, sentenceIds: result.narration[slideIndex].sentences.map(sentence => sentence.id) })) }
      const path = await ctx.piece('video-script.json', async () => Buffer.from(JSON.stringify(script)))
      return { json: JSON.parse(await readFile(path, 'utf8')) }
    },
  }, ...(deps.audio ? [createNarrationAudioStage(deps.audio, 4)] : []),
  ...(deps.render ? [createVideoRenderStage(deps.render, 4, 5),
    ...(deps.render.artifacts ? [createSaveVideoStage(deps.render.artifacts, 4, 5, 6)] : [])] : [])] }
}
