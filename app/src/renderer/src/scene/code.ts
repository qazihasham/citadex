import type { Aspect } from './timeline'

type CodeToken = { text: string; kind: 'ink' | 'keyword' | 'string' | 'comment' }
export type CodeLineRange = [number, number]

/** Normalized bounds within the displayed lines, addressed by original numbers. */
export function codeRangeBox(lineNumbers: ReadonlyArray<number | '…'>, range?: CodeLineRange): [number, number, number, number] | undefined {
  if (!lineNumbers.length) return undefined
  if (!range) return [0, 0, 1, 1]
  const selected = lineNumbers.flatMap((number, index) => typeof number === 'number' && number >= range[0] && number <= range[1] ? [index] : [])
  if (!selected.length) return undefined
  const first = selected[0]
  return [0, first / lineNumbers.length, 1, (selected[selected.length - 1] - first + 1) / lineNumbers.length]
}

const keywords = {
  python: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield',
  javascript: 'as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null of package private protected public return set static super switch this throw true try type typeof undefined var void while with yield',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this throw throws transient true false try void volatile while',
  cpp: 'alignas alignof auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern false float for friend if inline int long namespace new nullptr operator private protected public register reinterpret_cast return short signed sizeof static static_cast struct switch template this throw true try typedef typename union unsigned using virtual void volatile while',
  r: 'if else repeat while function for in next break TRUE FALSE NULL Inf NaN NA',
  matlab: 'break case catch classdef continue else elseif end for function global if otherwise parfor persistent return spmd switch try while',
  shell: 'if then else elif fi case esac for select while until do done in function',
  sql: 'SELECT FROM WHERE JOIN INNER LEFT RIGHT FULL OUTER ON AS AND OR NOT NULL IS IN EXISTS BETWEEN LIKE GROUP BY ORDER HAVING LIMIT OFFSET INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP DISTINCT UNION ALL WITH CASE WHEN THEN ELSE END ASC DESC RETURNING',
}

const languages: Record<string, keyof typeof keywords> = {
  python: 'python', py: 'python', javascript: 'javascript', js: 'javascript', jsx: 'javascript',
  typescript: 'javascript', ts: 'javascript', tsx: 'javascript', java: 'java',
  c: 'cpp', cpp: 'cpp', 'c++': 'cpp', cxx: 'cpp', r: 'r', matlab: 'matlab',
  shell: 'shell', sh: 'shell', bash: 'shell', zsh: 'shell', sql: 'sql',
}

/** A deliberately small offline lexer. Colouring never rewrites the Source text. */
export function tokenizeCodeListing(code: string, language: string): CodeToken[][] {
  const family = languages[language.trim().toLowerCase()]
  const rows: CodeToken[][] = [[]]
  const append = (text: string, kind: CodeToken['kind']) => {
    text.split(/\r\n|\n|\r/).forEach((part, index) => {
      if (index) rows.push([])
      if (part) rows[rows.length - 1].push({ text: part, kind })
    })
  }
  if (!family) { append(code, 'ink'); return rows }
  const comment = family === 'python' || family === 'r' || family === 'shell' ? '#[^\\r\\n]*'
    : family === 'matlab' ? '%\\{[\\s\\S]*?(?:%\\}|$)|%[^\\r\\n]*'
      : family === 'sql' ? '--[^\\r\\n]*|/\\*[\\s\\S]*?(?:\\*/|$)'
        : '//[^\\r\\n]*|/\\*[\\s\\S]*?(?:\\*/|$)'
  const string = String.raw`"(?:\\[\s\S]|""|[^"\\\r\n])*"|'(?:\\[\s\S]|''|[^'\\\r\n])*'`
  const specialString = family === 'python' ? String.raw`"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|`
    : family === 'javascript' || family === 'shell' ? '`(?:\\\\[\\s\\S]|[^`\\\\])*`|' : ''
  const pattern = new RegExp(`(?<comment>${comment})|(?<string>${specialString}${string})|(?<word>[a-zA-Z_$][\\w$]*)|(?<other>\\r\\n|[\\s\\S])`, 'g')
  const words = new Set(keywords[family].split(' '))
  for (const match of code.matchAll(pattern)) {
    const text = match[0]
    const kind = match.groups?.comment ? 'comment' : match.groups?.string ? 'string'
      : match.groups?.word && words.has(family === 'sql' ? text.toUpperCase() : text) ? 'keyword' : 'ink'
    append(text, kind)
  }
  return rows
}

/** Limits count displayed rows, including blank lines and excerpt ellipses. */
export function fitCodeListing(code: string, aspect: Aspect, fontSize: number, minimumSize: number, fits: (size: number) => boolean = () => true) {
  const rows = code.split(/\r\n|\n|\r/)
  const characters = Math.max(0, ...rows.map(row => {
    let column = 0
    for (const character of row) column += character === '\t' ? 8 - column % 8 : 1
    return column
  }))
  const [normalLines, normalCharacters, maximumLines, maximumCharacters] = aspect === 'landscape' ? [16, 70, 20, 80] : [12, 40, 15, 48]
  if (rows.length > maximumLines || characters > maximumCharacters) return { fontSize: minimumSize, overflow: true }
  const reduction = Math.max(0, (rows.length - normalLines) / (maximumLines - normalLines), (characters - normalCharacters) / (maximumCharacters - normalCharacters))
  const preferred = fontSize - (fontSize - minimumSize) * reduction
  if (fits(preferred)) return { fontSize: preferred, overflow: false }
  if (!fits(minimumSize)) return { fontSize: minimumSize, overflow: true }
  let low = minimumSize
  let high = preferred
  for (let pass = 0; pass < 16; pass++) {
    const middle = (low + high) / 2
    if (fits(middle)) low = middle
    else high = middle
  }
  return { fontSize: low, overflow: false }
}
