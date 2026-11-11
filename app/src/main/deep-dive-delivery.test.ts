import { describe, expect, test } from 'vitest'
import { addFillers, turnGaps } from './deep-dive-delivery'

const turns = Array.from({ length: 60 }, (_, index) => ({
  units: [{ text: `Turn ${index} states a grounded finding.` }, { text: 'What follows?' }],
}))

describe('addFillers', () => {
  test('adds sparse, repeat-limited openers deterministically', () => {
    const voiced = addFillers(turns, 'job-cit-191')
    const openers = voiced.flatMap((units, index) => {
      const prefix = units[0].match(/^(So,|Well,|Hmm,|Um,|Uh,|Right, so|Let's see, so|I mean,|You know,) /)?.[1]
      return prefix ? [{ index, prefix }] : []
    })

    expect(openers.length).toBeGreaterThanOrEqual(6)
    expect(openers.length).toBeLessThanOrEqual(14)
    expect(openers[0].index).toBeGreaterThan(0)
    expect(openers.at(-1)!.index).toBeLessThan(turns.length - 1)
    expect(openers.every(({ index }, position) => position === 0 || index - openers[position - 1].index > 1)).toBe(true)
    expect(openers.every(({ index, prefix }, position) => openers.slice(0, position).every(previous =>
      index - previous.index > 6 || previous.prefix !== prefix))).toBe(true)
    expect(addFillers(turns, 'job-cit-191')).toEqual(voiced)
  })

  test('adds only non-content hesitation before later Units and preserves checked text', () => {
    const input = [
      { units: [{ text: 'Welcome to Citadex.', fixed: true }, { text: 'This claim names Ada.' }] },
      ...turns.slice(1, -1),
      { units: [{ text: 'Thanks for listening.', fixed: true }] },
    ]
    const voiced = addFillers(input, 'mid-turn-seed')
    expect(voiced[0][0]).toBe('Welcome to Citadex.')
    expect(voiced.at(-1)).toEqual(['Thanks for listening.'])
    expect(voiced.flat().some(text => /haha|hehe|ha ha|laugh/i.test(text))).toBe(false)
    expect(voiced.map(units => units.map(text => text.replace(/^(?:So,|Well,|Hmm,|Um,|Uh,|Right, so|Let's see, so|I mean,|You know,) /, '').replace(/^(?:uh|um), /, ''))))
      .toEqual(input.map(turn => turn.units.map(unit => unit.text)))
  })
})

describe('turnGaps', () => {
  test('returns seeded pauses in range, with longer pauses separated', () => {
    const variedTurns = Array.from({ length: 60 }, (_, index) => ({ units: [{ text: index % 3 === 0 ? 'Does that follow?' : 'That follows.' }] }))
    const gaps = turnGaps(variedTurns, 'job-cit-191')

    expect(gaps).toHaveLength(variedTurns.length - 1)
    gaps.forEach((gap, index) => {
      const afterQuestion = variedTurns[index].units.at(-1)!.text.endsWith('?')
      const isLong = gap >= 0.6
      if (isLong) expect(gap).toBeLessThanOrEqual(0.85)
      else if (afterQuestion) {
        expect(gap).toBeGreaterThanOrEqual(0.3)
        expect(gap).toBeLessThanOrEqual(0.5)
      } else {
        expect(gap).toBeGreaterThanOrEqual(0.15)
        expect(gap).toBeLessThanOrEqual(0.35)
      }
      if (index > 0 && isLong) expect(gaps[index - 1]).toBeLessThan(0.6)
    })
    expect(turnGaps(variedTurns, 'job-cit-191')).toEqual(gaps)
    expect(gaps.filter(gap => gap >= 0.6).length).toBeGreaterThanOrEqual(4)
  })
})
