import type { AppDatabase } from './database'
import type { Unit } from './grounding'
import type { DraftText } from './slides-layouts'
import type { DeckSlide } from '../shared/deck'
import { fitCodeListing } from '../shared/code'

export interface CodePassage { id: string; sourceId: string; title: string; page: number; text: string; language: string; lineNumbers: (number | null)[] }
export interface CodeFields { passageId: string; ranges: { start: number; end: number }[]; explanations: { start: number; end: number; explanation: DraftText }[] }
export const codeFieldsSchema = {
  type: 'object', additionalProperties: false, required: ['passageId', 'ranges', 'explanations'], properties: {
    passageId: { type: 'string' }, ranges: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['start', 'end'], properties: { start: { type: 'integer' }, end: { type: 'integer' } } } },
    explanations: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['start', 'end', 'explanation'], properties: {
      start: { type: 'integer' }, end: { type: 'integer' }, explanation: { type: 'object', additionalProperties: false, required: ['kind', 'text', 'claimIds'], properties: {
        kind: { type: 'string', enum: ['factual'] }, text: { type: 'string' }, claimIds: { type: 'array', items: { type: 'string' } },
      } },
    } } },
  },
}
export function readCodePassages(database: AppDatabase, sourceIds: string[]): CodePassage[] {
  return sourceIds.flatMap(sourceId => database.all("SELECT p.id, p.text, p.location_number, p.code_language, p.line_numbers, s.title FROM passages p JOIN sources s ON s.id = p.source_id WHERE p.source_id = ? AND p.kind = 'code' ORDER BY p.rowid", sourceId).flatMap(row => {
    const numbers: unknown = JSON.parse(row.line_numbers as string || 'null')
    if (!Array.isArray(numbers) || numbers.length !== (row.text as string).split(/\r\n|\n|\r/).length || numbers.some(value => value !== null && (!Number.isInteger(value) || value < 0))) return []
    return [{ id: row.id as string, sourceId, title: row.title as string, page: row.location_number as number, text: row.text as string,
      language: row.code_language as string || '', lineNumbers: numbers as (number | null)[] }]
  }))
}

export function sourceCodeSlide(base: DeckSlide, fields: CodeFields, passages: CodePassage[]): { slide: DeckSlide; unit: Unit } | undefined {
  if (!fields || !Array.isArray(fields.ranges) || fields.ranges.some(range => !Number.isInteger(range.start) || !Number.isInteger(range.end) || range.end < range.start)) return undefined
  const passage = passages.find(passage => passage.id === fields.passageId)
  if (!passage) return undefined
  const rows = passage.text.split(/\r\n|\n|\r/)
  const chosen = rows.flatMap((text, index) => {
    const number = passage.lineNumbers[index]
    return !fields.ranges.length || number !== null && fields.ranges.some(range => number >= range.start && number <= range.end) ? [{ text, index, number }] : []
  })
  // Keep whole lines; omit lines wider than the minimum Code size can show.
  const fitting = chosen.filter(row => !fitCodeListing(row.text, 'landscape', 1, 1).overflow)
  const selected: typeof fitting = []
  const render = (selection: typeof fitting) => {
    const text: string[] = []
    const numbers: (number | '…')[] = []
    let previous = -1
    for (const row of selection) {
      if (row.index > previous + 1) { text.push('…'); numbers.push('…') }
      text.push(row.text); numbers.push(row.number ?? '…'); previous = row.index
    }
    if (selection.length && previous < rows.length - 1) { text.push('…'); numbers.push('…') }
    return { code: text.join('\n'), lineNumbers: numbers }
  }
  for (const row of fitting) {
    if (fitCodeListing(render([...selected, row]).code, 'landscape', 1, 1).overflow) break
    selected.push(row)
  }
  if (!selected.length) return undefined
  const excerpt = render(selected)
  const unit: Unit = { id: `${base.title}-${passage.id}-code`, kind: 'factual', text: excerpt.code,
    citations: [{ sourceId: passage.sourceId, passage: { page: passage.page, text: passage.text }, quote: passage.text }] }
  return { slide: { ...base, layout: 'Code', ...excerpt, language: passage.language, credit: `${passage.title} · ${passage.page}` }, unit }
}
