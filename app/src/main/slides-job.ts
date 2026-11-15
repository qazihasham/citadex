import { readFile } from 'node:fs/promises'
import type { JobType } from './jobs'
import type { AppDatabase } from './database'
import type { Engine } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'
import type { Artifacts } from './artifacts'
import type { SlidesInput } from '../shared/slides'
import type { Deck, DeckBullet, DeckSlide, SlideLayout } from '../shared/deck'
import { layoutSpecs, fieldsSchema, mapFields, checkedFields, withFields, fallbackSlide, availableLayoutPlan, layoutPlanIssues, repairLayoutPlan, arrangeSlideGroups, isPrintedNumber, isPlaceholderText, invalidFieldPaths, deduplicateFields, repeatsContentWords, sameSlideWords, repeatsSlideFact, slideContentText, type LayoutPlan } from './slides-layouts'
import { codeFieldsSchema, readCodePassages, sourceCodeSlide, type CodeFields } from './slides-code'
import { splitOverflow } from '../shared/slide-overflow'
import type { GroundingResult, Unit, VerificationReport } from './grounding'
import { headingIssues } from './grounding'
import { readSourceLedger, type LedgerClaim } from './source-ledger'
import { checkArtifactUnits } from './artifact-grounding'
import { createBibliography } from './bibliography'

interface SlidesDeps {
  database: AppDatabase
  engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'>
  artifacts: Pick<Artifacts, 'saveSlides'>
  groundingEnabled?: boolean
}
interface DraftText { kind: Unit['kind']; text: string; claimIds: string[] }
interface DraftSlide {
  rejectedPaths?: string[]
  fields?: Record<string, unknown>
  title: DraftText
  bullets: (DraftText & { subBullets: DraftText[] })[]
  talkingPoints: DraftText[]
}
interface ScriptSlide {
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
  const usesBullets = layout === 'Bullets' || layout === 'Recap'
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
    .replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim()
  if (/\bc\d+\b/i.test(cleaned)) throw new Error('Slides text contains a claim-id marker')
  return cleaned
}

function parseSlide(value: unknown, kind: ScriptSlide['kind'], layout: SlideLayout): DraftSlide {
  const validText = (text: unknown, heading = false): text is DraftText => {
    if (!text || typeof text !== 'object') return false
    const unit = text as Partial<DraftText>
    return (unit.kind === 'factual' || unit.kind === 'connective' || heading && unit.kind === 'heading') && typeof unit.text === 'string'
      && Array.isArray(unit.claimIds) && unit.claimIds.every(id => typeof id === 'string')
  }
  const slide = value && typeof value === 'object' ? { ...value, bullets: layout === 'Bullets' || layout === 'Recap' ? (value as DraftSlide).bullets : [] } as DraftSlide : null
  if (!slide || !validText(slide.title, true) || !Array.isArray(slide.bullets)
    || slide.bullets.some(bullet => !validText(bullet) || !Array.isArray(bullet.subBullets) || bullet.subBullets.some(sub => !validText(sub)))
    || !Array.isArray(slide.talkingPoints) || slide.talkingPoints.length < 2 || slide.talkingPoints.length > 4 || slide.talkingPoints.some(point => !validText(point))
    || (kind === 'content' && layout === 'Bullets' && !slide.bullets.length)
    || (kind === 'recap' && (slide.bullets.length < 3 || slide.bullets.length > 4 || slide.bullets.some(bullet => bullet.subBullets.length)))) {
    throw new Error('Slides script returned an invalid slide')
  }
  const clean = (unit: DraftText): DraftText => ({ ...unit, text: cleanSlideText(unit.text) })
  const cleaned = { ...slide, title: clean(slide.title),
    bullets: slide.bullets.map(bullet => ({ ...clean(bullet), subBullets: bullet.subBullets.map(clean) })),
    talkingPoints: slide.talkingPoints.map(clean) }
  if (headingIssues(cleaned.title.text).some(issue => issue.detail.includes('greeting'))) throw new Error('Slides script returned an invalid slide')
  return cleaned
}

