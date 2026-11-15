import { readFile } from 'node:fs/promises'
import type { JobType } from './jobs'
import type { AppDatabase } from './database'
import type { Engine } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'
import type { Artifacts } from './artifacts'
import type { SlidesInput } from '../shared/slides'
import type { Deck, DeckBullet, DeckSlide } from '../shared/deck'
import type { GroundingResult, Unit, VerificationReport } from './grounding'
import { HEADING_TEXT_PATTERN, headingIssues } from './grounding'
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
  title: DraftText
  bullets: (DraftText & { subBullets: DraftText[] })[]
  talkingPoints: DraftText[]
}
interface ScriptSlide {
  kind: 'title' | 'content' | 'recap'
  title: Unit
  bullets: { unit: Unit; subBullets: Unit[] }[]
  talkingPoints: Unit[]
}

function splitContentSlide(slide: DeckSlide, bulletLimit: 5 | 8): DeckSlide[] {
  const bullets = slide.bullets.flatMap(bullet => {
    if (bulletLimit === 5) return [{ ...bullet, subBullets: [] }, ...bullet.subBullets.map(sub => ({ ...sub, subBullets: [] }))]
    return [{ ...bullet, subBullets: bullet.subBullets.slice(0, bulletLimit - 1) },
      ...bullet.subBullets.slice(bulletLimit - 1).map(sub => ({ ...sub, subBullets: [] }))]
  })
  const chunks: DeckBullet[][] = [[]]
  let count = 0
  for (const bullet of bullets) {
    const size = 1 + bullet.subBullets.length
    if (count + size > bulletLimit) { chunks.push([]); count = 0 }
    chunks.at(-1)!.push(bullet)
    count += size
  }
  return chunks.filter(chunk => chunk.length).map(bullets => ({ ...slide, bullets }))
}

const textSchema = { type: 'object', additionalProperties: false, required: ['kind', 'text', 'claimIds'], properties: {
  kind: { type: 'string', enum: ['factual', 'connective'] }, text: { type: 'string', minLength: 1 },
  claimIds: { type: 'array', items: { type: 'string' } },
} }
const factualSchema = { ...textSchema, properties: { ...textSchema.properties, kind: { type: 'string', enum: ['factual'] } } }
function slideSchema(kind: ScriptSlide['kind']) {
  return { type: 'object', additionalProperties: false, required: ['title', 'bullets', 'talkingPoints'], properties: {
    title: { ...textSchema, properties: { ...textSchema.properties, kind: { type: 'string', enum: ['heading'] },
      text: { ...textSchema.properties.text, pattern: HEADING_TEXT_PATTERN, description: 'A topic heading of at most 10 words, with no greetings.' },
    } },
    bullets: { type: 'array', minItems: kind === 'title' ? 0 : kind === 'recap' ? 3 : 1, maxItems: kind === 'title' ? 0 : kind === 'recap' ? 4 : 8,
      items: { ...factualSchema, required: [...factualSchema.required, 'subBullets'], properties: { ...factualSchema.properties,
        subBullets: { type: 'array', maxItems: kind === 'content' ? 7 : 0, items: factualSchema },
      } } },
    talkingPoints: { type: 'array', minItems: 2, maxItems: 4, items: textSchema },
  } }
}
function cleanSlideText(text: string): string {
  const cleaned = text.replace(/\(\s*c\d+(?:\s*[,;]\s*c\d+)*\s*\)|\[\s*c\d+(?:\s*[,;]\s*c\d+)*\s*\]/gi, ' ')
    .replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim()
  if (/\bc\d+\b/i.test(cleaned)) throw new Error('Slides text contains a claim-id marker')
  if (!cleaned) throw new Error('Slides script returned an invalid slide')
  return cleaned
}

