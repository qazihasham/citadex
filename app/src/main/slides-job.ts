import { appendFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import type { JobType, StageContext } from './jobs'
import type { AppDatabase } from './database'
import type { Engine } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'
import type { Artifacts } from './artifacts'
import type { SlidesInput } from '../shared/slides'
import type { Deck, DeckBullet, DeckPicture, DeckSlide, SlideLayout } from '../shared/deck'
import { readFigureCatalogue, chooseSourceFigures, isPlainFigureReason } from './slides-figures'
import { fitSlidesRequest, fitSlidesJsonEvidence, fitSlidesSourceRequest, figureRelevance } from './slides-context'
import { layoutSpecs, fieldsSchema, mapFields, checkedFields, withFields, fallbackSlide, availableLayoutPlan, layoutPlanIssues, repairLayoutPlan, arrangeSlideGroups, deduplicateSlideBullets, isPrintedNumber, isPlaceholderText, invalidFieldPaths, deduplicateFields, repeatsContentWords, sameSlideWords, repeatsSlideFact, repeatsSlideStatement, stripSlideNumber, slideContentText, type LayoutPlan } from './slides-layouts'
import { codeFieldsSchema, readCodePassages, sourceCodeSlide, type CodeFields } from './slides-code'
import { splitOverflow } from '../shared/slide-overflow'
import type { GroundingResult, Unit, VerificationReport } from './grounding'
import { headingIssues } from './grounding'
import { readSourceLedger, type LedgerClaim } from './source-ledger'
import { checkArtifactUnits } from './artifact-grounding'
import { createBibliography } from './bibliography'
import type { IllustrationRequest } from './illustration-engine'
import { resolvePictureMediaPath } from './media'
import { hasStatementVerb, isStatementFieldPath } from './slides-layouts'
import { isNumberFigure } from '../shared/numbers'

export interface SlidesStageDeps {
  database: AppDatabase
  engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'>
  groundingEnabled?: boolean
  illustrate?: (request: IllustrationRequest, signal: AbortSignal) => Promise<Buffer>
}
interface DraftText { kind: Unit['kind']; text: string; claimIds: string[] }
interface DraftSlide {
  offeredClaimIds?: string[]
  contextFallback?: boolean
  rejectedPaths?: string[]
  fields?: Record<string, unknown>
  title: DraftText
  bullets: (DraftText & { subBullets: DraftText[] })[]
  talkingPoints: DraftText[]
}
interface ScriptSlide {
  rejectedPaths?: string[]
  picture?: DeckPicture
  illustrationSubjects?: string[]
  rejectedIds?: string[]
  layout: SlideLayout
  fields?: Record<string, unknown>
  fieldUnits: { path: string; unit: Unit; limit?: number }[]
  kind: 'title' | 'content' | 'recap'
  title: Unit
  bullets: { unit: Unit; subBullets: Unit[] }[]
  talkingPoints: Unit[]
}

function cutSlideUnit(unit: Unit, reason: string): GroundingResult {
  return { units: [], text: '', report: { units: [{ original: unit, attempts: [{ text: unit.text, checks: [{ check: 'deterministic', passed: false, issues: [reason] }] }], repairs: [], outcome: 'cut' }], cuts: [unit.id], passedAfterRepair: [] } }
}

async function logSlidesJob(ctx: StageContext, message: string): Promise<void> {
  const line = `[Slides] ${message}`
  await appendFile(resolve(ctx.workDirectory, '../job.log'), `${line}\n`, 'utf8')
  console.info(line)
}

function rejectCheckedUnit(result: GroundingResult, id: string, reason: string): void {
  result.units = result.units.filter(unit => unit.id !== id)
  const checked = result.report.units.find(unit => unit.original.id === id)!
  checked.outcome = 'cut'
  checked.attempts.at(-1)!.checks.push({ check: 'deterministic', passed: false, issues: [reason] })
  result.report.cuts.push(id)
  result.report.passedAfterRepair = result.report.passedAfterRepair.filter(value => value !== id)
}

function splitContentSlide(slide: DeckSlide, bulletLimit: 5 | 8): DeckSlide[] {
  const bullets = slide.bullets.flatMap(bullet => {
    if (bulletLimit === 5) return [{ ...bullet, subBullets: [] }, ...bullet.subBullets.map(sub => ({ ...sub, subBullets: [] }))]
    return [{ ...bullet, subBullets: bullet.subBullets.slice(0, bulletLimit - 1) },
      ...bullet.subBullets.slice(bulletLimit - 1).map(sub => ({ ...sub, subBullets: [] }))]
  })
  return splitOverflow({ ...slide, bullets }, candidate => candidate.bullets.reduce((count, bullet) => count + 1 + bullet.subBullets.length, 0), bulletLimit, { bulletLimit })
}

const textSchema = { type: 'object', additionalProperties: false, required: ['kind', 'text', 'claimIds'], properties: {
  kind: { type: 'string', enum: ['factual', 'connective'] }, text: { type: 'string', minLength: 1 },
  claimIds: { type: 'array', items: { type: 'string' } },
} }
const factualSchema = { ...textSchema, properties: { ...textSchema.properties, kind: { type: 'string', enum: ['factual'] } } }
const SLIDE_TITLE_PATTERN = '^\\s*\\S+(?:\\s+\\S+){0,8}\\s*$'
function shorterSlideTitle(text: string): string {
  const words = text.trim().split(/\s+/)
  if (words.length <= 9) return text
  let end = 9
  for (let i = 8; i >= 3; i--) {
    if (/^(?:and|or|for|with|from|to|of|in|on|at|by|as|using|via)$/i.test(words[i]) || /[,;:]$/.test(words[i - 1])) { end = i; break }
  }
  return words.slice(0, end).join(' ').replace(/[,;:–—-]+$/, '').trim()
}
function slideSchema(kind: ScriptSlide['kind'], layout: SlideLayout) {
  const usesBullets = ['Bullets', 'Recap', 'Text and picture', 'Picture and text'].includes(layout)
  return { type: 'object', additionalProperties: false, required: ['title', 'talkingPoints', 'fields', ...(usesBullets ? ['bullets'] : [])], properties: {
    fields: layout === 'Code' ? codeFieldsSchema : fieldsSchema(layout),
    title: { ...textSchema, properties: { ...textSchema.properties, kind: { type: 'string', enum: ['heading'] },
      text: { ...textSchema.properties.text, pattern: SLIDE_TITLE_PATTERN, description: 'A topic title of at most 9 words and two lines, with no greetings.' },
      claimIds: { type: 'array', maxItems: 0, items: { type: 'string' } },
    } },
    ...(usesBullets ? { bullets: { type: 'array', minItems: kind === 'recap' ? 3 : 1, maxItems: kind === 'recap' ? 4 : 8,
      items: { ...factualSchema, required: [...factualSchema.required, 'subBullets'], properties: { ...factualSchema.properties,
        subBullets: { type: 'array', maxItems: kind === 'content' ? 7 : 0, items: factualSchema },
    } } } } : {}),
    talkingPoints: { type: 'array', minItems: 2, maxItems: 4, items: textSchema },
  } }
}
function cleanSlideText(text: string): string {
  const cleaned = text.replace(/\(\s*c\d+(?:\s*[,;]\s*c\d+)*\s*\)|\[\s*c\d+(?:\s*[,;]\s*c\d+)*\s*\]/gi, ' ')
    .replace(/[([]?\s*\bc\d+\b\s*[)\]]?/gi, ' ')
    .replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim()
  return cleaned
}

async function logClaimMarkers(ctx: StageContext, value: unknown): Promise<void> {
  let count = 0
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return
    for (const [key, part] of Object.entries(value)) {
      if ((key === 'text' || key === 'claim') && typeof part === 'string') count += part.match(/\bc\d+\b/gi)?.length ?? 0
      else if (typeof part === 'object') visit(part)
    }
  }
  visit(value)
  if (count) await logSlidesJob(ctx, `Stripped claim-id marker from model text (${count} markers).`)
}

