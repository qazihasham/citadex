// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { within } from '@testing-library/react'
import type { Deck, LayoutDeckSlide } from '../../../shared/deck'
import { paginateDeck, prepareScene, renderDeckPage } from './renderer'
import { artifactThemes } from './themes'
import { columnWidths } from './layout'
import { splitOverflow } from './overflow'
import { fontFaceCss } from './fonts'

afterEach(() => document.body.replaceChildren())

const listing = {
  layout: 'Code', title: 'Read the Source', code: 'def greet():\n    return "hello"\n…\n# End',
  language: 'python', lineNumbers: [10, 11, '…', 27], credit: 'Source title · 4',
  bullets: [], notes: '', citations: [{ marker: '1', sourceId: 'source', label: 'Source title · 4' }],
} as const

function codeSlide(fields: Record<string, unknown> = {}): LayoutDeckSlide {
  return { ...listing, bullets: [], citations: [...listing.citations], lineNumbers: [...listing.lineNumbers], ...fields } as LayoutDeckSlide
}

function pageFor(slide = codeSlide(), aspect: 'landscape' | 'portrait' = 'landscape', theme = 'paper') {
  const deck: Deck = { id: 'code', title: 'Code listing', slides: [slide], theme: { id: theme, tokens: {} }, style: {} }
  const page = renderDeckPage(deck, 0, { aspect })
  document.body.append(page)
  return page
}

it.each(artifactThemes.flatMap(theme => (['landscape', 'portrait'] as const).map(aspect => ({ theme, aspect }))))(
  'renders exact Code listing lines, original numbers, credit and citation in $theme/$aspect', ({ theme, aspect }) => {
    const page = pageFor(codeSlide(), aspect, theme)
    expect(Array.from(page.querySelectorAll('.scene-code-text'), line => line.textContent).join('\n')).toBe(listing.code)
    expect(Array.from(page.querySelectorAll('.scene-code-number'), line => line.textContent)).toEqual(['10', '11', '…', '27'])
    expect(within(page).getByText('Source title · 4')).toBeTruthy()
    expect(within(page).getByText('[1]').getAttribute('title')).toBe('Source title · 4')
    expect(page.querySelector('.scene-code-highlight')).toBeNull()
    expect(getComputedStyle(page.querySelector('.scene-code-text')!).whiteSpace).toBe('pre')
    expect(columnWidths(1696, 64, false, 'Code').text).toBe(1696)
  },
)

async function withFonts(action: (loads: string[]) => Promise<void>) {
  const original = Object.getOwnPropertyDescriptor(document, 'fonts')
  const loads: string[] = []
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async (font: string) => { loads.push(font); return [] }, ready: Promise.resolve() } })
  try { await action(loads) } finally {
    if (original) Object.defineProperty(document, 'fonts', original)
    else Reflect.deleteProperty(document, 'fonts')
  }
}

it.each(artifactThemes.flatMap(theme => [
  { aspect: 'landscape' as const, lines: 16, characters: 70, size: 30 },
  { aspect: 'landscape' as const, lines: 20, characters: 80, size: 24 },
  { aspect: 'portrait' as const, lines: 12, characters: 40, size: 30 },
  { aspect: 'portrait' as const, lines: 15, characters: 48, size: 24 },
].map(limit => ({ ...limit, theme }))))('prepares $lines × $characters in $theme/$aspect at $size with the bundled font', async ({ aspect, lines, characters, size, theme }) => {
  const code = Array(lines).fill('x'.repeat(characters)).join('\n')
  const page = pageFor(codeSlide({ code, lineNumbers: Array.from({ length: lines }, (_, i) => i + 100) }), aspect, theme)
  await withFonts(async loads => {
    await prepareScene(page)
    expect(parseFloat(page.querySelector<HTMLElement>('.scene-code-card')!.style.fontSize)).toBe(size)
    expect(page.dataset.codeOverflow).toBe('false')
    expect(loads.some(font => font.includes('JetBrains Mono'))).toBe(true)
    expect(fontFaceCss).toContain('font-family: "JetBrains Mono"')
  })
})

