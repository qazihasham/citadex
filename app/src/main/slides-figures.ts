import type { AppDatabase } from './database'
import { createBibliography } from './bibliography'
import { isPlaceholderText, type LayoutPlan } from './slides-layouts'

export function isPlainFigureReason(reason: unknown, identifiers: string[]): reason is string {
  if (typeof reason !== 'string' || isPlaceholderText(reason)) return false
  if (/c\d+|\b(?:claims?|ids?|identifiers?|prompts?|json|schemas?|ledgers?|candidates?|tokens?)\b|(?:claim|figure|source|passage)[_-]?(?:ids?|reason|title|text)|figure catalog(?:ue)?/i.test(reason)) return false
  const words = new Set((reason.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) ?? []))
  return !identifiers.some(id => words.has(id.toLowerCase()))
}

export function readFigureCatalogue(database: AppDatabase, sourceIds: string[]) {
  return sourceIds.flatMap(sourceId => database.all(
    'SELECT id, page, caption FROM source_figures WHERE source_id = ? ORDER BY sort_order, id', sourceId,
  ).map(row => ({ id: String(row.id), sourceId,
    sourceTitle: String(database.get('SELECT title FROM sources WHERE id = ?', sourceId)!.title),
    page: Number(row.page), caption: String(row.caption),
  })))
}

export function chooseSourceFigures(database: AppDatabase, plan: LayoutPlan, figures: ReturnType<typeof readFigureCatalogue>): LayoutPlan {
  return { ...plan, layouts: plan.layouts.map(slide => {
    const figure = figures.find(figure => figure.id === slide.figureId)
    const reason = typeof slide.figureReason === 'string' ? slide.figureReason.replace(/\s+/g, ' ').trim() : ''
    if (!/picture/i.test(slide.layout) || !figure || !isPlainFigureReason(reason, figures.flatMap(figure => [figure.id, figure.sourceId]))) return { ...slide, picture: undefined }
    const fields = createBibliography(database).details(figure.sourceId).fields
    const authors = fields.authors.map(author => author.family || author.given).filter(Boolean)
    const author = authors.length >= 3 ? `${authors[0]} et al.` : authors.join(' & ')
    const attribution = author ? [author, fields.year].filter(Boolean).join(', ') : figure.sourceTitle
    const number = figure.caption.match(/^\s*(?:Figure|Fig\.)\s*(\d+[a-z]?)(?=[\s.:)–—-]|$)/i)?.[1]
    return { ...slide, picture: { kind: 'source-figure' as const, src: `citadex-media://figures/${encodeURIComponent(figure.id)}`,
      alt: figure.caption || figure.sourceTitle, credit: `Figure${number ? ` ${number}` : ''} · ${attribution}`, reason } }
  }) }
}