function parseSlide(value: unknown, kind: ScriptSlide['kind'], layout: SlideLayout): DraftSlide {
  const validText = (text: unknown, heading = false): text is DraftText => {
    if (!text || typeof text !== 'object') return false
    const unit = text as Partial<DraftText>
    return (unit.kind === 'factual' || unit.kind === 'connective' || heading && unit.kind === 'heading') && typeof unit.text === 'string'
      && Array.isArray(unit.claimIds) && unit.claimIds.every(id => typeof id === 'string')
  }
  const slide = value && typeof value === 'object' ? { ...value, bullets: ['Bullets', 'Recap', 'Text and picture', 'Picture and text'].includes(layout) ? (value as DraftSlide).bullets : [] } as DraftSlide : null
  if (!slide || !validText(slide.title, true) || !Array.isArray(slide.bullets)
    || slide.bullets.some(bullet => !validText(bullet) || !Array.isArray(bullet.subBullets) || bullet.subBullets.some(sub => !validText(sub)))
    || !Array.isArray(slide.talkingPoints) || slide.talkingPoints.length < 2 || slide.talkingPoints.length > 4 || slide.talkingPoints.some(point => !validText(point))
    || (kind === 'content' && layout === 'Bullets' && !slide.bullets.length)
    || (kind === 'recap' && (slide.bullets.length < 3 || slide.bullets.length > 4 || slide.bullets.some(bullet => bullet.subBullets.length)))) {
    throw new Error('Slides script returned an invalid slide')
  }
  const clean = (unit: DraftText): DraftText => ({ ...unit, text: cleanSlideText(unit.text) })
  const cleaned = { ...slide, title: { ...clean(slide.title), text: stripSlideNumber(clean(slide.title).text) },
    bullets: slide.bullets.map(bullet => ({ ...clean(bullet), subBullets: bullet.subBullets.map(clean) })),
    talkingPoints: slide.talkingPoints.map(clean) }
  if (headingIssues(cleaned.title.text).some(issue => issue.detail.includes('greeting'))) throw new Error('Slides script returned an invalid slide')
  return cleaned
}

