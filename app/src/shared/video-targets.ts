import type { DeckSlide } from './deck'
import type { VideoCue, VideoSentence } from './video'

export type VideoTarget = { spanId: string; kind: string; text: string; lineRange?: { start: number; end: number } }

/** Reading order and text-only Targets from Layouts.md. Pictures are never cue targets. */
export function videoTargets(slide: DeckSlide, slideIndex: number): VideoTarget[] {
  const targets: VideoTarget[] = []
  const add = (path: string, text: string, id?: string, lineRange?: VideoTarget['lineRange']) => {
    if (!text) return
    slide.spanIds ??= {}
    const spanId = id ?? slide.spanIds[path] ?? `slide-${slideIndex}-${path.replaceAll('.', '-')}`
    slide.spanIds[path] = spanId
    targets.push({ spanId, kind: path.replace(/\.\d+(?:-\d+)?/g, ''), text, ...(lineRange ? { lineRange } : {}) })
  }
  const bullets = () => slide.bullets.forEach((bullet, index) => {
    add(`bullets.${index}`, bullet.text, bullet.spanId ?? bullet.id)
    bullet.subBullets.forEach((sub, subIndex) => add(`bullets.${index}.subBullets.${subIndex}`, sub.text, sub.spanId ?? sub.id))
  })
  switch (slide.layout) {
    case 'Title': case 'Section divider': add('title', slide.title); break
    case 'Agenda': slide.sections.forEach((item, i) => add(`sections.${i}`, item.title)); break
    case 'Statement': add('statement', slide.statement); break
    case 'Quote': add('quote', slide.quote); break
    case 'Definition': add('term', slide.term); add('definition', slide.definition); break
    case 'Question': add('question', slide.question); break
    case 'Big number': add('figure', slide.figure); add('context', slide.context); break
    case 'Number row': slide.numbers.forEach((item, i) => add(`numbers.${i}.value`, item.value)); break
    case 'Two columns': slide.columns.forEach((column, i) => {
      add(`columns.${i}.heading`, column.heading)
      column.bullets.forEach((text, j) => add(`columns.${i}.bullets.${j}`, text))
    }); break
    case 'Comparison': slide.sides.forEach((side, i) => {
      add(`sides.${i}.heading`, side.heading)
      side.points.forEach((text, j) => add(`sides.${i}.points.${j}`, text))
    }); break
    case 'Pros and cons': slide.pros.forEach((text, i) => add(`pros.${i}`, text)); slide.cons.forEach((text, i) => add(`cons.${i}`, text)); break
    case 'Steps': slide.steps.forEach((text, i) => add(`steps.${i}`, text)); break
    case 'Timeline': slide.points.forEach((point, i) => add(`points.${i}`, `${point.date}: ${point.text}`)); break
    case 'Cards': slide.cards.forEach((card, i) => add(`cards.${i}`, `${card.heading}: ${card.text}`)); break
    case 'Cause and effect': add('cause', slide.cause); slide.effects.forEach((text, i) => add(`effects.${i}`, text)); break
    case 'Code': {
      add('code', slide.code)
      for (const match of slide.notes.matchAll(/Lines\s+(\d+)\s*[–—-]\s*(\d+):\s*([^\n]+)/g)) {
        const start = Number(match[1]), end = Number(match[2])
        if (start > end || !slide.lineNumbers.includes(start) || !slide.lineNumbers.includes(end)) continue
        add(`code.${start}-${end}`, match[3], undefined, { start, end })
      }
      break
    }
    case 'Closing': add('takeaway', slide.takeaway); break
    case 'Picture with caption':
      add('title', slide.title)
      add('caption', slide.picture.kind === 'source-figure' ? slide.picture.credit : slide.caption ?? '')
      break
    // A Source page's Targets are its real text lines, by the ids the page already has. An image-only page has none, so nothing points there.
    case 'SourcePage':
      if (!slide.imageOnly) for (const span of slide.spans) if (span.text) targets.push({ spanId: span.id, kind: 'page-text', text: span.text })
      break
    case 'Sources': case 'Full picture': case 'Two pictures': case 'Picture grid': break
    default: bullets()
  }
  return targets
}

/** Drop invalid targets; a highlighter may mark only one phrase/range per sentence. */
export function videoSentenceCues(value: unknown, targets: VideoTarget[]): VideoCue[] {
  if (!Array.isArray(value)) return []
  const cues: VideoCue[] = []
  for (const cue of value) {
    if (!cue || !['laser', 'emphasis', 'highlight'].includes(cue.type)) continue
    const target = targets.find(target => target.spanId === cue.spanId)
    if (!target) continue
    if (cue.lineRange && (!target.lineRange || cue.lineRange.start !== target.lineRange.start || cue.lineRange.end !== target.lineRange.end)) continue
    // A Source page's highlighter marks a whole line of the page, so it needs no phrase; elsewhere it marks a phrase or a line range.
    const wholeLine = target.kind === 'page-text'
    if (cue.type === 'highlight' && (cues.some(cue => cue.type === 'highlight') || !target.lineRange && !wholeLine
      && (typeof cue.phrase !== 'string' || !cue.phrase.trim() || !target.text.includes(cue.phrase)))) continue
    if (cues.some(existing => existing.type === cue.type && existing.spanId === target.spanId)) continue
    cues.push({ type: cue.type, spanId: target.spanId, ...(target.lineRange ? { lineRange: target.lineRange } : {}),
      ...(cue.type === 'highlight' && !target.lineRange && !wholeLine ? { phrase: cue.phrase } : {}) })
  }
  const range = cues.find(cue => cue.lineRange)
  if (range && !cues.some(cue => cue.type === 'highlight')) cues.push({ type: 'highlight', spanId: range.spanId, lineRange: range.lineRange })
  return cues
}

/** Reveal each part once, in reading order, when the Presenter reaches it. */
export function orderVideoReveals(sentences: VideoSentence[], targets: VideoTarget[]): void {
  if (!sentences.length) return
  for (const sentence of sentences) sentence.cues = videoSentenceCues(sentence.cues, targets)
  const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  const revealAt = targets.map((target, index) => {
    const explicit = sentences.findIndex(sentence => sentence.revealSpanIds.includes(target.spanId)
      || sentence.cues.some(cue => cue.spanId === target.spanId))
    if (explicit >= 0) return explicit
    if (target.kind === 'title' || target.kind === 'caption') return 0
    const targetWords = words(target.text)
    const scores = sentences.map(sentence => [...words(sentence.text)].filter(word => targetWords.has(word)).length)
    const best = Math.max(...scores)
    return best ? scores.indexOf(best) : Math.min(sentences.length - 1, Math.floor(index * sentences.length / targets.length))
  })
  // Reaching a later part also reveals any earlier parts that have not appeared.
  for (let i = revealAt.length - 2; i >= 0; i--) revealAt[i] = Math.min(revealAt[i], revealAt[i + 1])
  sentences.forEach((sentence, index) => { sentence.revealSpanIds = targets.filter((_target, i) => revealAt[i] === index).map(target => target.spanId) })
}
