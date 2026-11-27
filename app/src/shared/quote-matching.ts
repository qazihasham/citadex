export type QuoteMatch = { start: number; end: number }

function normalize(value: string, keepCompounds = false): { text: string; offsets: number[] } {
  let text = ''
  const offsets: number[] = []
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    if (character === '\uFFFE' || character === '\u00AD') {
      while (/\s/.test(value[index + 1] ?? '')) index += 1
      continue
    }
    if (!keepCompounds && ['-', '\u2010', '\u2011'].includes(character)
      && /[\p{L}\p{N}]/u.test(value[index - 1] ?? '')
      && /[\p{L}\p{N}]/u.test(value[index + 1] ?? '')
      && /\p{L}/u.test((value[index - 1] ?? '') + (value[index + 1] ?? ''))) continue
    if ((character === '-' || character === '\u2010' || character === '\u2011') && /\s/.test(value[index + 1] ?? '')) {
      let next = index + 1
      while (/\s/.test(value[next] ?? '')) next += 1
      if (/[\p{L}\p{N}]/u.test(value[next] ?? '')) {
        index = next - 1
        continue
      }
    }
    if (/\s/.test(character)) {
      if (text.endsWith(' ')) continue
      text += ' '
      offsets.push(index)
      continue
    }
    text += character
    offsets.push(index)
  }
  const leading = text.length - text.trimStart().length
  const trimmed = text.trim()
  return { text: trimmed, offsets: offsets.slice(leading, leading + trimmed.length) }
}

export function normalizeQuote(value: string): string {
  return normalize(value).text
}

/**
 * A quote as the model should read it: whitespace and line-break hyphenation put right as in `normalizeQuote`, but a hyphen inside a word
 * ("zero-shot") stays, since the model copies what it is shown into the sentences it writes. Matching still uses `normalizeQuote`.
 */
export function displayQuote(value: string): string {
  return normalize(value, true).text
}

export function findQuote(text: string, quote: string): QuoteMatch | null {
  if (!quote.trim()) return null
  const source = normalize(text)
  const target = normalize(quote).text
  if (!target) return null
  const start = source.text.toLocaleLowerCase().indexOf(target.toLocaleLowerCase())
  if (start < 0) return null
  const originalStart = source.offsets[start]
  const originalEnd = source.offsets[start + target.length - 1] + 1
  return { start: originalStart, end: originalEnd }
}