it('uses measured height to step down for a taller heading, and reports overflow at the minimum', async () => {
  const page = pageFor(codeSlide({ code: 'short', lineNumbers: [1] }))
  const card = page.querySelector<HTMLElement>('.scene-code-card')!
  const content = page.querySelector<HTMLElement>('.scene-layout')!
  Object.defineProperty(content, 'offsetHeight', { configurable: true, get: () => parseFloat(card.style.fontSize) * 32 })
  await withFonts(async () => {
    await prepareScene(page)
    expect(parseFloat(card.style.fontSize)).toBeCloseTo(27.75, 3)
    expect(page.dataset.codeOverflow).toBe('false')
    Object.defineProperty(content, 'offsetHeight', { value: 900 })
    await prepareScene(page)
    expect(parseFloat(card.style.fontSize)).toBe(24)
    expect(page.dataset.codeOverflow).toBe('true')
  })
})

it('reports Code overflow without splitting, cutting the exact text or blaming the title', async () => {
  const slide = codeSlide({ code: Array(21).fill('exact').join('\n'), lineNumbers: Array.from({ length: 21 }, (_, i) => i + 1) })
  if (slide.layout !== 'Code') throw new Error('Missing Code fixture')
  expect(() => splitOverflow(slide, () => 0, 888)).toThrow('Code listing overflows')
  expect(() => splitOverflow(codeSlide(), () => 900, 888)).toThrow('Code listing overflows')
  const host = document.createElement('div')
  document.body.append(host)
  const deck: Deck = { id: 'overflow', title: 'Overflow', slides: [slide], style: {}, theme: { id: 'paper', tokens: {} } }
  await withFonts(async () => {
    const prepared = await paginateDeck(deck, 'landscape', host)
    expect(prepared.slides[0]).toMatchObject({ code: slide.code })
    expect(prepared.slides[0].overflow?.join(' ')).toContain('Code listing overflows')
  })
  expect(host.childElementCount).toBe(0)
})

it.each([
  ['python', 'def greet():\n    return "hello" # comment', 'def', '"hello"', '# comment'],
  ['typescript', 'const greeting: string = "hello"; // comment', 'const', '"hello"', '// comment'],
  ['javascript', 'let greeting = `hello`; // comment', 'let', '`hello`', '// comment'],
  ['java', 'public String greeting = "hello"; // comment', 'public', '"hello"', '// comment'],
  ['c', 'return "hello"; /* comment */', 'return', '"hello"', '/* comment */'],
  ['c++', 'auto greeting = "hello"; // comment', 'auto', '"hello"', '// comment'],
  ['R', 'if (TRUE) "hello" # comment', 'if', '"hello"', '# comment'],
  ['MATLAB', "if ready, disp('hello'); end % comment", 'if', "'hello'", '% comment'],
  ['shell', 'if test; then echo "hello"; fi # comment', 'if', '"hello"', '# comment'],
  ['SQL', "select 'hello' from greetings -- comment", 'select', "'hello'", '-- comment'],
])('uses theme syntax colours for %s without changing text', (language, code, keyword, string, comment) => {
  const page = pageFor(codeSlide({ code, language, lineNumbers: [1, 2] }))
  expect(Array.from(page.querySelectorAll('.scene-code-text'), line => line.textContent).join('\n')).toBe(code)
  const coloured = (kind: string, text: string) => Array.from(page.querySelectorAll(`.scene-code-${kind}`)).find(node => node.textContent === text)!
  expect(getComputedStyle(coloured('keyword', keyword)).color).toBe('rgb(47, 111, 219)')
  expect(getComputedStyle(coloured('string', string)).color).toBe('rgb(217, 72, 59)')
  expect(getComputedStyle(coloured('comment', comment)).color).toBe('rgb(91, 98, 114)')
})

it('keeps unknown languages uncoloured and treats multiline comments and strings as single lexical regions', () => {
  const unknown = pageFor(codeSlide({ code: '<script>"hello" // text</script>', language: 'unknown', lineNumbers: [1] }))
  expect(unknown.querySelectorAll('.scene-code-keyword, .scene-code-string, .scene-code-comment')).toHaveLength(0)
  expect(unknown.querySelector('script')).toBeNull()
  const code = '/* const "hello"\nreturn */\nconst s = "// not a comment";'
  const page = pageFor(codeSlide({ code, language: 'js', lineNumbers: [1, 2, 3] }))
  expect(Array.from(page.querySelectorAll('.scene-code-comment'), node => node.textContent)).toEqual(['/* const "hello"', 'return */'])
  expect(Array.from(page.querySelectorAll('.scene-code-keyword'), node => node.textContent)).toEqual(['const'])
  expect(page.querySelector('.scene-code-string')!.textContent).toBe('"// not a comment"')
})
