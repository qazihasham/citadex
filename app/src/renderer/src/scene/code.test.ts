import { expect, it } from 'vitest'
import { fitCodeListing } from './code'

const listing = (lines: number, characters: number) => Array(lines).fill('x'.repeat(characters)).join('\n')

it.each([
  { aspect: 'landscape', lines: 16, characters: 70, size: 30 },
  { aspect: 'landscape', lines: 20, characters: 80, size: 24 },
  { aspect: 'portrait', lines: 12, characters: 40, size: 30 },
  { aspect: 'portrait', lines: 15, characters: 48, size: 24 },
] as const)('fits $lines × $characters in $aspect at $size', ({ aspect, lines, characters, size }) => {
  expect(fitCodeListing(listing(lines, characters), aspect, 30, 24)).toEqual({ fontSize: size, overflow: false })
})

it('steps down gradually only when lines, characters or browser measurements require it', () => {
  expect(fitCodeListing(listing(17, 70), 'landscape', 30, 24)).toEqual({ fontSize: 28.5, overflow: false })
  expect(fitCodeListing(listing(16, 75), 'landscape', 30, 24)).toEqual({ fontSize: 27, overflow: false })
  const measured = fitCodeListing('short', 'landscape', 30, 24, size => size <= 26)
  expect(measured.fontSize).toBeCloseTo(26, 3)
  expect(measured.overflow).toBe(false)
})

it('reports excess lines, characters, expanded tabs and measured overflow without going below the minimum', () => {
  for (const [aspect, code] of [
    ['landscape', listing(21, 1)], ['landscape', listing(1, 81)],
    ['portrait', listing(16, 1)], ['portrait', listing(1, 49)], ['portrait', '\t'.repeat(7)],
  ] as const) expect(fitCodeListing(code, aspect, 30, 24)).toEqual({ fontSize: 24, overflow: true })
  expect(fitCodeListing('short', 'landscape', 30, 24, () => false)).toEqual({ fontSize: 24, overflow: true })
})