function parseSlide(value: unknown, kind: ScriptSlide['kind']): DraftSlide {
  const validText = (text: unknown, heading = false): text is DraftText => {
    if (!text || typeof text !== 'object') return false
    const unit = text as Partial<DraftText>
    return (unit.kind === 'factual' || unit.kind === 'connective' || heading && unit.kind === 'heading') && typeof unit.text === 'string' && !!unit.text.trim()
      && Array.isArray(unit.claimIds) && unit.claimIds.every(id => typeof id === 'string')
  }
  const slide = value as DraftSlide | null
  if (!slide || !validText(slide.title, true) || !Array.isArray(slide.bullets)
    || slide.bullets.some(bullet => !validText(bullet) || !Array.isArray(bullet.subBullets) || bullet.subBullets.some(sub => !validText(sub)))
    || !Array.isArray(slide.talkingPoints) || slide.talkingPoints.length < 2 || slide.talkingPoints.length > 4 || slide.talkingPoints.some(point => !validText(point))
    || (kind === 'title' && slide.bullets.length !== 0) || (kind === 'content' && !slide.bullets.length)
    || (kind === 'recap' && (slide.bullets.length < 3 || slide.bullets.length > 4 || slide.bullets.some(bullet => bullet.subBullets.length)))) {
    throw new Error('Slides script returned an invalid slide')
  }
  const clean = (unit: DraftText): DraftText => ({ ...unit, text: cleanSlideText(unit.text) })
  const cleaned = { ...slide, title: clean(slide.title),
    bullets: slide.bullets.map(bullet => ({ ...clean(bullet), subBullets: bullet.subBullets.map(clean) })),
    talkingPoints: slide.talkingPoints.map(clean) }
  if (headingIssues(cleaned.title.text).length) throw new Error('Slides script returned an invalid slide')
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
      const contentSlideTarget = input.slideCount - 3
      for (let index = 0; index < contentSlideTarget + 2; index++) {
        ctx.signal.throwIfAborted()
        const kind = index === 0 ? 'title' : index === contentSlideTarget + 1 ? 'recap' : 'content'
        // Each slide has a bounded evidence batch, keeping 20-slide decks inside the local context.
        const assigned = kind === 'content'
          ? claims.slice(Math.floor((index - 1) * claims.length / contentSlideTarget), Math.floor(index * claims.length / contentSlideTarget))
          : claims.filter((_claim, i) => i % Math.max(1, Math.ceil(claims.length / 8)) === 0).slice(0, 8)
        const evidence = assigned.length ? assigned : claims.slice(0, 8)
        const request: LlamaChatRequest = {
          messages: [{ role: 'user', content: [
            `Write one slide for a deck targeting about ${input.slideCount} slides (a target, not a limit). Slide kind: ${kind}.`,
            `Target content slides: ${contentSlideTarget} (a target, not a limit), in addition to one title slide, one recap and the app's closing Sources slide.${kind === 'content' ? ` Write content slide ${index} of ${contentSlideTarget}.` : ''}`,
            'Use only the supplied claims. Titles are heading Units: short topic labels, not spoken connective text. Any factual assertion in a heading must list its claimIds. Every factual bullet, sub-bullet and talking point must list its claimIds. Connective text must contain no facts and no claimIds. Never use outside knowledge.',
            'Every bullet and sub-bullet is factual and must cite claimIds. Only spoken transitions in speaker notes may be connective.',
            'Claim ids belong only in claimIds arrays. Never put ids such as (c9), [c9] or c9 in titles, bullets, sub-bullets or speaker notes; the app adds citation markers.',
            'Each slide title, including the deck title and recap title, is a topic heading of at most 10 words. Never write greetings or welcomes in titles. Rewrite any longer title as a short, neutral topic label.',
            'Use one idea per slide, short bullets, at most five bullets by default and no sub-bullets. Slide instructions may loosen this to about eight bullets with one sub-level. Overflow goes onto another slide; never shrink text.',
            'Use a title slide with no bullets, content slides, and a recap of 3–4 key points. Sources are added by the app. Supply 2–4 speaker talking points per slide; their cited quotes are added by the app.',
            `Focus: ${input.focus ?? ''}`, `Slide instructions: ${input.slideInstructions ?? ''}`,
            `Claims:\n${JSON.stringify(evidence.map(({ id, claim }) => ({ id, claim })))}`,
          ].join('\n\n') }],
          temperature: 0.7, max_tokens: 2048,
          response_format: { type: 'json_schema', json_schema: { name: 'slides_script', strict: true, schema: slideSchema(kind) } },
        }
        const path = await ctx.piece(`slide-${index}.json`, async () => {
          const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
            const tokens = await engine.countChatTokens(request)
            ctx.signal.throwIfAborted()
            if (tokens + request.max_tokens! > 8192) throw new Error('Slides script batch exceeds the 8192-token context')
            return engine.chat(request)
          } })
          ctx.signal.throwIfAborted()
          if (response.finishReason === 'length') throw new Error('Slides script response was truncated')
          return Buffer.from(JSON.stringify(parseSlide(response.json, kind)))
        })
        const draft = parseSlide(JSON.parse(await readFile(path, 'utf8')), kind)
        let sequence = 0
        const unit = (text: DraftText): Unit => ({ id: `slide-${index}-span-${sequence++}`, kind: text.kind, text: text.text,
          citations: text.claimIds.flatMap(id => {
            const claim = claims.find(claim => claim.id === id)
            return claim ? [{ sourceId: claim.sourceId, ...(claim.figureId ? { figureId: claim.figureId } : {}),
              passage: { page: claim.location.number, text: claim.passageText }, quote: claim.quote }] : []
          }) })
        const titleEvidence = [...draft.title.claimIds, ...draft.bullets.flatMap(bullet => [...bullet.claimIds, ...bullet.subBullets.flatMap(sub => sub.claimIds)])]
        if (kind !== 'content') titleEvidence.push(...evidence.map(claim => claim.id))
        const factual = (text: DraftText) => unit({ ...text, kind: 'factual' })
        slides.push({ kind, title: unit({ ...draft.title, kind: 'heading', claimIds: [...new Set(titleEvidence)] }),
          bullets: draft.bullets.map(bullet => ({ unit: factual(bullet), subBullets: bullet.subBullets.map(factual) })), talkingPoints: draft.talkingPoints.map(unit) })
        ctx.reportProgress((index + 1) / (contentSlideTarget + 2), 'Writing the script')
      }
      return { json: { groundingEnabled, slides } }
    },
  }, {
    name: 'grounding', step: 'Checking claims',
    run: async ctx => {
      const input = ctx.input as SlidesInput
      const { slides, groundingEnabled = true } = JSON.parse(await readFile(ctx.outputPaths[1], 'utf8')) as { slides: ScriptSlide[]; groundingEnabled?: boolean }
      const bulletLimit = input.slideInstructions?.trim() ? 8 : 5
      const report: VerificationReport = { checked: groundingEnabled, units: [], cuts: [], passedAfterRepair: [] }
      const deckSlides: DeckSlide[] = []
      const checkedUnits = new Map<string, Unit>()
      const pendingNotes: { slides: DeckSlide[]; points: Unit[] }[] = []
      const marker = (sourceId: string) => String(input.sourceIds.indexOf(sourceId) + 1)
      const cite = (unit: Unit, citations: DeckSlide['citations']) => {
        for (const citation of unit.citations) citations.push({ marker: marker(citation.sourceId), sourceId: citation.sourceId,
          label: deps.database.get('SELECT title FROM sources WHERE id = ?', citation.sourceId)?.title as string,
          spanId: unit.id, citation })
        return [...new Set(unit.citations.map(citation => marker(citation.sourceId)))]
      }
      for (const [index, slide] of slides.entries()) {
        const draft = [slide.title, ...slide.bullets.flatMap(bullet => [bullet.unit, ...bullet.subBullets]), ...slide.talkingPoints]
        const kept = new Map<string, Unit>()
        // Repeating a checked fact in recap and speaker notes is intentional. Check each span independently.
        for (const [unitIndex, unit] of draft.entries()) {
          const path = await ctx.piece(`${unit.id}.json`, async () => {
            const result = await checkArtifactUnits(deps.engine, {
              ...ctx, reportProgress: fraction => ctx.reportProgress((index + (unitIndex + fraction) / draft.length) / slides.length, 'Checking claims'),
            }, [unit], { artifactName: 'Slides', step: 'Checking claims', cleanText: cleanSlideText, enabled: groundingEnabled })
            return Buffer.from(JSON.stringify(result))
          })
          const result = JSON.parse(await readFile(path, 'utf8')) as GroundingResult
          ctx.signal.throwIfAborted()
          ctx.reportProgress((index + (unitIndex + 1) / draft.length) / slides.length, 'Checking claims')
          for (const checked of result.units) { kept.set(checked.id, checked); checkedUnits.set(checked.id, checked) }
          report.units.push(...result.report.units)
          report.cuts.push(...result.report.cuts)
          report.passedAfterRepair.push(...result.report.passedAfterRepair)
        }
        let title = kept.get(slide.title.id)?.text
        if (!title) {
          if (slide.kind === 'content') continue
          title = slide.kind === 'title'
            ? deps.database.get('SELECT title FROM notebooks WHERE id = ?', ctx.notebookId)?.title as string
            : 'Key points'
        }
        const citations: DeckSlide['citations'] = []
        const bullets: DeckBullet[] = slide.bullets.flatMap(bullet => {
          const checked = kept.get(bullet.unit.id)
          return checked ? [{ id: checked.id, spanId: checked.id, text: checked.text, citationMarkers: cite(checked, citations),
            subBullets: bullet.subBullets.flatMap(sub => {
              const checked = kept.get(sub.id)
              if (!checked) return []
              return [{ id: checked.id, spanId: checked.id, text: checked.text, citationMarkers: cite(checked, citations) }]
            }) }] : []
        })
        const points = slide.talkingPoints.flatMap(point => kept.has(point.id) ? [kept.get(point.id)!] : [])
        if (kept.has(slide.title.id)) cite(kept.get(slide.title.id)!, citations)
        const layout = slide.kind === 'title' ? 'Title' : slide.kind === 'recap' ? 'Recap' : 'Bullets'
        const checkedSlide: DeckSlide = { layout, title, bullets, citations, notes: '' }
        const built = slide.kind === 'content' ? splitContentSlide(checkedSlide, bulletLimit) : [checkedSlide]
        deckSlides.push(...built)
        pendingNotes.push({ slides: built, points })
      }
      if (!deckSlides.some(slide => slide.bullets.length)) throw new Error('Every claim was cut by the checks. Try more Sources.')
      const recap = deckSlides.find(slide => slide.layout === 'Recap')!
      const contentBullets = deckSlides.filter(slide => slide.layout === 'Bullets').flatMap(slide => slide.bullets)
      for (const bullet of contentBullets) {
        if (recap.bullets.length >= 3) break
        if (recap.bullets.some(existing => existing.text === bullet.text)) continue
        const id = `${bullet.id}-recap`
        const unit = checkedUnits.get(bullet.id)!
        if (unit.kind !== 'factual') continue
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
        const quotes = [...new Set(slide.citations.map(({ marker, citation }) => `[${marker}] “${citation!.quote}” (page ${citation!.passage.page})`))]
        slide.notes = [...notes, '', ...quotes].join('\n')
      }
      const bibliography = createBibliography(deps.database)
      const sourcesSlide: DeckSlide = { layout: 'Sources', title: 'Sources', citations: [], notes: '- Review the cited Sources.\n- Consult the cited passages.',
        bullets: input.sourceIds.map(sourceId => {
          const source = deps.database.get('SELECT title, type FROM sources WHERE id = ?', sourceId)!
          const fields = bibliography.details(sourceId).fields
          const label = [source.type === 'note' ? 'Your note' : fields.authors.map(author => [author.given, author.family].filter(Boolean).join(' ')).join(', '),
            fields.year, source.title, fields.venue, fields.volume, fields.issue, fields.pages, fields.doi, fields.url].filter(Boolean).join(' · ')
          return { id: `source-${sourceId}`, spanId: `source-${sourceId}`, text: `[${marker(sourceId)}] ${label}`, subBullets: [] }
        }) }
      deckSlides.push(...splitContentSlide(sourcesSlide, bulletLimit))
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
