import type { DeckBullet, DeckPicture, DeckSlide, SlideLayout } from '../shared/deck'
import type { Unit } from './grounding'
import { sameFactSignals } from './grounding'
import type { LedgerClaim } from './source-ledger'
import { describesFigure, isNumberFigure } from '../shared/numbers'

export interface DraftText { kind: Unit['kind']; text: string; claimIds: string[] }
export interface PlannedSlide { layout: SlideLayout; claimIds: string[]; figureId?: string | null; figureReason?: string; illustrationSubject?: string | null; illustrationSubjects?: string[]; picture?: DeckPicture }
export interface LayoutPlan { sections: number; layouts: PlannedSlide[] }

export function isPlaceholderText(text: string): boolean {
  const value = text.trim()
  return !/[\p{L}\p{N}]/u.test(value)
    || /^(?:(?:there (?:is|are)|the (?:source|paper|passage) (?:has|provides))\s+)?(?:no (?:evidence|data|information|content)\b|none\b|unknown\b|not (?:provided|available|specified|applicable|supplied)\b|(?:i|we) (?:cannot|can't|could not)\b|insufficient (?:evidence|data|information)\b)/i.test(value)
    || /^(?:n\/?a|tbd|todo|placeholder|not\s*(?:provided|available|specified|applicable|supplied)|no (?:data|information|content|results?|findings?)(?: (?:is |was |are |were )?(?:provided|available|supplied|specified|reported))?)[.!…\s]*$/i.test(value)
    || /^(?:\[\s*(?:insert|add|enter)|open the deck\b|(?:insert|add|enter) (?:a |the )?(?:title|heading|label|text|subtitle)\b|(?:your )?(?:title|heading|label|text|subtitle) (?:goes )?here\b)/i.test(value)
}

/** Remove a numbering prefix the model wrote ("Slide 8:", "slide 3 -", "8."); real titles such as "Slide rules in X" stay. */
export function stripSlideNumber(title: string): string {
  const stripped = title.replace(/^\s*(?:slide\s+\d+|\d+)\s*[:.\-–—]\s*(?=\S)/i, '').trim()
  return stripped || title
}

/** The shared checker's rule: 60%+ shared content words, at least 3, the same numbers, and the same fact signals (names, dates, units). */
export function repeatsSlideStatement(left: string, right: string): boolean {
  const stop = new Set('a an the and or of to in on for with by from at as is are was were be been this that these those it its into than then there their which who what when where how also both each while using used use across over per via not no can could may might will would should'.split(' '))
  const words = (text: string) => new Set((text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(word => !stop.has(word) && word.length > 1))
  const numbers = (text: string) => [...new Set(text.match(/\d+(?:\.\d+)?/g) ?? [])].sort().join(',')
  const a = words(left), b = words(right)
  const shared = [...a].filter(word => b.has(word)).length
  return a.size > 0 && b.size > 0 && sameFactSignals(left, right) && shared / Math.min(a.size, b.size) >= 0.6 && shared >= 3 && numbers(left) === numbers(right)
}

export function sameSlideWords(left: string, right: string): boolean {
  const words = (text: string) => (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}%]+/gu) ?? []).filter(word => !['a', 'an', 'the'].includes(word)).sort().join(' ')
  return words(left) === words(right)
}

export function repeatsSlideFact(left: Unit, right: Unit): boolean {
  return repeatsContentWords(left.text, right.text)
}

export function repeatsContentWords(left: string, right: string, threshold = 0.85): boolean {
  if (!sameFactSignals(left, right)) return false
  const stop = new Set('a an the and or of in on at to for from by with as is are was were be been being has have had do does did will would can could should may might must it this that these those each which used uses using across reached reported'.split(' '))
  const words = (text: string) => new Set((text.normalize('NFKC').toLowerCase().replaceAll('%', ' percent ').match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(word => !stop.has(word)).map(word => word.length > 3 ? word.replace(/ies$/, 'y').replace(/(?:ing|ed)$/, '').replace(/([b-df-hj-np-tv-z])\1$/, '$1').replace(/s$/, '') : word))
  const a = words(left), b = words(right)
  const shared = [...a].filter(word => b.has(word)).length
  return sameSlideWords(left, right) || shared >= 2 && shared / Math.min(a.size, b.size) >= threshold
}

/** Compare content wording; dates and numeric labels remain part of a fact's identity. */
export function deduplicateFields(layout: SlideLayout, value: unknown): Record<string, unknown> {
  const seen: { content: string; identity: string }[] = []
  const itemText = (value: unknown): string => {
    if (!value || typeof value !== 'object') return ''
    if ('text' in value && typeof value.text === 'string') return value.text
    return Object.values(value).map(itemText).join(' ')
  }
  function walk(field: Field, value: unknown): unknown {
    if ('items' in field && Array.isArray(value)) {
      const properties = 'properties' in field.items ? field.items.properties : undefined
      const atomic = !properties || ['text', 'value', 'title'].some(key => key in properties)
      return value.filter(item => {
        if (!atomic) return true
        const content = item.text?.text ?? (item.value ? `${item.value.text} ${item.label?.text ?? ''}` : item.title?.text ?? item.text)
        if (typeof content !== 'string') return true
        const identity = properties && ('date' in properties || 'value' in properties) ? itemText(item) : content
        if (seen.some(previous => sameFactSignals(previous.identity, identity) && repeatsContentWords(previous.content, content) || repeatsSlideStatement(previous.identity, identity))) return false
        seen.push({ content, identity })
        return true
      }).map(item => walk(field.items, item))
    }
    if ('properties' in field && value && typeof value === 'object') return Object.fromEntries(Object.entries(field.properties).map(([key, spec]) => [key, walk(spec, (value as Record<string, unknown>)[key])]))
    return value
  }
  return walk(object(layoutSpecs[layout].fields), value) as Record<string, unknown>
}

export function slideContentText(slide: DeckSlide): string[] {
  const collect = (value: unknown): string[] => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(collect)
    : value && typeof value === 'object' ? Object.values(value).flatMap(collect) : []
  // SourcePage is internal to Slides to video; a Slides deck never has it, and its text is the page's own spans.
  if (slide.layout === 'SourcePage') return slide.spans.map(span => span.text)
  if (!slide.layout || ['Bullets', 'Recap', 'Sources', 'Text and picture', 'Picture and text'].includes(slide.layout)) return slide.bullets.flatMap(bullet => [bullet.text, ...bullet.subBullets.map(sub => sub.text)])
  return Object.keys(layoutSpecs[slide.layout].fields).flatMap(key => collect((slide as unknown as Record<string, unknown>)[key]))
}
type Field = { words?: number; heading?: boolean } | { items: Field; min: number; max: number } | { properties: Record<string, Field> }
const line = (words?: number): Field => ({ words })
const heading = (words: number): Field => ({ words, heading: true })
const list = (items: Field, min: number, max: number): Field => ({ items, min, max })
const object = (properties: Record<string, Field>): Field => ({ properties })
const column = object({ heading: heading(4), bullets: list(line(10), 2, 4) })
const side = object({ heading: heading(4), points: list(line(10), 3, 5) })

/** The same description drives the prompt, constrained JSON, validation and limits. */
export const layoutSpecs: Record<SlideLayout, { use: string; fields: Record<string, Field>; fallback?: SlideLayout }> = {
  Title: { use: 'Introduce the topic with a cited factual subtitle, never a connective or an instruction.', fields: { subtitle: line(14) } },
  Agenda: { use: 'Preview 3–6 sections, only at a target of 10 or more slides.', fields: { sections: list(object({ title: heading(6) }), 3, 6) }, fallback: 'Bullets' },
  'Section divider': { use: 'Start a section, only with at least 3 sections.', fields: { sectionTitle: heading(6) } },
  Bullets: { use: 'Explain a set of cited points.', fields: {} },
  'Two columns': { use: 'Group two sets of related points.', fields: { columns: list(column, 2, 2) }, fallback: 'Bullets' },
  Statement: { use: 'Emphasise a previously cited point; no new facts.', fields: { statement: line(16) }, fallback: 'Bullets' },
  Quote: { use: 'Show exact Source words, character for character.', fields: { quote: line(40) } },
  Definition: { use: 'Explain a cited term.', fields: { term: heading(4), definition: line(30) }, fallback: 'Bullets' },
  Question: { use: 'Ask about a previously cited point; no new facts.', fields: { question: line(16) } },
  'Big number': { use: 'Emphasise a short printed number with its unit, sign or ±, never a sentence. Label and context describe the figure in words, never a bare number.', fields: { figure: line(6), label: line(6), context: line(16) }, fallback: 'Statement' },
  'Number row': { use: 'Compare 2–4 cited figures: short numbers with a unit, sign or ±, never a sentence or a topic heading.', fields: { numbers: list(object({ value: line(6), label: line(6) }), 2, 4) }, fallback: 'Bullets' },
  'Text and picture': { use: 'Text beside a picture, when available.', fields: {}, fallback: 'Bullets' },
  'Picture and text': { use: 'Picture before text, when available.', fields: {}, fallback: 'Bullets' },
  'Full picture': { use: 'A full Illustration, when available.', fields: {}, fallback: 'Text and picture' },
  'Picture with caption': { use: 'A Source figure and caption, when available.', fields: { caption: line(16) }, fallback: 'Bullets' },
  'Two pictures': { use: 'Two pictures, when available.', fields: {}, fallback: 'Text and picture' },
  'Picture grid': { use: 'Three or four Illustrations, when available.', fields: {}, fallback: 'Bullets' },
  Comparison: { use: 'Compare matched points on two sides.', fields: { sides: list(side, 2, 2) }, fallback: 'Two columns' },
  'Pros and cons': { use: 'Weigh cited benefits and drawbacks.', fields: { pros: list(line(10), 3, 5), cons: list(line(10), 3, 5) }, fallback: 'Two columns' },
  Steps: { use: 'Explain a cited procedure in order.', fields: { steps: list(line(6), 3, 5) }, fallback: 'Bullets' },
  Timeline: { use: 'Order claims carrying dates, periods or explicit ordered steps. Each date must be printed in its cited evidence; never put a topic label in date.', fields: { points: list(object({ date: line(), text: line(8) }), 3, 6) }, fallback: 'Bullets' },
  Cards: { use: 'Group 3–6 concepts.', fields: { cards: list(object({ heading: heading(4), text: line(12) }), 3, 6) }, fallback: 'Bullets' },
  'Cause and effect': { use: 'Explain a cited cause and 2–3 effects.', fields: { cause: line(10), effects: list(line(10), 2, 3) }, fallback: 'Bullets' },
  Code: { use: 'Explain an exact Code listing from a Source; never write code.', fields: {}, fallback: 'Bullets' },
  Recap: { use: 'Restate 3–4 cited points, 12 words each; no new facts.', fields: {} },
  Sources: { use: 'Bibliographic details supplied by the app.', fields: {} },
  Closing: { use: 'Restate a cited takeaway, no new facts.', fields: { takeaway: line(16) } },
}

export function availableLayoutPlan(plan: LayoutPlan, slideCount: number, hasCode: boolean, claims: LedgerClaim[]): LayoutPlan {
  let fullPictures = 0
  return { ...plan, layouts: plan.layouts.map(slide => {
    let { layout } = slide
    if (slide.picture?.kind === 'source-figure' && (layout === 'Full picture' || layout === 'Picture grid')) layout = 'Picture with caption'
    if (slide.picture && layout === 'Two pictures') layout = 'Text and picture'
    if (layout === 'Full picture') {
      if (slide.claimIds.length || fullPictures >= 1) layout = slide.picture ? 'Text and picture' : 'Bullets'
      else fullPictures++
    }
    while (/picture/i.test(layout) && !slide.picture) layout = layoutSpecs[layout].fallback ?? 'Bullets'
    if (layout === 'Agenda' && slideCount < 10 || layout === 'Section divider' && plan.sections < 3 || layout === 'Code' && !hasCode) layout = 'Bullets'
    if (layout === 'Big number' && !claims.some(claim => slide.claimIds.includes(claim.id) && /\d/.test(claim.claim))) layout = 'Statement'
    if (layout === 'Timeline' && !claims.some(claim => slide.claimIds.includes(claim.id) && hasTimelineEvidence(claim.claim))) layout = 'Bullets'
    return { ...slide, layout }
  }) }
}

export function isPrintedNumber(unit: Unit): boolean {
  return isNumberFigure(unit.text)
    && unit.citations.some(citation => citation.passage.text.includes(unit.text))
}

function invalidNumericField(layout: SlideLayout, path: string, text: string): boolean {
  if (layout === 'Big number') return path === 'figure' ? !isNumberFigure(text) : ['label', 'context'].includes(path) && !describesFigure(text)
  if (layout === 'Number row') return /^numbers\.\d+\.value$/.test(path) ? !isNumberFigure(text) : /^numbers\.\d+\.label$/.test(path) && !describesFigure(text)
  return false
}

export function layoutPlanIssues(plan: LayoutPlan, slideCount: number): string[] {
  const issues = new Set<string>()
  const layouts = plan.layouts.map(slide => slide.layout)
  for (const [i, layout] of layouts.entries()) {
    if (i > 0 && layouts[i - 1] === layout) issues.add('Never use the same layout two slides in a row; overflow continuations count as one slide.')
    if ((layout === 'Statement' || layout === 'Question') && layouts.slice(Math.max(0, i - 5), i).includes(layout)) issues.add(`${layout} may appear at most once per 6 slides.`)
  }
  if (slideCount === 12 && new Set(['Title', ...layouts, 'Recap']).size < 5) issues.add('Use at least 5 layouts in a 12-slide deck, excluding Sources and Closing from the target.')
  return [...issues]
}

/** Choose replacement layouts before asking for their fields; never repair filled text for variety. */
export function repairLayoutPlan(plan: LayoutPlan, slideCount: number): LayoutPlan {
  const layouts = plan.layouts.map(slide => slide.layout)
  const alternatives: SlideLayout[] = ['Bullets', 'Two columns', 'Cards']
  const repeats = (index: number) => index > 0 && layouts[index] === layouts[index - 1]
  for (let i = 0; i < layouts.length; i++) {
    const layout = layouts[i]
    if (!repeats(i) && !((layout === 'Statement' || layout === 'Question') && layouts.slice(Math.max(0, i - 5), i).includes(layout))) continue
    const candidates = [...alternatives.filter(candidate => !layouts.slice(0, i).includes(candidate)), ...alternatives]
    const replacement = candidates.find(candidate => candidate !== layout && (i === 0 || layouts[i - 1] !== candidate))
    if (replacement) layouts[i] = replacement
  }
  if (slideCount === 12) for (let i = layouts.length - 1; i >= 0 && new Set(['Title', ...layouts, 'Recap']).size < 5; i--) {
    if (layouts.filter(layout => layout === layouts[i]).length < 2) continue
    const previous = layouts[i]
    for (const candidate of alternatives.filter(candidate => !layouts.includes(candidate))) {
      layouts[i] = candidate
      if (![i, i + 1, i + 2].some(index => index < layouts.length && repeats(index))) break
      layouts[i] = previous
    }
  }
  return { ...plan, layouts: plan.layouts.map((slide, i) => ({ ...slide, layout: layouts[i], picture: /picture/i.test(layouts[i]) ? slide.picture : undefined })) }
}

/** Move whole logical slides, including their continuations, without changing checked fields. */
export function arrangeSlideGroups(groups: DeckSlide[][]): DeckSlide[][] {
  if (groups.some(group => group[0].layout === 'Agenda' || group[0].layout === 'Section divider')) {
    const agendas = groups.filter(group => group[0].layout === 'Agenda')
    const sections = agendas.flatMap(group => group.flatMap(slide => slide.layout === 'Agenda' ? slide.sections : []))
    const dividers = groups.flatMap((group, index) => group[0].layout === 'Section divider' ? [index] : [])
    const valid = agendas.length === 1 && sections.length >= 3 && dividers.length === sections.length
      && dividers.every(index => index > groups.indexOf(agendas[0]) && groups[index + 1]
        && !['Agenda', 'Section divider'].includes(groups[index + 1][0].layout!))
    const ordered: DeckSlide[][] = []
    let content: DeckSlide[][] = []
    let section = 0
    const flush = () => { ordered.push(...arrangeSlideGroups(content)); content = [] }
    for (const group of groups) {
      const first = group[0]
      if (first.layout === 'Section divider' && !valid) continue
      if (first.layout === 'Agenda' || first.layout === 'Section divider') {
        flush()
        if (first.layout === 'Section divider') {
          const item = sections[section++]
          ordered.push([{ ...first, title: item.title, sectionTitle: item.title, sectionNumber: item.number }])
        } else ordered.push(group)
      } else content.push(group)
    }
    flush()
    return ordered
  }
  const pending = [...groups]
  const ordered: DeckSlide[][] = []
  while (pending.length) {
    const recent = ordered.slice(-5).map(group => group[0].layout)
    const allowed = (group: DeckSlide[]) => group[0].layout !== recent.at(-1)
      && (!['Statement', 'Question'].includes(group[0].layout!) || !recent.includes(group[0].layout))
    const canFinish = (chosen: number) => {
      const counts = new Map<DeckSlide['layout'], number>()
      pending.forEach((group, i) => { if (i !== chosen) counts.set(group[0].layout, (counts.get(group[0].layout) ?? 0) + 1) })
      return [...counts].every(([layout, count]) => count <= pending.length - 1 - count + (layout === pending[chosen][0].layout ? 0 : 1))
    }
    let index = pending.findIndex((group, i) => allowed(group) && canFinish(i))
    if (index < 0) index = pending.findIndex(allowed)
    const next = pending.splice(index < 0 ? 0 : index, 1)[0]
    ordered.push(next)
  }
  return ordered
}

/** Compare checked wording before fallback heading prefixes, within one planned slide only. */
export function deduplicateSlideBullets(slide: DeckSlide, contentText: (id: string) => string | undefined, onDuplicate?: (id: string) => void): DeckBullet[] {
  const seen: { id: string; text: string; bullet: DeckBullet | DeckBullet['subBullets'][number] }[] = []
  const bullets: DeckBullet[] = []
  const existing = (bullet: DeckBullet | DeckBullet['subBullets'][number]) => {
    const id = bullet.spanId ?? bullet.id
    const text = contentText(id) ?? bullet.text
    const match = seen.find(previous => repeatsContentWords(previous.text, text))
    if (match && match.id !== id) onDuplicate?.(id)
    if (!match) seen.push({ id, text, bullet })
    return match?.bullet
  }
  for (const original of slide.bullets) {
    const bullet = { ...original, subBullets: [] as DeckBullet['subBullets'] }
    const match = existing(bullet)
    if (!match) bullets.push(bullet)
    const parent = match ? 'subBullets' in match ? match : undefined : bullet
    for (const sub of original.subBullets) if (!existing(sub)) {
      if (parent) parent.subBullets.push(sub)
      else bullets.push({ ...sub, subBullets: [] })
    }
  }
  return bullets
}

export const draftTextSchema = { type: 'object', additionalProperties: false, required: ['kind', 'text', 'claimIds'], properties: {
  kind: { type: 'string', enum: ['factual', 'heading', 'connective'] }, text: { type: 'string', minLength: 1 }, claimIds: { type: 'array', items: { type: 'string' } },
} }
function schema(field: Field): object {
  if ('items' in field) return { type: 'array', minItems: field.min, maxItems: field.max, items: schema(field.items) }
  if ('properties' in field) return { type: 'object', additionalProperties: false, required: Object.keys(field.properties),
    properties: Object.fromEntries(Object.entries(field.properties).map(([name, value]) => [name, schema(value)])) }
  return { ...draftTextSchema, properties: { ...draftTextSchema.properties, kind: { type: 'string', enum: field.heading ? ['heading'] : ['factual'] } },
    description: `${field.heading ? 'Name this part’s content. ' : 'Cited factual text, never a placeholder or an instruction. '}${field.words ? `At most ${field.words} words.` : ''}` }
}
export function fieldsSchema(layout: SlideLayout): object { return schema(object(layoutSpecs[layout].fields)) }

export function mapFields(layout: SlideLayout, value: unknown, visit: (text: DraftText, path: string, limit?: number, heading?: boolean) => unknown): unknown {
  function walk(field: Field, value: unknown, path: string): unknown {
    if ('items' in field) {
      if (!Array.isArray(value)) throw new Error(`Slides script returned invalid ${layout} fields`)
      return value.map((item, i) => walk(field.items, item, `${path}.${i}`))
    }
    if ('properties' in field) {
      if (!value || typeof value !== 'object') throw new Error(`Slides script returned invalid ${layout} fields`)
      return Object.fromEntries(Object.entries(field.properties).map(([key, spec]) => [key, walk(spec, (value as Record<string, unknown>)[key], `${path}.${key}`)]))
    }
    const text = value as DraftText | undefined
    if (!text || typeof text.text !== 'string' || !Array.isArray(text.claimIds) || text.claimIds.some(id => typeof id !== 'string')) throw new Error(`Slides script returned invalid ${layout} fields`)
    return visit(text, path, field.words, field.heading)
  }
  return walk(object(layoutSpecs[layout].fields), value, 'fields')
}

/** Vocabulary hint for one rewrite; an unrecognised verb is inconclusive. */
export function hasStatementVerb(text: string): boolean {
  const irregular = new Set('wore ran took gave made found led rose fell grew saw held kept left met put set won began became chose drew got knew read said sent spent stood told thought went wrote is are was were be been being has have had can could may might will would should must does do did shown'.split(' '))
  const bases = 'replace excel surpass beat trail lag hold keep utilize utilise wear originate involve monitor highlight define incorporate depict feature employ adopt exhibit achieve obtain attain observe note state outline present list sample select split label annotate aggregate average normalize normalise filter segment window encode fuse merge balance weight tune optimize optimise improve use show predict capture contain include provide reduce increase enable rely perform outperform stabilize stabilise measure combine require depend support remain appear yield offer comprise consist lead help allow make take give produce record reach score rank map link track detect classify estimate assess evaluate compare apply integrate introduce propose collect divide save transform convert enhance lower raise drop fall rise vary differ exceed match lack fail struggle focus cover span analyze analyse examine investigate demonstrate indicate suggest reveal confirm find report describe explain represent serve run train test learn model process extract derive form generate create build design develop deliver identify retain'.split(' ')
  const regular = new Set(bases.flatMap(verb => [verb, `${verb}s`, `${verb}es`, `${verb}d`, ...(verb.endsWith('y') ? [`${verb.slice(0, -1)}ies`] : [])]))
  return (text.toLowerCase().match(/[a-z]+/g) ?? []).some(word => irregular.has(word) || regular.has(word) || word.length > 4 && /ed$/.test(word))
    || /\b\w{3,}s (?:the|a|an|its|their|this|these|each|all|both|more|less|over|up)\b/i.test(text)
}

export function isStatementFieldPath(path: string): boolean {
  return /^fields\.(?:(?:statement|caption|context|cause)$|(?:pros|cons|steps|effects)\.\d+$|(?:columns|sides)\.\d+\.(?:bullets|points)\.\d+$|cards\.\d+\.text$)/.test(path)
}

/** Invalid content is a fill error, independent of the optional claim check. */
const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const temporalText = `(?:[12]\\d{3}(?:s|[-–/]\\d{1,4}(?:[-/]\\d{1,2})?)?|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|${month}\\.? \\d{1,2}(?:,? \\d{4})?|\\d{1,2} ${month}\\.?(?: \\d{4})?|${month}\\.? \\d{4}|\\d+(?:\\.\\d+)? (?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|decades?|centuries)|(?:step|stage|phase|week|day|month|year) \\d+|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)(?: (?:step|stage|phase))?|\\d+(?:st|nd|rd|th) (?:step|stage|phase))`
function hasTimelineEvidence(text: string): boolean { return new RegExp(`\\b${temporalText}\\b`, 'i').test(text) }
function isCitedTimelineDate(text: DraftText, claims: LedgerClaim[]): boolean {
  if (!new RegExp(`^${temporalText}$`, 'i').test(text.text.trim())) return false
  const words = text.text.toLowerCase().trim().replace(/\s+/g, ' ')
  return claims.some(claim => text.claimIds.includes(claim.id)
    && [claim.quote, claim.passageText].some(passage => ` ${passage.toLowerCase().replace(/\s+/g, ' ')} `.includes(words)))
}

export function invalidFieldPaths(layout: SlideLayout, title: string, fields: unknown, claims: LedgerClaim[], afterRewrite = false): string[] {
  const invalid: string[] = []
  const labels: string[] = []
  const labelText = (text: string) => text.trim().toLocaleLowerCase().replace(/\s+/g, ' ')
  const distinct = layout === 'Number row' ? /^fields\.numbers\.\d+\.label$/ : layout === 'Cards' ? /^fields\.cards\.\d+\.heading$/
    : layout === 'Comparison' ? /^fields\.sides\.\d+\.heading$/ : layout === 'Two columns' ? /^fields\.columns\.\d+\.heading$/ : undefined
  if (fields && Object.keys(fields).length && layout !== 'Code') mapFields(layout, fields, (text, path) => {
    if (isPlaceholderText(text.text) || sameSlideWords(text.text, title)) invalid.push(path)
    if (invalidNumericField(layout, path.replace(/^fields\./, ''), text.text)) invalid.push(path)
    if (layout === 'Pros and cons' && /\bno (?:specific |clear |reported )?(?:drawbacks?|benefits?|advantages?|disadvantages?|limitations?)\b|\bnot (?:cited|mentioned|stated|reported)\b/i.test(text.text)) invalid.push(path)
    if (isStatementFieldPath(path)
      && !hasStatementVerb(text.text) && (!afterRewrite || text.text.trim().split(/\s+/).length <= 3)) invalid.push(path)
    if (layout === 'Timeline' && /^fields\.points\.\d+\.date$/.test(path) && !isCitedTimelineDate(text, claims)) invalid.push(path)
    if (distinct?.test(path)) {
      if (labels.some(label => labelText(label) === labelText(text.text))) invalid.push(path)
      labels.push(text.text)
    }
  })
  return invalid
}

/** Remove failed atomic parts before testing whether enough remain for the layout. */
export function checkedFields(layout: SlideLayout, value: unknown, markers?: Record<string, string[]>): Record<string, unknown> | undefined {
  const originalMarkers = { ...markers }
  if (markers) for (const key of Object.keys(markers)) delete markers[key]
  if (layout === 'Big number' && (typeof (value as { figure?: unknown })?.figure !== 'string' || !isNumberFigure((value as { figure: string }).figure))) return undefined
  const paginated = ['Agenda', 'Number row', 'Cards', 'Steps', 'Timeline', 'Picture grid'].includes(layout)
  function prune(field: Field, value: unknown, from = '', to = ''): unknown {
    if ('items' in field) {
      if (!Array.isArray(value)) return undefined
      const items: unknown[] = []
      for (const [i, item] of value.entries()) {
        const checked = prune(field.items, item, `${from}.${i}`, `${to}.${items.length}`)
        if (checked !== undefined) items.push(checked)
      }
      return items.length >= field.min && (paginated || items.length <= field.max) ? items : undefined
    }
    if ('properties' in field) {
      if (!value || typeof value !== 'object') return undefined
      const entries = Object.entries(field.properties).map(([key, spec]) => [key, prune(spec, (value as Record<string, unknown>)[key], from ? `${from}.${key}` : key, to ? `${to}.${key}` : key)] as const)
      return entries.some(([, value]) => value === undefined) ? undefined : Object.fromEntries(entries)
    }
    if (typeof value !== 'string' || isPlaceholderText(value) || invalidNumericField(layout, from, value) || field.words && value.split(/\s+/).length > field.words) return undefined
    if (markers && originalMarkers[from]) markers[to] = originalMarkers[from]
    return value
  }
  return prune(object(layoutSpecs[layout].fields), value) as Record<string, unknown> | undefined
}

export function withFields(base: DeckSlide, layout: SlideLayout, fields: Record<string, unknown>): DeckSlide {
  if (layout === 'Agenda') fields = { ...fields, sections: (fields.sections as { title: string }[]).map((section, i) => ({ ...section, number: i + 1 })) }
  // Required fields were validated against the per-layout shape above.
  return { ...base, layout, bullets: ['Bullets', 'Recap', 'Sources', 'Text and picture', 'Picture and text'].includes(layout) ? base.bullets : [], ...fields,
    picture: /picture/i.test(layout) ? base.picture : undefined } as DeckSlide
}

export function fallbackSlide(base: DeckSlide, layout: SlideLayout, bullets: DeckBullet[], values?: unknown): DeckSlide | undefined {
  if (!bullets.length || layout === 'Quote' || layout === 'Section divider' || layout === 'Question') return undefined
  if (layout === 'Pros and cons' && /\b(?:pros|cons|benefits?|drawbacks?|advantages?|disadvantages?|trade[- ]?offs?|strengths?|weaknesses?|limitations?)\b/i.test(base.title)) base = { ...base, title: 'Findings' }
  if (layout === 'Big number') {
    const context = (values as { context?: unknown } | undefined)?.context
    const statement = typeof context === 'string' && describesFigure(context) && context.split(/\s+/).length <= 16 ? context : bullets.find(bullet => describesFigure(bullet.text) && bullet.text.split(/\s+/).length <= 16)?.text
    return statement ? withFields({ ...base, bullets, fieldCitationMarkers: { statement: bullets.find(bullet => bullet.text === statement)?.citationMarkers ?? [] } }, 'Statement', { statement }) : undefined
  }
  if (layout === 'Comparison') {
    const sides = (values as { sides?: { heading?: string; points?: unknown[] }[] } | undefined)?.sides
    const columns = sides?.map(side => ({ heading: side.heading, bullets: side.points?.filter(point => typeof point === 'string') }))
    const fields = checkedFields('Two columns', { columns })
    if (fields) return withFields({ ...base, bullets }, 'Two columns', fields)
  }
  // Labels and display values may be phrases in their original layout, but
  // cannot become standalone statement bullets when that layout is rejected.
  const statements = bullets.filter(bullet => hasStatementVerb(bullet.text) || bullet.text.trim().split(/\s+/).length > 3)
  return statements.length ? { ...base, layout: 'Bullets', bullets: statements, picture: undefined } : undefined
}