export function createSlidesStages(deps: SlidesStageDeps): JobType['stages'] {
  return [{
    name: 'ledger', step: 'Reading your Sources',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const groundingEnabled = deps.groundingEnabled ?? deps.database.get("SELECT value FROM settings WHERE key = 'grounding.enabled'")?.value === '1'
      const ledger = await readSourceLedger({ ...deps, fitRequest: (engine, request) => fitSlidesSourceRequest(engine, ctx.signal, request) }, ctx, { ...input, maxClaims: input.slideCount * 5 })
      await logClaimMarkers(ctx, ledger)
      const claims = ledger.map(claim => ({ ...claim, claim: cleanSlideText(claim.claim) }))
      return { json: { claims, groundingEnabled } }
    },
  }, {
    name: 'figures', step: 'Choosing figures',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { claims, groundingEnabled = true } = JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as { claims: LedgerClaim[]; groundingEnabled?: boolean }
      const contentSlideTarget = input.slideCount - 2
      const codePassages = readCodePassages(deps.database, input.sourceIds)
      const figures = readFigureCatalogue(deps.database, input.sourceIds)
      const planPath = await ctx.piece('layout-plan.json', async () => {
        const planClaims = [...claims]
        const leastRelevant = figures.map((figure, index) => ({ id: figure.id, index, score: figureRelevance(figure.caption, claims.map(claim => claim.claim)) }))
          .sort((a, b) => a.score - b.score || a.index - b.index)
        const kept = new Set([...leastRelevant].sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 6).map(figure => figure.id))
        let candidates = figures.filter(figure => kept.has(figure.id)).map(figure => ({ ...figure, caption: figure.caption.trim().split(/\s+/).slice(0, 20).join(' ') }))
        let feedback = ''
        const buildRequest = (): LlamaChatRequest => ({
          messages: [{ role: 'user', content: [
            `Choose ${contentSlideTarget} content Slide layouts for a target of ${input.slideCount}. Title is first; Recap, Sources and Closing are last.`,
            'Plan each slide as {layout, claimIds, figureId, figureReason, illustrationSubject, illustrationSubjects}. Choose the claims first, then a layout that suits those claims. Use only the listed claim ids. A Big number needs a printed number. Pros and cons requires actual benefits and drawbacks of the same subject, not neutral methods or unrelated facts. Comparison requires matched alternatives and a shared subject and measure; never force unrelated results from different papers into sides. Use Bullets for evidence that does not fit a specialised layout.',
            'Choose at most one Source figure per slide, only where it gives the assigned claims context. Set figureId to a listed candidate id and figureReason to a specific one-line reason explaining the context it gives; otherwise use null and an empty reason. If a Source figure is chosen, both Illustration fields must be empty. Otherwise choose an Illustration only where a picture helps, for no more than about half the slides; text-heavy slides can have none. illustrationSubject is one concept of objects, metaphors or scenes, with no data, words or numbers, charts, graphs, axes or trend arrows. For Picture grid, provide 3–4 concepts in illustrationSubjects and leave illustrationSubject empty. Title and recap slides may have one. A content slide assigned claims cannot use Full picture; use Text and picture or Picture and text so its claims stay on screen. Full picture may appear at most once. Use Picture grid only for Illustrations. Captions and Source passages may support claims; Figure descriptions never do.',
            'The figure reason is shown to the reader under "Why this figure?". Write a plain sentence about what the figure shows for this slide. Do not mention ids, claim ids, the word "claim", field names, the prompt, JSON, schemas, candidates or other internal jargon.',
            'Never use equal layouts on adjacent planned slides; overflow continuations count as one slide. A 12-slide target needs at least 5 layouts. Agenda requires 10 slides; Section divider requires an Agenda with at least 3 sections. Use one divider per Agenda section in order, with exactly its number and title, followed by at least one content slide before the next divider or Recap; otherwise omit dividers. Statement and Question each at most once per 6 slides.',
            ...Object.entries(layoutSpecs).map(([name, spec]) => `${name}: ${spec.use}`),
            `Focus: ${input.focus ?? ''}`, `Slide instructions: ${input.slideInstructions ?? ''}`,
            `Code listings available: ${codePassages.map(passage => passage.id).join(', ') || 'none'}`,
            `Figure catalogue candidates (id, Source, page, caption):\n${JSON.stringify(candidates)}`,
            `Claims:\n${JSON.stringify(planClaims.map(({ id, claim, sourceId, sourceTitle }) => ({ id, claim, sourceId, sourceTitle })))}`,
            ...(feedback ? [feedback] : []),
          ].join('\n') }], temperature: 0.7, max_tokens: contentSlideTarget * 256,
          response_format: { type: 'json_schema', json_schema: { name: 'slides_layout_plan', strict: true, schema: {
            type: 'object', additionalProperties: false, required: ['sections', 'layouts'], properties: {
              sections: { type: 'integer', minimum: 1, maximum: contentSlideTarget },
              layouts: { type: 'array', minItems: contentSlideTarget, maxItems: contentSlideTarget, items: {
                type: 'object', additionalProperties: false, required: ['layout', 'claimIds', 'figureId', 'figureReason', 'illustrationSubject', 'illustrationSubjects'], properties: {
                  figureId: { type: ['string', 'null'] }, figureReason: { type: 'string' },
                  illustrationSubject: { type: ['string', 'null'] },
                  illustrationSubjects: { type: 'array', maxItems: 4, items: { type: 'string' } },
                  layout: { type: 'string', enum: Object.keys(layoutSpecs).filter(name => !['Title', 'Recap', 'Sources', 'Closing'].includes(name)) },
                  claimIds: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'string', enum: planClaims.map(claim => claim.id) } },
                },
              } },
            },
          } } },
        })
        const trimPlan = (): string | undefined => {
          if (planClaims.length > Math.min(claims.length, contentSlideTarget)) return `claim ${planClaims.pop()!.id} (reverse ledger order)`
          if (candidates.length) {
            const removed = leastRelevant.find(figure => candidates.some(candidate => candidate.id === figure.id))!
            candidates = candidates.filter(figure => figure.id !== removed.id)
            return `figure ${removed.id} (shared content words: ${removed.score})`
          }
          if (feedback) { feedback = ''; return 'layout retry history' }
          return undefined
        }
        for (let attempt = 0; attempt < 2; attempt++) {
          const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
            const request = await fitSlidesRequest(engine, ctx.signal, buildRequest, trimPlan)
            return request ? engine.chat(request) : undefined
          } })
          ctx.signal.throwIfAborted()
          if (!response) {
            const reason = 'Layout plan failed: minimum request exceeds the 8192-token context budget.'
            await logSlidesJob(ctx, reason)
            throw new Error(reason)
          }
          const value = response.json as LayoutPlan
          const reason = response.finishReason === 'length' ? `response was truncated (finish_reason=length, predicted tokens=${response.predictedTokens ?? 'unknown'}, response budget=${contentSlideTarget * 256})`
            : !value || typeof value !== 'object' ? 'response was not valid JSON'
              : !Number.isInteger(value.sections) || value.sections < 1 || value.sections > contentSlideTarget ? 'invalid section count'
                : !Array.isArray(value.layouts) || value.layouts.length !== contentSlideTarget ? `expected ${contentSlideTarget} content slides`
                  : value.layouts.some(slide => !slide || !Object.hasOwn(layoutSpecs, slide.layout) || ['Title', 'Recap', 'Sources', 'Closing'].includes(slide.layout)) ? 'invalid layout'
                    : value.layouts.some(slide => !Array.isArray(slide.claimIds) || !slide.claimIds.length || slide.claimIds.length > 12) ? 'invalid claim ids'
                      : value.layouts.some(slide => slide.claimIds.some(id => !planClaims.some(claim => claim.id === id))) ? 'unknown or trimmed claim in claim ids' : undefined
          if (reason) {
            await logSlidesJob(ctx, `Layout plan attempt ${attempt + 1} rejected: ${reason}.`)
            if (attempt === 1) throw new Error(`Layout plan failed after two attempts: ${reason}.`)
            feedback = `The previous response was an invalid layout plan: ${reason}. Return a JSON object with sections between 1 and ${contentSlideTarget}, and exactly ${contentSlideTarget} content layouts from the allowed names.`
            continue
          }
          const withFigures = chooseSourceFigures(deps.database, value, figures.filter(figure => candidates.some(candidate => candidate.id === figure.id)))
          const illustrationLimit = Math.floor(contentSlideTarget / 2)
          let illustrations = 0
          const selected = { ...withFigures, layouts: withFigures.layouts.map(slide => {
            const subject = typeof slide.illustrationSubject === 'string' ? slide.illustrationSubject.trim() : ''
            const subjects = slide.layout === 'Picture grid'
              ? (Array.isArray(slide.illustrationSubjects) ? slide.illustrationSubjects.filter(value => typeof value === 'string' && value.trim()).slice(0, 4) : [])
              : subject ? [subject] : []
            if (!deps.illustrate || slide.picture || !subjects.length || slide.layout === 'Picture grid' && subjects.length < 3 || illustrations >= illustrationLimit) return { ...slide, illustrationSubject: undefined, illustrationSubjects: undefined }
            illustrations++
            return { ...slide, picture: { kind: 'illustration' as const, src: '', alt: subjects[0] } }
          }) }
          const plan = availableLayoutPlan(selected, input.slideCount, codePassages.length > 0, claims)
          const issues = layoutPlanIssues(plan, input.slideCount)
          if (value.layouts.some(slide => /picture/i.test(slide.layout) && candidates.some(figure => figure.id === slide.figureId)
            && !isPlainFigureReason(slide.figureReason, figures.flatMap(figure => [figure.id, figure.sourceId])))) {
            issues.push('Each figure reason must be a plain sentence about what the figure shows for this slide, without claim ids, the word "claim", ids or prompt jargon. Rewrite the reason or omit the figure.')
          }
          if (!issues.length) return Buffer.from(JSON.stringify(plan))
          await logSlidesJob(ctx, `Layout plan attempt ${attempt + 1} broke rules: ${issues.join(' ')}`)
          if (attempt === 1) {
            await logSlidesJob(ctx, `Layout plan fallback: repairing layout variety after two attempts. Reason: ${issues.join(' ')}`)
            const repaired = repairLayoutPlan(plan, input.slideCount)
            const remaining = layoutPlanIssues(repaired, input.slideCount)
            if (remaining.length) throw new Error(`Layout plan repair failed: ${remaining.join(' ')}`)
            return Buffer.from(JSON.stringify(repaired))
          }
          feedback = `The previous layout plan broke these rules: ${issues.join(' ')}\nPrevious plan: ${JSON.stringify(value)}\nReturn a new plan that satisfies these rules before any slide is filled.`
        }
        throw new Error('Layout plan failed without a valid plan.')
      })
      const plan = JSON.parse(await readFile(planPath, 'utf8')) as LayoutPlan
      ctx.reportProgress(1, 'Choosing figures')
      return { json: { claims, groundingEnabled, plan } }
    },
  }, {
    name: 'script', step: 'Writing the script',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { claims, groundingEnabled = true, plan } = JSON.parse(await readFile(ctx.outputPaths[1], 'utf8')) as { claims: LedgerClaim[]; groundingEnabled?: boolean; plan: LayoutPlan }
      const slides: ScriptSlide[] = []
      const contentSlideTarget = input.slideCount - 2
      const codePassages = readCodePassages(deps.database, input.sourceIds)
      for (let index = 0; index < contentSlideTarget + 2; index++) {
        ctx.signal.throwIfAborted()
        const kind = index === 0 ? 'title' : index === contentSlideTarget + 1 ? 'recap' : 'content'
        let layout = kind === 'title' ? 'Title' : kind === 'recap' ? 'Recap' : plan.layouts[index - 1].layout
        // Each slide has a bounded evidence batch, keeping 20-slide decks inside the local context.
        const assigned = kind === 'content'
          ? plan.layouts[index - 1].claimIds.flatMap(id => claims.find(claim => claim.id === id) ?? [])
          : claims.filter((_claim, i) => i % Math.max(1, Math.ceil(claims.length / 8)) === 0).slice(0, 8)
        let evidence = assigned.length ? assigned : claims.slice(0, 8)
        const originalEvidence = evidence
        let listings = codePassages.slice(0, 8)
        let pictureContext: Partial<DeckPicture> | undefined = kind === 'content' ? plan.layouts[index - 1].picture : undefined
        let shortenedPicture = false
        let fillFeedback = ''
        let focus = input.focus ?? ''
        let instructions = input.slideInstructions ?? ''
        const buildRequest = (): LlamaChatRequest => ({
          messages: [{ role: 'user', content: [
            `Write one slide for a deck targeting about ${input.slideCount} slides (a target, not a limit). Slide kind: ${kind}.`,
            `Slide layout: ${layout}. ${layoutSpecs[layout].use} Fill fields for this layout with cited text objects.`,
            ...(layout === 'Code' ? [`Select a passageId and ranges of printed line numbers; never supply code text. Speaker notes: first explain the code in general, then supply as many range explanations as needed in fields.explanations. Each explanation must cite the Source's text about the code, not code itself.\nCode listings:\n${JSON.stringify(listings)}`] : []),
            ...(pictureContext ? [`Chosen Source figure: ${JSON.stringify(pictureContext)}. Write claims only from the supplied cited claims, never from a Figure description or the selection reason.`] : []),
            `Target content slides: ${contentSlideTarget} (a target, not a limit), in addition to one title slide and one recap. Sources and Closing are added by the app and do not count towards the target.${kind === 'content' ? ` Write content slide ${index} of ${contentSlideTarget}.` : ''}`,
            'Use only the supplied claims. Titles are short topic labels, not claims or spoken connective text, and need no citations: leave their claimIds empty. Every factual bullet, sub-bullet and talking point must list its claimIds. Connective text must contain no facts and no claimIds. Never use outside knowledge.',
            'Every bullet and sub-bullet is a complete factual statement with an explicit subject and finite verb, and must cite claimIds. Never use noun-phrase fragments (for example, "Prediction error with prompting"); say what the subject does. The same rule applies to statements, captions, card text, column bullets, comparison points, pros and cons, steps and number context. Headings and numeric labels may be phrases. Only spoken transitions in speaker notes may be connective.',
            'Claim ids belong only in claimIds arrays. Never put ids such as (c9), [c9] or c9 in titles, bullets, sub-bullets or speaker notes; the app adds citation markers.',
            'Each slide title, including the deck title and recap title, is a topic heading of at most 9 words and two lines at at-text-title. The opening Title uses at-text-hero and also fits two lines. Never write greetings or welcomes in titles. Rewrite any longer title as a short, neutral topic label.',
            'Use one idea per slide, short bullets, at most five bullets by default and no sub-bullets. Slide instructions may loosen this to about eight bullets with one sub-level. Overflow goes onto another slide; never shrink text.',
            'Use a title slide with no bullets, content slides, and a recap of 3–4 key points. Sources are added by the app. Supply 2–4 speaker talking points per slide; their cited quotes are added by the app.',
            `Focus: ${focus}`, `Slide instructions: ${instructions}`,
            `Claims:\n${JSON.stringify(evidence.map(({ id, claim }) => ({ id, claim })))}`,
            ...(fillFeedback ? [fillFeedback] : []),
          ].join('\n\n') }],
          temperature: 0.7, max_tokens: 2048,
          response_format: { type: 'json_schema', json_schema: { name: 'slides_script', strict: true, schema: slideSchema(kind, layout) } },
        })
        const trimFill = (): string | undefined => {
          if (pictureContext && !shortenedPicture) {
            shortenedPicture = true
            pictureContext = { kind: pictureContext.kind, alt: pictureContext.alt?.split(/\s+/).slice(0, 20).join(' ') }
            return 'figure caption to 20 words and figure credit/reason from fill context (deck retains originals)'
          }
          if (pictureContext) { pictureContext = undefined; return 'figure context from fill (deck retains figure)' }
          if (layout === 'Code' && listings.length > 1) return `Code listing ${listings.pop()!.id}`
          if (evidence.length > 1) { const removed = evidence.at(-1)!; evidence = evidence.slice(0, -1); return `claim ${removed.id} (reverse ledger order)` }
          if (layout === 'Code' && listings.length) {
            const listing = listings[0]
            const rows = listing.text.split('\n')
            if (rows.length > 1) {
              const count = Math.ceil(rows.length / 2)
              listings = [{ ...listing, text: rows.slice(0, count).join('\n'), lineNumbers: listing.lineNumbers.slice(0, count) }]
              return `Code listing ${listing.id} to ${count} original lines`
            }
            listings = []; return `Code listing ${listing.id} from fill context`
          }
          if (focus) { focus = focus.split(/\s+/).slice(0, Math.floor(focus.split(/\s+/).length / 2)).join(' '); return 'Focus from fill context' }
          if (instructions) { instructions = instructions.split(/\s+/).slice(0, Math.floor(instructions.split(/\s+/).length / 2)).join(' '); return 'Slide instructions from fill context' }
          if (fillFeedback) { fillFeedback = ''; return 'fill retry history' }
          return undefined
        }
        const path = await ctx.piece(`slide-${index}.json`, async () => {
          const fill = async (): Promise<DraftSlide> => {
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              const fillRequest = await fitSlidesRequest(engine, ctx.signal, buildRequest, trimFill)
              if (!fillRequest) return undefined
              return engine.chat(fillRequest)
            } })
            ctx.signal.throwIfAborted()
            if (!response) {
              await logSlidesJob(ctx, `Script fallback for ${kind} slide ${index}: minimum request exceeds the 8192-token context budget; using cited text.`)
              const factual = originalEvidence.slice(0, kind === 'recap' ? 4 : 8).map(claim => ({ kind: 'factual' as const, text: claim.claim, claimIds: [claim.id] }))
              return { contextFallback: true, offeredClaimIds: originalEvidence.map(claim => claim.id),
                title: { kind: 'heading', text: shorterSlideTitle(originalEvidence[0]?.sourceTitle || 'Key points'), claimIds: [] }, fields: {},
                bullets: kind === 'title' ? [] : factual.map(unit => ({ ...unit, subBullets: [] })),
                talkingPoints: factual.length >= 2 ? factual.slice(0, 2) : [...factual, { kind: 'connective', text: 'Continue to the next point.', claimIds: [] }] }
            }
            if (response.finishReason === 'length') throw new Error('Slides script response was truncated')
            await logClaimMarkers(ctx, response.json)
            return { ...parseSlide(response.json, kind, layout), offeredClaimIds: evidence.map(claim => claim.id) }
          }
          let draft = await fill()
          if (draft.contextFallback) return Buffer.from(JSON.stringify(draft))
          const originalTitle = draft.title.text
          const invalidParts = (draft: DraftSlide, afterRewrite = false) => [
            ...invalidFieldPaths(layout, draft.title.text, draft.fields, evidence, afterRewrite),
            ...(isPlaceholderText(draft.title.text) ? ['title'] : []),
            ...(draft.title.text.split(/\s+/).length > 9 ? ['title (at most 9 words)'] : []),
            ...draft.bullets.flatMap((bullet, i) => [
              ...(isPlaceholderText(bullet.text) || sameSlideWords(bullet.text, draft.title.text) || !hasStatementVerb(bullet.text) && (!afterRewrite || bullet.text.trim().split(/\s+/).length <= 3) ? [`bullets.${i}`] : []),
              ...bullet.subBullets.flatMap((sub, j) => isPlaceholderText(sub.text) || sameSlideWords(sub.text, draft.title.text) || !hasStatementVerb(sub.text) && (!afterRewrite || sub.text.trim().split(/\s+/).length <= 3) ? [`bullets.${i}.subBullets.${j}`] : []),
            ]),
          ]
          const invalid = invalidParts(draft)
          const originals = new Map<string, DraftText>()
          const remember = (text: DraftText, path: string) => {
            if ((path.startsWith('bullets.') || isStatementFieldPath(path)) && invalid.includes(path) && !hasStatementVerb(text.text)) originals.set(path, { ...text })
            return text
          }
          if (layout !== 'Code' && draft.fields && Object.keys(draft.fields).length) mapFields(layout, draft.fields, remember)
          draft.bullets.forEach((bullet, i) => {
            remember(bullet, `bullets.${i}`)
            bullet.subBullets.forEach((sub, j) => remember(sub, `bullets.${i}.subBullets.${j}`))
          })
          const shortUnknowns: string[] = []
          if (invalid.length) {
            fillFeedback = `Invalid layout fill: ${invalid.join(', ')}. Rewrite once. Every heading, label and field must name its own content, never meta text or a repeat of the slide title. Every bullet, sub-bullet and statement needs a subject and finite verb; rewrite fragments as complete statements using only the supplied claims.`
            draft = await fill()
            if (draft.contextFallback) return Buffer.from(JSON.stringify(draft))
            // This vocabulary is only a rewrite hint, not evidence of bad grammar.
            // Preserve an unfamiliar original statement when the retry is inconclusive.
            const preserve = (text: DraftText, path: string): DraftText => {
              const original = originals.get(path)
              if (!original || hasStatementVerb(text.text)) return text
              if (original.text.trim().split(/\s+/).length > 3) return original
              shortUnknowns.push(path)
              return text
            }
            if (layout !== 'Code' && draft.fields && Object.keys(draft.fields).length) draft.fields = mapFields(layout, draft.fields, preserve) as Record<string, unknown>
            draft.bullets = draft.bullets.map((bullet, i) => ({ ...bullet, ...preserve(bullet, `bullets.${i}`),
              subBullets: bullet.subBullets.map((sub, j) => preserve(sub, `bullets.${i}.subBullets.${j}`)) }))
          }
          draft.title = { ...draft.title, text: draft.title.text.split(/\s+/).length > 9 ? shorterSlideTitle(originalTitle) : draft.title.text, claimIds: [] }
          if (layout !== 'Code' && draft.fields && Object.keys(draft.fields).length) draft.fields = deduplicateFields(layout, draft.fields)
          const seenContent: string[] = []
          const duplicates: string[] = []
          draft.bullets.forEach((bullet, i) => [bullet, ...bullet.subBullets].forEach((part, j) => {
            if (seenContent.some(previous => repeatsContentWords(previous, part.text) || repeatsSlideStatement(previous, part.text))) duplicates.push(j ? `bullets.${i}.subBullets.${j - 1}` : `bullets.${i}`)
            else seenContent.push(part.text)
          }))
          // Compare every factual field, including scalars, before layout fallback or pagination.
          // Numeric pairs are atomic; a Timeline date distinguishes otherwise identical events.
          // A Big number's display value accompanies its context; prefer the context over a repeated label.
          if (layout === 'Big number' && draft.fields && Object.keys(draft.fields).length) seenContent.push((draft.fields.context as DraftText).text)
          if (layout !== 'Code' && layout !== 'Number row' && draft.fields && Object.keys(draft.fields).length) mapFields(layout, draft.fields, (text, path, _limit, heading) => {
            if (heading || layout === 'Timeline' && path.endsWith('.date')) return text
            if (layout === 'Big number' && path !== 'fields.label') return text
            const point = layout === 'Timeline' ? (draft.fields as { points: { date: DraftText }[] }).points[Number(path.split('.')[2])] : undefined
            const identity = point ? `${point.date.text}\n${text.text}` : text.text
            if (seenContent.some(previous => repeatsContentWords(previous, identity) || repeatsSlideStatement(previous, identity))) duplicates.push(path)
            else seenContent.push(identity)
            return text
          })
          const shorten = async (text: DraftText, limit: number): Promise<DraftText> => {
            if (text.text.split(/\s+/).length <= limit) return text
            const quotes = text.claimIds.flatMap(id => claims.find(claim => claim.id === id)?.quote ?? [])
            const shorterRequest: LlamaChatRequest = {
              messages: [{ role: 'user', content: `Rewrite this text in at most ${limit} words, using only its cited evidence. Preserve the claim. If it is a statement, retain an explicit subject and finite verb, never a noun-phrase fragment.\nText:\n${text.text}\nQuotes:\n${JSON.stringify(quotes)}` }],
              temperature: 0, max_tokens: 512,
              response_format: { type: 'json_schema', json_schema: { name: 'slides_shorter', strict: true, schema: {
                type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1 } },
              } } },
            }
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              const fitted = await fitSlidesJsonEvidence(engine, ctx.signal, shorterRequest, 'Quotes:\n', quotes)
              return fitted ? engine.chat(fitted) : undefined
            } })
            ctx.signal.throwIfAborted()
            if (!response) return text
            const value = response.json as { text?: unknown }
            if (response.finishReason === 'length' || typeof value?.text !== 'string') return text
            await logClaimMarkers(ctx, value)
            return { ...text, text: value.text.trim() ? cleanSlideText(value.text) : '' }
          }
          if (layout !== 'Code' && draft.fields && Object.keys(draft.fields).length) {
            const entries: { path: string; text: DraftText; limit?: number }[] = []
            mapFields(layout, draft.fields, (text, path, limit) => { entries.push({ path, text, limit }) })
            const limited = new Map<string, DraftText>()
            for (const entry of entries) limited.set(entry.path, entry.limit ? await shorten(entry.text, entry.limit) : entry.text)
            draft.fields = mapFields(layout, draft.fields, (_text, path) => limited.get(path)) as Record<string, unknown>
          }
          if (kind === 'recap') for (const bullet of draft.bullets) Object.assign(bullet, await shorten(bullet, 12))
          if ((layout === 'Cause and effect' || layout === 'Pros and cons') && draft.fields && Object.keys(draft.fields).length) {
            const points: string[] = []
            mapFields(layout, draft.fields, (text, path) => {
              if (points.some(previous => repeatsContentWords(previous, text.text, 0.7))) duplicates.push(path)
              else points.push(text.text)
              return text
            })
          }
          // A failed retry removes only invalid parts; the ordinary layout fallback uses the remainder.
          draft.rejectedPaths = [...invalidParts(draft, true), ...shortUnknowns, ...duplicates]
          return Buffer.from(JSON.stringify(draft))
        })
        const saved = JSON.parse(await readFile(path, 'utf8')) as DraftSlide
        if (saved.contextFallback) layout = kind === 'title' ? 'Title' : kind === 'recap' ? 'Recap' : plan.layouts[index - 1].picture ? 'Text and picture' : 'Bullets'
        if (saved.offeredClaimIds) evidence = originalEvidence.filter(claim => saved.offeredClaimIds!.includes(claim.id))
        const draft = parseSlide(saved, kind, layout)
        let sequence = 0
        const rejectedIds: string[] = []
        const proseNumberValue = (text: DraftText, path: string) => layout === 'Number row' && /^fields\.numbers\.\d+\.value$/.test(path)
          && !isNumberFigure(text.text) && (hasStatementVerb(text.text) || text.text.trim().split(/\s+/).length > 3)
        const unit = (text: DraftText, path = ''): Unit => {
          const id = `slide-${index}-span-${sequence++}`
          // A sentence is invalid as a display number, but remains a cited claim
          // for the Bullets fallback. Numeric labels are handled as labels below.
          if (draft.rejectedPaths?.includes(path) && !proseNumberValue(text, path)) rejectedIds.push(id)
          return { id, kind: text.kind, text: text.text,
          citations: text.claimIds.flatMap(id => {
            const claim = evidence.find(claim => claim.id === id)
            return claim ? [{ sourceId: claim.sourceId, ...(claim.figureId ? { figureId: claim.figureId } : {}),
              passage: { page: claim.location.number, text: claim.passageText }, quote: claim.quote }] : []
          }) } }
        const factual = (text: DraftText, path = '') => unit({ ...text, kind: 'factual' }, path)
        const fieldUnits: ScriptSlide['fieldUnits'] = []
        if (layout === 'Code') {
          const fields = draft.fields as unknown as CodeFields
          if (fields?.explanations && Array.isArray(fields.explanations)) for (const [i, range] of fields.explanations.entries()) {
            if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.end < range.start || !range.explanation || !Array.isArray(range.explanation.claimIds)) throw new Error('Slides script returned invalid Code explanations')
            const sourceId = codePassages.find(passage => passage.id === fields.passageId)?.sourceId
            const explanation = { ...range.explanation, claimIds: range.explanation.claimIds.filter(id => {
              const claim = claims.find(claim => claim.id === id)
              return claim?.sourceId === sourceId && !codePassages.some(passage => passage.text === claim?.passageText)
            }) }
            fieldUnits.push({ path: `fields.explanations.${i}`, unit: factual(explanation) })
          }
        } else if (draft.fields && Object.keys(draft.fields).length && Object.keys(layoutSpecs[layout].fields).length) {
          const entries: { text: DraftText; path: string; limit?: number; heading?: boolean }[] = []
          mapFields(layout, draft.fields, (text, path, limit, heading) => { entries.push({ text, path, limit, heading }) })
          for (const { text, path, limit, heading } of entries) {
            // A topic heading may omit claimIds; check it against the evidence of its own part.
            const owner = path.slice(0, path.lastIndexOf('.') + 1)
            const claimIds = heading && !text.claimIds.length ? [...new Set(entries.filter(entry => entry.path.startsWith(owner) && !entry.heading).flatMap(entry => entry.text.claimIds))] : text.claimIds
            fieldUnits.push({ path, limit: proseNumberValue(text, path) ? undefined : limit, unit: unit({ ...text, claimIds, text: layout === 'Quote' || !text.text.trim() ? text.text : cleanSlideText(text.text), kind: heading ? 'heading' : layout === 'Question' && !claimIds.length ? 'connective' : 'factual' }, path) })
          }
        }
        slides.push({ kind, layout, picture: kind === 'content' ? plan.layouts[index - 1].picture : undefined,
          illustrationSubjects: kind === 'content' ? plan.layouts[index - 1].illustrationSubjects : undefined,
          fields: draft.fields, fieldUnits, rejectedIds, rejectedPaths: draft.rejectedPaths, title: unit({ ...draft.title, kind: 'heading', claimIds: [] }, 'title'),
          bullets: draft.bullets.map((bullet, i) => ({ unit: factual(bullet, `bullets.${i}`), subBullets: bullet.subBullets.map((sub, j) => factual(sub, `bullets.${i}.subBullets.${j}`)) })), talkingPoints: draft.talkingPoints.map(text => unit(text)) })
        ctx.reportProgress((index + 1) / (contentSlideTarget + 2), 'Writing the script')
      }
      return { json: { groundingEnabled, slides } }
    },
  }, {
    name: 'grounding', step: 'Checking claims',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { slides, groundingEnabled = true } = JSON.parse(await readFile(ctx.outputPaths[2], 'utf8')) as { slides: ScriptSlide[]; groundingEnabled?: boolean }
      const bulletLimit = /\b(?:8|eight|detailed|sub[- ]?(?:bullets?|level))\b/i.test(input.slideInstructions ?? '') ? 8 : 5
      const report: VerificationReport = { checked: groundingEnabled, units: [], cuts: [], passedAfterRepair: [] }
      const deckSlides: DeckSlide[] = []
      const checkedUnits = new Map<string, Unit>()
      const stated = new Map<string, Unit>()
      const pendingNotes: { slides: DeckSlide[]; points: Unit[]; ranges: { start: number; end: number; unit: Unit }[] }[] = []
      const marker = (sourceId: string) => String(input.sourceIds.indexOf(sourceId) + 1)
      const cite = (unit: Unit, citations: DeckSlide['citations']) => {
        for (const citation of unit.citations) citations.push({ marker: marker(citation.sourceId), sourceId: citation.sourceId,
          label: deps.database.get('SELECT title FROM sources WHERE id = ?', citation.sourceId)?.title as string,
          spanId: unit.id, citation })
        return [...new Set(unit.citations.map(citation => marker(citation.sourceId)))]
      }
      for (const [index, slide] of slides.entries()) {
        const draft = [slide.title, ...slide.bullets.flatMap(bullet => [bullet.unit, ...bullet.subBullets]), ...slide.fieldUnits.map(field => field.unit), ...slide.talkingPoints]
        const kept = new Map<string, Unit>()
        const seen = new Map<string, Unit[]>()
        const itemIdentity = (unit: Unit): Unit => {
          const field = slide.fieldUnits.find(field => field.unit.id === unit.id)
          const owner = field?.path.match(/^fields\.[^.]+\.\d+\./)?.[0]
          if (!owner) return unit
          const labels = slide.fieldUnits.filter(field => field.unit.id !== unit.id && field.path.startsWith(owner) && /\.(?:date|heading|label|value)$/.test(field.path))
            .map(field => kept.get(field.unit.id)?.text ?? field.unit.text)
          return { ...unit, text: [...labels, unit.text].join('\n') }
        }
        // Repeating a checked fact in recap and speaker notes is intentional. Check each span independently.
        for (const [unitIndex, unit] of draft.entries()) {
          const field = slide.fieldUnits.find(field => field.unit.id === unit.id)
          const group = slide.talkingPoints.some(point => point.id === unit.id) ? 'notes'
            : slide.bullets.some(bullet => bullet.unit.id === unit.id || bullet.subBullets.some(sub => sub.id === unit.id))
              || field && /^fields\.(?:(?:pros|cons|steps)\.\d+|(?:columns|sides)\.\d+\.(?:bullets|points)\.\d+|(?:cards|points)\.\d+\.text)$/.test(field.path) ? 'content' : undefined
          const path = await ctx.piece(`${unit.id}.json`, async () => {
            // Figure claims always need Source words, even when optional grounding is off.
            if (slide.picture?.kind === 'source-figure' && unit.kind === 'factual' && !unit.citations.length) return Buffer.from(JSON.stringify(cutSlideUnit(unit, 'A figure claim must cite a Source caption or passage, never a Figure description.')))
            if (!groundingEnabled || unit.id === slide.title.id) return Buffer.from(JSON.stringify(await checkArtifactUnits(deps.engine, ctx, [unit], { artifactName: 'Slides', step: 'Checking claims', enabled: false })))
            if (slide.rejectedIds?.includes(unit.id)) return Buffer.from(JSON.stringify(cutSlideUnit(unit, 'Invalid layout field or repeated content after the fill retry.')))
            if (group && seen.get(group)?.some(previous => repeatsSlideFact(itemIdentity(unit), itemIdentity(previous)))) return Buffer.from(JSON.stringify(cutSlideUnit(unit, 'Repeated claim or words within the slide.')))
            if (slide.layout === 'Big number' && field?.path === 'fields.label' && sameSlideWords(unit.text, slide.fieldUnits.find(field => field.path === 'fields.context')?.unit.text ?? '')) return Buffer.from(JSON.stringify(cutSlideUnit(unit, 'Label repeats the context sentence.')))
            if (slide.layout === 'Title' && field?.path === 'fields.subtitle' && sameSlideWords(unit.text, slide.title.text)) return Buffer.from(JSON.stringify(cutSlideUnit(unit, 'Subtitle repeats the title.')))
            if (isPlaceholderText(unit.text)) return Buffer.from(JSON.stringify(cutSlideUnit(unit, 'Empty, placeholder or instruction text cannot name slide content.')))
            const limit = slide.fieldUnits.find(field => field.unit.id === unit.id)?.limit ?? (slide.kind === 'recap' && slide.bullets.some(bullet => bullet.unit.id === unit.id) ? 12 : undefined)
            if (limit && unit.text.split(/\s+/).length > limit) return Buffer.from(JSON.stringify(cutSlideUnit(unit, `Text still exceeds ${limit} words after one shorter rewrite.`)))
            if (slide.layout === 'Big number' && slide.fieldUnits.some(field => field.path === 'fields.figure' && field.unit.id === unit.id) && !isPrintedNumber(unit)) {
              return Buffer.from(JSON.stringify({ units: [], report: { units: [{ original: unit, attempts: [{ text: unit.text, checks: [{ check: 'deterministic', passed: false, issues: ['A Big number figure must be a number as printed in its cited passage.'] }] }], repairs: [], outcome: 'cut' }], cuts: [unit.id], passedAfterRepair: [] } }))
            }
            if (slide.layout === 'Quote' && slide.fieldUnits.some(field => field.path === 'fields.quote' && field.unit.id === unit.id)
              && !unit.citations.some(citation => citation.passage.text.includes(unit.text))) {
              return Buffer.from(JSON.stringify({ units: [], report: { units: [{ original: unit, attempts: [{ text: unit.text, checks: [{ check: 'citations', passed: false, issues: ['Quote must match the passage character for character.'] }] }], repairs: [], outcome: 'cut' }], cuts: [unit.id], passedAfterRepair: [] } }))
            }
            const repairedMarkers: { text: string }[] = []
            const result = await checkArtifactUnits(deps.engine, {
              ...ctx, reportProgress: fraction => ctx.reportProgress((index + (unitIndex + fraction) / draft.length) / slides.length, 'Checking claims'),
            }, [unit], { artifactName: 'Slides', step: 'Checking claims', enabled: groundingEnabled,
              fitRequest: (engine, request) => fitSlidesSourceRequest(engine, ctx.signal, request),
              ...(slide.layout === 'Quote' && slide.fieldUnits.some(field => field.unit.id === unit.id) ? {} : { cleanText: (text: string) => {
                if (/\bc\d+\b/i.test(text)) repairedMarkers.push({ text })
                return cleanSlideText(text)
              } }) })
            await logClaimMarkers(ctx, repairedMarkers)
            for (const checked of [...result.units]) {
              if (isPlaceholderText(checked.text)) rejectCheckedUnit(result, checked.id, 'Repair returned placeholder text.')
              else if (group && seen.get(group)?.some(previous => repeatsSlideFact(itemIdentity(checked), itemIdentity(previous)))) rejectCheckedUnit(result, checked.id, 'Repair repeats a claim or words within the slide.')
              else if (limit && checked.text.split(/\s+/).length > limit) rejectCheckedUnit(result, checked.id, `Repair exceeds the ${limit}-word limit.`)
              else if (slide.layout === 'Big number' && slide.fieldUnits.some(field => field.path === 'fields.figure' && field.unit.id === checked.id) && !isPrintedNumber(checked)) rejectCheckedUnit(result, checked.id, 'Repair is not a printed number.')
            }
            if ((slide.kind === 'recap' || slide.layout === 'Statement' || slide.layout === 'Question') && unit.kind !== 'heading') {
              for (const checked of [...result.units]) {
                if ([...stated.values()].some(previous => previous.text === checked.text)) continue
                const previousPoints = [...stated.values()].map(unit => unit.text)
                const request: LlamaChatRequest = {
                  messages: [{ role: 'user', content: `Does this text restate only the previously stated points, adding no new facts? A question or transition may contain no facts.\nText: ${checked.text}\nPreviously stated points:\n${JSON.stringify(previousPoints)}` }],
                  temperature: 0, max_tokens: 128, response_format: { type: 'json_schema', json_schema: { name: 'slides_restatement_verdict', strict: true, schema: {
                    type: 'object', additionalProperties: false, required: ['supported'], properties: { supported: { type: 'boolean' } },
                  } } },
                }
                const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
                  const fitted = await fitSlidesJsonEvidence(engine, ctx.signal, request, 'Previously stated points:\n', previousPoints)
                  return fitted ? engine.chat(fitted) : { json: { supported: false }, finishReason: null }
                } })
                ctx.signal.throwIfAborted()
                const supported = response.finishReason !== 'length' && (response.json as { supported?: unknown })?.supported === true && stated.size > 0
                result.report.units[0].attempts.at(-1)!.checks.push({ check: 'semantic', passed: supported, verdict: supported ? 'supported' : 'unsupported', reason: 'Restates previously stated points without adding facts.' })
                if (!supported) {
                  result.units = result.units.filter(candidate => candidate.id !== checked.id)
                  result.report.units[0].outcome = 'cut'
                  result.report.cuts.push(checked.id)
                  result.report.passedAfterRepair = result.report.passedAfterRepair.filter(id => id !== checked.id)
                }
              }
            }
            if (slide.layout === 'Quote' && slide.fieldUnits.some(field => field.path === 'fields.quote' && field.unit.id === unit.id)
              && result.units.some(checked => checked.text !== unit.text)) {
              result.units = []
              result.report.units.forEach(checked => { checked.outcome = 'cut' })
              result.report.cuts.push(unit.id)
              result.report.passedAfterRepair = []
            }
            return Buffer.from(JSON.stringify(result))
          })
          const result = JSON.parse(await readFile(path, 'utf8')) as GroundingResult
          ctx.signal.throwIfAborted()
          ctx.reportProgress((index + (unitIndex + 1) / draft.length) / slides.length, 'Checking claims')
          for (const checked of result.units) {
            if (slide.rejectedIds?.includes(checked.id)) continue
            kept.set(checked.id, checked); checkedUnits.set(checked.id, checked)
            if (group) seen.set(group, [...seen.get(group) ?? [], checked])
          }
          report.units.push(...result.report.units)
          report.cuts.push(...result.report.cuts)
          report.passedAfterRepair.push(...result.report.passedAfterRepair)
        }
        let title = kept.get(slide.title.id)?.text
        if (!title) {
          if (slide.kind === 'content') continue
          title = slide.kind === 'title'
            ? shorterSlideTitle(deps.database.get('SELECT title FROM notebooks WHERE id = ?', ctx.notebookId)?.title as string)
            : 'Key points'
        }
        const citations: DeckSlide['citations'] = []
        const bullets: DeckBullet[] = slide.bullets.flatMap(bullet => {
          const checked = kept.get(bullet.unit.id)
          return checked && !isPlaceholderText(checked.text) ? [{ id: checked.id, spanId: checked.id, text: checked.text, citationMarkers: cite(checked, citations),
            subBullets: bullet.subBullets.flatMap(sub => {
              const checked = kept.get(sub.id)
              if (!checked || isPlaceholderText(checked.text)) return []
              return [{ id: checked.id, spanId: checked.id, text: checked.text, citationMarkers: cite(checked, citations) }]
            }) }] : []
        })
        const points = slide.talkingPoints.flatMap(point => kept.has(point.id) ? [kept.get(point.id)!] : [])
        if (kept.has(slide.title.id)) cite(kept.get(slide.title.id)!, citations)
        const fieldCitationMarkers: Record<string, string[]> = {}
        if (slide.layout === 'Picture grid') slide.picture = undefined
        const base: DeckSlide = { layout: 'Bullets', title, bullets, citations, notes: '', fieldCitationMarkers, picture: slide.picture }
        const fieldBullets: DeckBullet[] = []
        const values = slide.layout !== 'Code' && slide.fields && Object.keys(slide.fields).length ? mapFields(slide.layout, slide.fields, (_text, path) => {
          const entry = slide.fieldUnits.find(field => field.path === path)
          const checked = entry && kept.get(entry.unit.id)
          if (!checked || isPlaceholderText(checked.text) || sameSlideWords(checked.text, title)) return undefined
          const markers = cite(checked, citations)
          fieldCitationMarkers[path.replace(/^fields\./, '')] = markers
          if (checked.kind === 'factual' && !(slide.layout === 'Number row' && /^fields\.numbers\.\d+\.label$/.test(path))) {
            const owner = path.match(/^fields\.(?:sides|columns|cards)\.\d+\./)?.[0]
            const heading = owner ? slide.fieldUnits.find(field => field.path === `${owner}heading`) : undefined
            const context = heading ? kept.get(heading.unit.id) : undefined
            const prefix = context?.text
            fieldBullets.push({ id: checked.id, spanId: checked.id, text: prefix ? `${prefix}: ${checked.text}` : checked.text, subBullets: [],
              citationMarkers: [...new Set([...(context ? fieldCitationMarkers[`${owner}heading`.replace(/^fields\./, '')] ?? [] : []), ...markers])] })
          }
          return checked.text
        }) : {}
        const fields = slide.kind === 'title' ? checkedFields('Title', values, fieldCitationMarkers) ?? {} : checkedFields(slide.layout, values, fieldCitationMarkers)
        let checkedSlide = fields ? withFields(base, slide.layout, fields) : fallbackSlide(base, slide.layout, [...fieldBullets, ...bullets], values)
        if (fields && (slide.layout === 'Pros and cons' || groundingEnabled && slide.layout === 'Comparison')) {
          const path = await ctx.piece(`slide-${index}-layout-meaning.json`, async () => {
            const layoutEvidence = [...new Set(slide.fieldUnits.flatMap(({ unit }) => unit.citations.map(citation => JSON.stringify({ sourceId: citation.sourceId, quote: citation.quote }))))]
            const request: LlamaChatRequest = {
              messages: [{ role: 'user', content: [
                `Check whether the ${slide.layout} layout fits these checked facts. Use only the supplied evidence.`,
                'Pros and cons requires every pro to be an actual benefit and every con to be an actual drawback of ONE subject. Check each item on its assigned side. A neutral method, prevalence statistic, task description, positive result under cons, or absence of reported drawbacks is invalid. Repeating the same point within or across sides is invalid. If any item fails, supported must be false. Do not invent drawbacks. Comparison requires matched alternatives on a shared subject and measure; unrelated results from different papers are not matched alternatives. Headings must name the content they label.',
                `Title: ${title}\nFields: ${JSON.stringify(fields)}\nEvidence: ${JSON.stringify(layoutEvidence)}`,
              ].join('\n\n') }], temperature: 0, max_tokens: 256,
              response_format: { type: 'json_schema', json_schema: { name: 'slides_layout_verdict', strict: true, schema: {
                type: 'object', additionalProperties: false, required: ['supported', 'reason'], properties: { supported: { type: 'boolean' }, reason: { type: 'string' } },
              } } },
            }
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              const fitted = await fitSlidesJsonEvidence(engine, ctx.signal, request, 'Evidence: ', layoutEvidence)
              return fitted ? engine.chat(fitted) : { json: { supported: false, reason: 'Layout evidence exceeds the context limit.' }, finishReason: null }
            } })
            ctx.signal.throwIfAborted()
            const verdict = response.json as { supported?: unknown; reason?: unknown } | undefined
            return Buffer.from(JSON.stringify({ supported: response.finishReason !== 'length' && verdict?.supported === true, reason: typeof verdict?.reason === 'string' ? verdict.reason : 'The layout relation could not be verified.' }))
          })
          const verdict = JSON.parse(await readFile(path, 'utf8')) as { supported: boolean; reason: string }
          const relation: Unit = { id: `slide-${index}-layout`, kind: 'factual', text: slide.layout === 'Pros and cons'
            ? 'These claims describe benefits and drawbacks of the same subject.' : 'These claims compare matched alternatives on a shared subject and measure.',
          citations: slide.fieldUnits.flatMap(({ unit }) => unit.citations) }
          report.units.push({ original: relation, attempts: [{ text: relation.text, checks: [{ check: 'semantic', passed: verdict.supported,
            verdict: verdict.supported ? 'supported' : 'unsupported', reason: verdict.reason }] }], repairs: [], outcome: verdict.supported ? 'shipped' : 'cut' })
          if (!verdict.supported) {
            await logSlidesJob(ctx, `Slide ${index} ${slide.layout} fallback: ${verdict.reason}`)
            report.cuts.push(relation.id)
            checkedSlide = fallbackSlide(base, slide.layout, fieldBullets, values)
          }
        }
        if (checkedSlide?.layout === 'Title') checkedSlide.notebookName = deps.database.get('SELECT title FROM notebooks WHERE id = ?', ctx.notebookId)?.title as string
        if (slide.layout === 'Code') {
          const code = sourceCodeSlide(base, slide.fields as unknown as CodeFields, readCodePassages(deps.database, input.sourceIds))
          checkedSlide = code?.slide ?? fallbackSlide(base, 'Code', points.filter(point => point.kind === 'factual').map(point => ({ id: point.id, spanId: point.id, text: point.text, subBullets: [], citationMarkers: cite(point, citations) })))
          if (code && checkedSlide) {
            code.unit.id = `slide-${index}-code`
            cite(code.unit, checkedSlide.citations)
            report.units.push({ original: code.unit, attempts: groundingEnabled ? [{ text: code.unit.text, checks: [{ check: 'deterministic', passed: true, issues: [] }] }] : [], repairs: [], outcome: 'shipped' })
          }
        }
        if (checkedSlide?.layout === 'Quote') {
          const sourceId = slide.fieldUnits.find(field => field.path === 'fields.quote')!.unit.citations[0]?.sourceId
          if (!sourceId) continue
          const details = createBibliography(deps.database).details(sourceId).fields
          const authors = details.authors.map(author => [author.given, author.family].filter(Boolean).join(' ')).join(', ')
          checkedSlide.credit = [[authors, details.year].filter(Boolean).join(', '), deps.database.get('SELECT title FROM sources WHERE id = ?', sourceId)?.title].filter(Boolean).join(' · ')
        }
        if (!checkedSlide) continue
        if (checkedSlide.layout !== slide.layout) {
          const invalidPaths = [...new Set([
            ...slide.rejectedPaths ?? [],
            ...slide.fieldUnits.filter(field => !kept.has(field.unit.id) || field.limit && (kept.get(field.unit.id)?.text ?? '').trim().split(/\s+/).length > field.limit).map(field => field.path),
            ...Object.entries(layoutSpecs[slide.layout].fields).flatMap(([key, spec]) => {
              const value = (values as Record<string, unknown>)[key]
              return 'items' in spec && (!Array.isArray(value) || value.length < spec.min || value.length > spec.max) ? [`fields.${key}`] : []
            }),
          ])]
          await logSlidesJob(ctx, `Layout fallback for slide ${index}: ${slide.layout} could not retain valid checked fields; using ${checkedSlide.layout}. Invalid paths: ${invalidPaths.join(', ') || 'none (layout meaning rejected)'}.`)
        }
        checkedSlide.bullets = deduplicateSlideBullets(checkedSlide, id => checkedUnits.get(id)?.text, groundingEnabled ? id => {
          const entry = report.units.find(unit => unit.original.id === id)
          if (!entry || entry.outcome === 'cut') return
          entry.outcome = 'cut'
          entry.attempts.at(-1)?.checks.push({ check: 'deterministic', passed: false, issues: ['Repeated claim within the slide before overflow.'] })
          report.cuts.push(id)
          report.passedAfterRepair = report.passedAfterRepair.filter(value => value !== id)
        } : undefined)
        if (checkedSlide.layout === 'Picture grid' && slide.illustrationSubjects && slide.illustrationSubjects.length >= 3) {
          Object.assign(checkedSlide, { pictures: slide.illustrationSubjects.slice(0, 4).map(subject => ({
            picture: { kind: 'illustration' as const, src: '', alt: subject }, label: subject.split(/\s+/).slice(0, 5).join(' '),
          })) })
        }
        const built = ['Bullets', 'Text and picture', 'Picture and text'].includes(checkedSlide.layout!) ? splitContentSlide(checkedSlide, bulletLimit)
          : splitOverflow(checkedSlide, () => 0, 1, { bulletLimit })
        built.forEach((page, i) => { if (i) page.continuationOf = slide.title.id })
        deckSlides.push(...built)
        const rendered = new Set(built.flatMap(slideContentText))
        const renderedIds = new Set(built.flatMap(slide => slide.bullets.map(bullet => bullet.spanId ?? bullet.id)))
        if (slide.kind === 'content') for (const unit of [...slide.bullets.flatMap(bullet => [bullet.unit, ...bullet.subBullets]), ...slide.fieldUnits.map(field => field.unit)]) {
          const checked = kept.get(unit.id)
          if (checked?.kind === 'factual' && (rendered.has(checked.text) || renderedIds.has(checked.id))) stated.set(checked.text, checked)
        }
        const ranges = slide.layout === 'Code' ? ((slide.fields as unknown as CodeFields)?.explanations ?? []).flatMap((range, i) => {
          const entry = slide.fieldUnits.find(field => field.path === `fields.explanations.${i}`)
          const checked = entry && kept.get(entry.unit.id)
          return checked ? [{ start: range.start, end: range.end, unit: checked }] : []
        }) : []
        pendingNotes.push({ slides: built, points, ranges })
      }
      if (!stated.size) throw new Error('Every claim was cut by the checks. Try more Sources.')
      const recap = deckSlides.find(slide => slide.layout === 'Recap')!
      for (const unit of stated.values()) {
        if (recap.bullets.length >= 3) break
        if (recap.bullets.some(existing => existing.text === unit.text) || unit.text.split(/\s+/).length > 12 || !unit.text.includes(' ')) continue
        const id = `${unit.id}-recap`
        recap.bullets.push({ id, spanId: id, text: unit.text, citationMarkers: cite({ ...unit, id }, recap.citations), subBullets: [] })
      }
      if (recap.bullets.length < 3) throw new Error('Not enough checked key points for the recap. Try more Sources.')
      for (const pending of pendingNotes) for (const slide of pending.slides) {
        const points = [...pending.points]
        const candidates = [...slide.bullets.flatMap(bullet => checkedUnits.has(bullet.id) ? [checkedUnits.get(bullet.id)!] : []), ...checkedUnits.values()]
        for (const candidate of candidates) {
          if (points.length >= 2) break
          if (candidate.kind === 'factual' && !points.some(point => point.text === candidate.text)) points.push(candidate)
        }
        if (points.length < 2) throw new Error('Not enough checked talking points for speaker notes. Try more Sources.')
        // A split slide keeps the same checked talking points, with the quotes for its own text.
        slide.citations = [...slide.citations]
        const notes = points.map(point => `- ${point.text}${cite(point, slide.citations).map(value => ` [${value}]`).join('')}`)
        if (slide.layout === 'Code') for (const range of pending.ranges) {
          if (!slide.lineNumbers.some(number => typeof number === 'number' && number >= range.start && number <= range.end)) continue
          notes.push(`- Lines ${range.start}–${range.end}: ${range.unit.text}${cite(range.unit, slide.citations).map(value => ` [${value}]`).join('')}`)
        }
        const quotes = [...new Set(slide.citations.map(({ marker, citation }) => `[${marker}] “${citation!.quote}” (page ${citation!.passage.page})`))]
        slide.notes = [...notes, '', ...quotes].join('\n')
      }
      const contentGroups = pendingNotes.map(pending => pending.slides).filter(group => group.length && group[0].layout !== 'Title' && group[0].layout !== 'Recap')
      deckSlides.splice(1, deckSlides.length - 2, ...arrangeSlideGroups(contentGroups).flat())
      const bibliography = createBibliography(deps.database)
      const sourcesSlide: DeckSlide = { layout: 'Sources', title: 'Sources', citations: [], notes: '- Review the cited Sources.\n- Consult the cited passages.',
        bullets: input.sourceIds.map(sourceId => {
          const source = deps.database.get('SELECT title, type FROM sources WHERE id = ?', sourceId)!
          const fields = bibliography.details(sourceId).fields
          const label = [source.type === 'note' ? 'Your note' : fields.authors.map(author => [author.given, author.family].filter(Boolean).join(' ')).join(', '),
            fields.year, source.title, fields.venue, fields.volume, fields.issue, fields.pages, fields.doi, fields.url].filter(Boolean).join(' · ')
          return { id: `source-${sourceId}`, spanId: `source-${sourceId}`, text: `[${marker(sourceId)}] ${label}`, subBullets: [] }
        }) }
      const sourcesPages = splitContentSlide(sourcesSlide, bulletLimit)
      sourcesPages.forEach((page, i) => { if (i) page.continuationOf = `sources-${ctx.jobId}` })
      deckSlides.push(...sourcesPages)
      const takeaway = recap.bullets[0]
      deckSlides.push({ layout: 'Closing', title: '', takeaway: takeaway.text,
        notebookName: deps.database.get('SELECT title FROM notebooks WHERE id = ?', ctx.notebookId)?.title as string,
        bullets: [], citations: [...recap.citations], notes: recap.notes })
      const deck: Deck = { id: ctx.jobId, title: deckSlides[0].title, theme: input.snapshot.theme,
        style: { illustrationStyle: input.snapshot.style.id, illustrationPalette: input.snapshot.theme.illustrationPalette, bulletLimit }, slides: deckSlides }
      return { json: { deck, report } }
    },
  }, {
    name: 'illustrations', step: 'Drawing Illustrations',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { deck, report } = JSON.parse(await readFile(ctx.outputPaths[3], 'utf8')) as { deck: Deck; report: VerificationReport }
      const selected = new Map<string, { subject: string; pictures: DeckPicture[] }>()
      for (const slide of deck.slides) {
        const pictures = [slide.picture, ...('pictures' in slide && Array.isArray(slide.pictures) ? slide.pictures.map(item => item.picture) : [])]
        for (const picture of pictures) {
          if (picture?.kind !== 'illustration') continue
          const key = createHash('sha256').update(picture.alt).digest('hex').slice(0, 16)
          const entry = selected.get(key) ?? { subject: picture.alt, pictures: [] }
          entry.pictures.push(picture)
          selected.set(key, entry)
        }
      }
      if (!deps.illustrate) {
        deck.illustrationNotice = 'Made without Illustrations'
        for (const { pictures } of selected.values()) for (const picture of pictures) picture.src = ''
      } else for (const [position, [key, item]] of [...selected.entries()].entries()) {
        const filename = `illustration-${key}.png`
        await ctx.piece(filename, () => deps.illustrate!({
          subject: item.subject, styleSheet: input.snapshot.style.sheet ?? input.snapshot.style.phrase,
          palette: input.snapshot.theme.illustrationPalette, seed: parseInt(ctx.jobId.replace(/-/g, '').slice(0, 8), 16),
        }, ctx.signal))
        const src = `citadex-media://illustrations/${ctx.jobId}/${filename}`
        if (!resolvePictureMediaPath(resolve(ctx.workDirectory, '../../..'), src, () => null)) throw new Error(`Cannot resolve Illustration: ${src}`)
        for (const picture of item.pictures) picture.src = src
        ctx.reportProgress((position + 1) / selected.size, `Illustration ${position + 1} of ${selected.size}`)
      }
      return { json: { deck, report } }
    },
  }]
}

export function createSlidesJobType(deps: SlidesStageDeps & { artifacts: Pick<Artifacts, 'saveSlides'> }): JobType {
  return { type: 'slides', stages: [...createSlidesStages(deps), {
    name: 'save', step: 'Saving the deck',
    run: async ctx => {
      ctx.signal.throwIfAborted()
      const { deck, report } = JSON.parse(await readFile(ctx.outputPaths[4], 'utf8')) as { deck: Deck; report: VerificationReport }
      return { json: deps.artifacts.saveSlides({ jobId: ctx.jobId, notebookId: ctx.notebookId, settings: ctx.input as SlidesInput, deck, report }) }
    },
  }] }
}
