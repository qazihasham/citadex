import type { VideoCue } from '../shared/video'

/**
 * Narration is spoken and shown as plain sentences. The writer sometimes puts its pointing marks into the text itself
 * (`<span style="color:red">[laser: page-19-span-5]`, `{spanId: page-14-span-1}`); that must never reach the voice or the transcript.
 * These patterns are strict, so a page that really quotes braces or brackets is left alone.
 */
const CUE_WORDS = 'laser|emphasis|highlight'
const SPAN_ID = String.raw`(?:page-\d+-span-\d+|slide-\d+-[a-z0-9]+(?:-[a-z0-9]+)*)`
const tagPattern = /<\/?[a-z][a-z0-9]*(?:\s+[a-z-]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*\s*\/?>/gi
const bracketCuePattern = new RegExp(String.raw`\[\s*(${CUE_WORDS})\b[^\]]*\]`, 'gi')
const bracePattern = new RegExp(String.raw`\{[^{}]*(?:spanId|${CUE_WORDS}|${SPAN_ID})[^{}]*\}`, 'gi')
const spanIdPattern = new RegExp(String.raw`\b${SPAN_ID}\b`, 'gi')
const cueWordPattern = new RegExp(String.raw`\b(${CUE_WORDS})\b`, 'i')

/** True when the text holds an HTML tag, a cue tag, a braced span reference or a span id. */
export function hasMarkup(text: string): boolean {
  return [tagPattern, bracketCuePattern, bracePattern, spanIdPattern].some(pattern => { pattern.lastIndex = 0; return pattern.test(text) })
}

/**
 * The sentence as it can be spoken, plus the cues the writer named inside it. A cue is recovered as the kind it names
 * (a laser when it names only a span) on the span id it names; whether that span is on the page is for the caller to check.
 */
export function cleanSpokenText(text: string): { text: string; cues: Pick<VideoCue, 'type' | 'spanId'>[] } {
  if (!hasMarkup(text)) return { text, cues: [] }
  const cues: Pick<VideoCue, 'type' | 'spanId'>[] = []
  const recover = (fragment: string) => {
    const type = (cueWordPattern.exec(fragment)?.[1].toLowerCase() ?? 'laser') as VideoCue['type']
    for (const id of fragment.match(spanIdPattern) ?? []) if (!cues.some(cue => cue.type === type && cue.spanId === id)) cues.push({ type, spanId: id })
  }
  const stripped = text.replace(tagPattern, ' ')
    .replace(bracketCuePattern, fragment => { recover(fragment); return ' ' })
    .replace(bracePattern, fragment => { recover(fragment); return ' ' })
    .replace(spanIdPattern, fragment => { recover(fragment); return ' ' })
    .replace(/[<>]/g, ' ')
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,;:.]+/, '').trim()
  return { text: stripped.replace(/^\p{L}/u, letter => letter.toUpperCase()), cues }
}