export function createSlidesJobType(deps: SlidesDeps): JobType {
  return { type: 'slides', stages: [{
    name: 'ledger', step: 'Reading your Sources',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const groundingEnabled = deps.groundingEnabled ?? deps.database.get("SELECT value FROM settings WHERE key = 'grounding.enabled'")?.value === '1'
      const claims = (await readSourceLedger(deps, ctx, { ...input, maxClaims: input.slideCount * 5 }))
        .map(claim => ({ ...claim, claim: cleanSlideText(claim.claim) }))
      return { json: { claims, groundingEnabled } }
    },
  }, {
    name: 'script', step: 'Writing the script',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { claims, groundingEnabled = true } = JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as { claims: LedgerClaim[]; groundingEnabled?: boolean }
      const slides: ScriptSlide[] = []
      const contentSlideTarget = input.slideCount - 2
      const codePassages = readCodePassages(deps.database, input.sourceIds)
      const planPath = await ctx.piece('layout-plan.json', async () => {
        let request: LlamaChatRequest = {
          messages: [{ role: 'user', content: [
            `Choose ${contentSlideTarget} content Slide layouts for a target of ${input.slideCount}. Title is first; Recap, Sources and Closing are last.`,
            'Plan each slide as {layout, claimIds}. Choose the claims first, then a layout that suits those claims. Use only the listed claim ids. A Big number needs a printed number. Pros and cons requires actual benefits and drawbacks of the same subject, not neutral methods or unrelated facts. Comparison requires matched alternatives and a shared subject and measure; never force unrelated results from different papers into sides. Use Bullets for evidence that does not fit a specialised layout.',
            'Never use equal layouts on adjacent planned slides; overflow continuations count as one slide. A 12-slide target needs at least 5 layouts. Agenda requires 10 slides; Section divider requires 3 sections. Statement and Question each at most once per 6 slides. Picture layouts fall back until pictures exist.',
            ...Object.entries(layoutSpecs).map(([name, spec]) => `${name}: ${spec.use}`),
            `Focus: ${input.focus ?? ''}`, `Slide instructions: ${input.slideInstructions ?? ''}`,
            `Code listings available: ${codePassages.map(passage => passage.id).join(', ') || 'none'}`,
            `Claims:\n${JSON.stringify(claims.map(({ id, claim, sourceId, sourceTitle }) => ({ id, claim, sourceId, sourceTitle })))}`,
          ].join('\n') }], temperature: 0.7, max_tokens: 1024,
          response_format: { type: 'json_schema', json_schema: { name: 'slides_layout_plan', strict: true, schema: {
            type: 'object', additionalProperties: false, required: ['sections', 'layouts'], properties: {
              sections: { type: 'integer', minimum: 1, maximum: contentSlideTarget },
              layouts: { type: 'array', minItems: contentSlideTarget, maxItems: contentSlideTarget, items: {
                type: 'object', additionalProperties: false, required: ['layout', 'claimIds'], properties: {
                  layout: { type: 'string', enum: Object.keys(layoutSpecs).filter(name => !['Title', 'Recap', 'Sources', 'Closing'].includes(name)) },
                  claimIds: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'string', enum: claims.map(claim => claim.id) } },
                },
              } },
            },
          } } },
        }
        const fallback: LayoutPlan = { sections: 1, layouts: Array.from({ length: contentSlideTarget }, (_, index) => ({ layout: 'Bullets',
          claimIds: (claims.length <= 8 ? claims : claims.slice(Math.floor(index * claims.length / contentSlideTarget), Math.floor((index + 1) * claims.length / contentSlideTarget))).slice(0, 8).map(claim => claim.id),
        })) }
        for (let attempt = 0; attempt < 2; attempt++) {
          const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
            if (await engine.countChatTokens(request) + request.max_tokens! > 8192) throw new Error('Slides layout plan exceeds the 8192-token context')
            return engine.chat(request)
          } })
          ctx.signal.throwIfAborted()
          const value = response.json as LayoutPlan
          if (response.finishReason === 'length' || !value || !Number.isInteger(value.sections) || value.sections < 1 || value.sections > contentSlideTarget || !Array.isArray(value.layouts)
            || value.layouts.length !== contentSlideTarget || value.layouts.some(slide => !slide || !Object.hasOwn(layoutSpecs, slide.layout) || ['Title', 'Recap', 'Sources', 'Closing'].includes(slide.layout)
              || !Array.isArray(slide.claimIds) || !slide.claimIds.length || slide.claimIds.length > 12 || slide.claimIds.some(id => !claims.some(claim => claim.id === id)))) {
            if (attempt === 1) return Buffer.from(JSON.stringify(fallback))
            request = { ...request, messages: [{ role: 'user', content: `${request.messages[0].content}\n\nThe previous response was an invalid layout plan. Return a JSON object with sections between 1 and ${contentSlideTarget}, and exactly ${contentSlideTarget} content layouts from the allowed names.` }] }
            continue
          }
          const plan = availableLayoutPlan(value, input.slideCount, codePassages.length > 0, claims)
          const issues = layoutPlanIssues(plan, input.slideCount)
          if (!issues.length || attempt === 1) return Buffer.from(JSON.stringify(attempt === 1 ? repairLayoutPlan(plan, input.slideCount) : plan))
          request = { ...request, messages: [{ role: 'user', content: `${request.messages[0].content}\n\nThe previous layout plan broke these rules: ${issues.join(' ')}\nPrevious plan: ${JSON.stringify(plan)}\nReturn a new plan that satisfies these rules before any slide is filled.` }] }
        }
        return Buffer.from(JSON.stringify(fallback))
      })
      const plan = JSON.parse(await readFile(planPath, 'utf8')) as LayoutPlan
      for (let index = 0; index < contentSlideTarget + 2; index++) {
        ctx.signal.throwIfAborted()
        const kind = index === 0 ? 'title' : index === contentSlideTarget + 1 ? 'recap' : 'content'
        const layout = kind === 'title' ? 'Title' : kind === 'recap' ? 'Recap' : plan.layouts[index - 1].layout
        // Each slide has a bounded evidence batch, keeping 20-slide decks inside the local context.
        const assigned = kind === 'content'
          ? plan.layouts[index - 1].claimIds.flatMap(id => claims.find(claim => claim.id === id) ?? [])
          : claims.filter((_claim, i) => i % Math.max(1, Math.ceil(claims.length / 8)) === 0).slice(0, 8)
        const evidence = assigned.length ? assigned : claims.slice(0, 8)
        const request: LlamaChatRequest = {
          messages: [{ role: 'user', content: [
            `Write one slide for a deck targeting about ${input.slideCount} slides (a target, not a limit). Slide kind: ${kind}.`,
            `Slide layout: ${layout}. ${layoutSpecs[layout].use} Fill fields for this layout with cited text objects.`,
            ...(layout === 'Code' ? [`Select a passageId and ranges of printed line numbers; never supply code text. Speaker notes: first explain the code in general, then supply as many range explanations as needed in fields.explanations. Each explanation must cite the Source's text about the code, not code itself.\nCode listings:\n${JSON.stringify(codePassages.slice(0, 8))}`] : []),
            `Target content slides: ${contentSlideTarget} (a target, not a limit), in addition to one title slide and one recap. Sources and Closing are added by the app and do not count towards the target.${kind === 'content' ? ` Write content slide ${index} of ${contentSlideTarget}.` : ''}`,
            'Use only the supplied claims. Titles are short topic labels, not claims or spoken connective text, and need no citations: leave their claimIds empty. Every factual bullet, sub-bullet and talking point must list its claimIds. Connective text must contain no facts and no claimIds. Never use outside knowledge.',
            'Every bullet and sub-bullet is factual and must cite claimIds. Only spoken transitions in speaker notes may be connective.',
            'Claim ids belong only in claimIds arrays. Never put ids such as (c9), [c9] or c9 in titles, bullets, sub-bullets or speaker notes; the app adds citation markers.',
            'Each slide title, including the deck title and recap title, is a topic heading of at most 9 words and two lines at at-text-title. The opening Title uses at-text-hero and also fits two lines. Never write greetings or welcomes in titles. Rewrite any longer title as a short, neutral topic label.',
            'Use one idea per slide, short bullets, at most five bullets by default and no sub-bullets. Slide instructions may loosen this to about eight bullets with one sub-level. Overflow goes onto another slide; never shrink text.',
            'Use a title slide with no bullets, content slides, and a recap of 3–4 key points. Sources are added by the app. Supply 2–4 speaker talking points per slide; their cited quotes are added by the app.',
            `Focus: ${input.focus ?? ''}`, `Slide instructions: ${input.slideInstructions ?? ''}`,
            `Claims:\n${JSON.stringify(evidence.map(({ id, claim }) => ({ id, claim })))}`,
          ].join('\n\n') }],
          temperature: 0.7, max_tokens: 2048,
          response_format: { type: 'json_schema', json_schema: { name: 'slides_script', strict: true, schema: slideSchema(kind, layout) } },
        }
        const path = await ctx.piece(`slide-${index}.json`, async () => {
          const fill = async (fillRequest: LlamaChatRequest) => {
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              const tokens = await engine.countChatTokens(fillRequest)
              ctx.signal.throwIfAborted()
              if (tokens + fillRequest.max_tokens! > 8192) throw new Error('Slides script batch exceeds the 8192-token context')
              return engine.chat(fillRequest)
            } })
            ctx.signal.throwIfAborted()
            if (response.finishReason === 'length') throw new Error('Slides script response was truncated')
            return parseSlide(response.json, kind, layout)
          }
          let draft = await fill(request)
          const originalTitle = draft.title.text
          const invalidParts = (draft: DraftSlide) => [
            ...invalidFieldPaths(layout, draft.title.text, draft.fields, evidence),
            ...(isPlaceholderText(draft.title.text) ? ['title'] : []),
            ...(draft.title.text.split(/\s+/).length > 9 ? ['title (at most 9 words)'] : []),
            ...draft.bullets.flatMap((bullet, i) => [
              ...(isPlaceholderText(bullet.text) || sameSlideWords(bullet.text, draft.title.text) ? [`bullets.${i}`] : []),
              ...bullet.subBullets.flatMap((sub, j) => isPlaceholderText(sub.text) || sameSlideWords(sub.text, draft.title.text) ? [`bullets.${i}.subBullets.${j}`] : []),
            ]),
          ]
          const invalid = invalidParts(draft)
          if (invalid.length) draft = await fill({ ...request, messages: [{ role: 'user', content: `${request.messages[0].content}\n\nInvalid layout fill: ${invalid.join(', ')}. Rewrite once. Every heading, label and field must name its own content, never meta text or a repeat of the slide title.` }] })
          draft.title = { ...draft.title, text: draft.title.text.split(/\s+/).length > 9 ? shorterSlideTitle(originalTitle) : draft.title.text, claimIds: [] }
          if (layout !== 'Code' && draft.fields && Object.keys(draft.fields).length) draft.fields = deduplicateFields(layout, draft.fields)
          const seenContent: string[] = []
          const duplicates: string[] = []
          draft.bullets.forEach((bullet, i) => [bullet, ...bullet.subBullets].forEach((part, j) => {
            if (seenContent.some(previous => repeatsContentWords(previous, part.text))) duplicates.push(j ? `bullets.${i}.subBullets.${j - 1}` : `bullets.${i}`)
            else seenContent.push(part.text)
          }))
          const shorten = async (text: DraftText, limit: number): Promise<DraftText> => {
            if (text.text.split(/\s+/).length <= limit) return text
            const shorterRequest: LlamaChatRequest = {
              messages: [{ role: 'user', content: `Rewrite this text in at most ${limit} words, using only its cited evidence. Preserve the claim.\nText:\n${text.text}\nQuotes:\n${JSON.stringify(text.claimIds.flatMap(id => claims.find(claim => claim.id === id)?.quote ?? []))}` }],
              temperature: 0, max_tokens: 512,
              response_format: { type: 'json_schema', json_schema: { name: 'slides_shorter', strict: true, schema: {
                type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1 } },
              } } },
            }
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              if (await engine.countChatTokens(shorterRequest) + 512 > 8192) throw new Error('Slides shortening exceeds the 8192-token context')
              return engine.chat(shorterRequest)
            } })
            ctx.signal.throwIfAborted()
            const value = response.json as { text?: unknown }
            if (response.finishReason === 'length' || typeof value?.text !== 'string') return text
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
          // A failed retry removes only invalid parts; the ordinary layout fallback uses the remainder.
          draft.rejectedPaths = [...invalidParts(draft), ...duplicates]
          return Buffer.from(JSON.stringify(draft))
        })
        const draft = parseSlide(JSON.parse(await readFile(path, 'utf8')), kind, layout)
        let sequence = 0
        const rejectedIds: string[] = []
        const unit = (text: DraftText, path = ''): Unit => {
          const id = `slide-${index}-span-${sequence++}`
          if (draft.rejectedPaths?.includes(path)) rejectedIds.push(id)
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
            fieldUnits.push({ path, limit, unit: unit({ ...text, claimIds, text: layout === 'Quote' || !text.text.trim() ? text.text : cleanSlideText(text.text), kind: heading ? 'heading' : layout === 'Question' && !claimIds.length ? 'connective' : 'factual' }, path) })
          }
        }
        slides.push({ kind, layout, fields: draft.fields, fieldUnits, rejectedIds, title: unit({ ...draft.title, kind: 'heading', claimIds: [] }, 'title'),
          bullets: draft.bullets.map((bullet, i) => ({ unit: factual(bullet, `bullets.${i}`), subBullets: bullet.subBullets.map((sub, j) => factual(sub, `bullets.${i}.subBullets.${j}`)) })), talkingPoints: draft.talkingPoints.map(text => unit(text)) })
        ctx.reportProgress((index + 1) / (contentSlideTarget + 2), 'Writing the script')
      }
      return { json: { groundingEnabled, slides } }
    },
  }, {
    name: 'grounding', step: 'Checking claims',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { slides, groundingEnabled = true } = JSON.parse(await readFile(ctx.outputPaths[1], 'utf8')) as { slides: ScriptSlide[]; groundingEnabled?: boolean }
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
            const result = await checkArtifactUnits(deps.engine, {
              ...ctx, reportProgress: fraction => ctx.reportProgress((index + (unitIndex + fraction) / draft.length) / slides.length, 'Checking claims'),
            }, [unit], { artifactName: 'Slides', step: 'Checking claims', enabled: groundingEnabled,
              ...(slide.layout === 'Quote' && slide.fieldUnits.some(field => field.unit.id === unit.id) ? {} : { cleanText: cleanSlideText }) })
            for (const checked of [...result.units]) {
              if (isPlaceholderText(checked.text)) rejectCheckedUnit(result, checked.id, 'Repair returned placeholder text.')
              else if (group && seen.get(group)?.some(previous => repeatsSlideFact(itemIdentity(checked), itemIdentity(previous)))) rejectCheckedUnit(result, checked.id, 'Repair repeats a claim or words within the slide.')
              else if (limit && checked.text.split(/\s+/).length > limit) rejectCheckedUnit(result, checked.id, `Repair exceeds the ${limit}-word limit.`)
              else if (slide.layout === 'Big number' && slide.fieldUnits.some(field => field.path === 'fields.figure' && field.unit.id === checked.id) && !isPrintedNumber(checked)) rejectCheckedUnit(result, checked.id, 'Repair is not a printed number.')
            }
            if ((slide.kind === 'recap' || slide.layout === 'Statement' || slide.layout === 'Question') && unit.kind !== 'heading') {
              for (const checked of [...result.units]) {
                if ([...stated.values()].some(previous => previous.text === checked.text)) continue
                const request: LlamaChatRequest = {
                  messages: [{ role: 'user', content: `Does this text restate only the previously stated points, adding no new facts? A question or transition may contain no facts.\nText: ${checked.text}\nPreviously stated points:\n${JSON.stringify([...stated.values()].map(unit => unit.text))}` }],
                  temperature: 0, max_tokens: 128, response_format: { type: 'json_schema', json_schema: { name: 'slides_restatement_verdict', strict: true, schema: {
                    type: 'object', additionalProperties: false, required: ['supported'], properties: { supported: { type: 'boolean' } },
                  } } },
                }
                const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
                  if (await engine.countChatTokens(request) + 128 > 8192) throw new Error('Slides restatement check exceeds the 8192-token context')
                  return engine.chat(request)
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
        const base: DeckSlide = { layout: 'Bullets', title, bullets, citations, notes: '', fieldCitationMarkers }
        const fieldBullets: DeckBullet[] = []
        const values = slide.layout !== 'Code' && slide.fields && Object.keys(slide.fields).length ? mapFields(slide.layout, slide.fields, (_text, path) => {
          const entry = slide.fieldUnits.find(field => field.path === path)
          const checked = entry && kept.get(entry.unit.id)
          if (!checked || isPlaceholderText(checked.text) || sameSlideWords(checked.text, title)) return undefined
          const markers = cite(checked, citations)
          fieldCitationMarkers[path.replace(/^fields\./, '')] = markers
          if (checked.kind === 'factual') {
            const owner = path.match(/^fields\.(?:sides|columns|cards)\.\d+\./)?.[0]
            const heading = owner ? slide.fieldUnits.find(field => field.path === `${owner}heading`) : undefined
            const context = heading ? kept.get(heading.unit.id) : undefined
            const prefix = context?.text ?? (path.startsWith('fields.pros.') ? 'Pros' : path.startsWith('fields.cons.') ? 'Cons' : undefined)
            fieldBullets.push({ id: checked.id, spanId: checked.id, text: prefix ? `${prefix}: ${checked.text}` : checked.text, subBullets: [],
              citationMarkers: [...new Set([...(context ? fieldCitationMarkers[`${owner}heading`.replace(/^fields\./, '')] ?? [] : []), ...markers])] })
          }
          return checked.text
        }) : {}
        const fields = slide.kind === 'title' ? checkedFields('Title', values, fieldCitationMarkers) ?? {} : checkedFields(slide.layout, values, fieldCitationMarkers)
        let checkedSlide = fields ? withFields(base, slide.layout, fields) : fallbackSlide(base, slide.layout, [...fieldBullets, ...bullets], values)
        if (groundingEnabled && fields && (slide.layout === 'Comparison' || slide.layout === 'Pros and cons')) {
          const path = await ctx.piece(`slide-${index}-layout-meaning.json`, async () => {
            const request: LlamaChatRequest = {
              messages: [{ role: 'user', content: [
                `Check whether the ${slide.layout} layout fits these checked facts. Use only the supplied evidence.`,
                'Pros and cons requires actual benefits and drawbacks of the same subject. A neutral method or data description is not a drawback. Comparison requires matched alternatives on a shared subject and measure; unrelated results from different papers are not matched alternatives. Headings must name the content they label.',
                `Title: ${title}\nFields: ${JSON.stringify(fields)}\nEvidence: ${JSON.stringify([...new Set(slide.fieldUnits.flatMap(({ unit }) => unit.citations.map(citation => JSON.stringify({ sourceId: citation.sourceId, quote: citation.quote }))))])}`,
              ].join('\n\n') }], temperature: 0, max_tokens: 256,
              response_format: { type: 'json_schema', json_schema: { name: 'slides_layout_verdict', strict: true, schema: {
                type: 'object', additionalProperties: false, required: ['supported', 'reason'], properties: { supported: { type: 'boolean' }, reason: { type: 'string' } },
              } } },
            }
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              if (await engine.countChatTokens(request) + 256 > 8192) return { json: { supported: false, reason: 'Layout evidence exceeds the context limit.' } }
              return engine.chat(request)
            } })
            ctx.signal.throwIfAborted()
            const verdict = response.json as { supported?: unknown; reason?: unknown } | undefined
            return Buffer.from(JSON.stringify({ supported: verdict?.supported === true, reason: typeof verdict?.reason === 'string' ? verdict.reason : 'The layout relation could not be verified.' }))
          })
          const verdict = JSON.parse(await readFile(path, 'utf8')) as { supported: boolean; reason: string }
          const relation: Unit = { id: `slide-${index}-layout`, kind: 'factual', text: slide.layout === 'Pros and cons'
            ? 'These claims describe benefits and drawbacks of the same subject.' : 'These claims compare matched alternatives on a shared subject and measure.',
          citations: slide.fieldUnits.flatMap(({ unit }) => unit.citations) }
          report.units.push({ original: relation, attempts: [{ text: relation.text, checks: [{ check: 'semantic', passed: verdict.supported,
            verdict: verdict.supported ? 'supported' : 'unsupported', reason: verdict.reason }] }], repairs: [], outcome: verdict.supported ? 'shipped' : 'cut' })
          if (!verdict.supported) {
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
        if (checkedSlide?.layout === 'Section divider') checkedSlide.sectionNumber = index
        if (checkedSlide?.layout === 'Quote') {
          const sourceId = slide.fieldUnits.find(field => field.path === 'fields.quote')!.unit.citations[0]?.sourceId
          if (!sourceId) continue
          const details = createBibliography(deps.database).details(sourceId).fields
          const authors = details.authors.map(author => [author.given, author.family].filter(Boolean).join(' ')).join(', ')
          checkedSlide.credit = [[authors, details.year].filter(Boolean).join(', '), deps.database.get('SELECT title FROM sources WHERE id = ?', sourceId)?.title].filter(Boolean).join(' · ')
        }
        if (!checkedSlide) continue
        const built = checkedSlide.layout === 'Bullets' ? splitContentSlide(checkedSlide, bulletLimit)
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
      const onDuplicate = groundingEnabled ? (id: string) => {
        const entry = report.units.find(unit => unit.original.id === id)
        if (!entry || entry.outcome === 'cut') return
        entry.outcome = 'cut'
        entry.attempts.at(-1)?.checks.push({ check: 'deterministic', passed: false, issues: ['Repeated claim after combining overflow continuations.'] })
        report.cuts.push(id)
        report.passedAfterRepair = report.passedAfterRepair.filter(value => value !== id)
      } : undefined
      deckSlides.splice(1, deckSlides.length - 2, ...arrangeSlideGroups(contentGroups, bulletLimit, onDuplicate).flat())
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
    name: 'save', step: 'Saving the deck',
    run: async ctx => {
      ctx.signal.throwIfAborted()
      const { deck, report } = JSON.parse(await readFile(ctx.outputPaths[2], 'utf8')) as { deck: Deck; report: VerificationReport }
      return { json: deps.artifacts.saveSlides({ jobId: ctx.jobId, notebookId: ctx.notebookId, settings: ctx.input as SlidesInput, deck, report }) }
    },
  }] }
}
