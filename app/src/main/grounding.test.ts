import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { groundUnits, type GroundingLlm, type Unit } from './grounding'

const golden = JSON.parse(readFileSync(new URL('../../../fixtures/golden/sensors-24-05045.claims.json', import.meta.url), 'utf8')) as {
  source: string
  claims: { id: string; claim: string; page: number; quote: string }[]
}

function claimUnit(id: string): Unit {
  const claim = golden.claims.find((claim) => claim.id === id)!
  return {
    id, kind: 'factual', text: claim.claim,
    citations: [{ sourceId: golden.source, passage: { page: claim.page, text: claim.quote }, quote: claim.quote }],
  }
}

const supported: GroundingLlm = {
  verify: async () => ({ verdict: 'supported', reason: 'Supported by the quotes.' }),
  repair: async (unit) => unit.text,
}

test('ships a supported golden Unit and records its Citation and checks', async () => {
  const unit = claimUnit('c10')
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([unit])
  expect(result.text).toBe(unit.text)
  expect(result.report).toEqual({
    units: [{ original: unit, attempts: [{ text: unit.text, checks: [
      { check: 'citations', passed: true, issues: [] },
      { check: 'deterministic', passed: true, issues: [] },
      { check: 'semantic', passed: true, verdict: 'supported', reason: 'Supported by the quotes.' },
    ] }], repairs: [], outcome: 'shipped' }],
    cuts: [], passedAfterRepair: [],
  })
  expect(JSON.parse(JSON.stringify(result.report))).toEqual(result.report)
})

test('partly supported Units are repaired twice at most, then cut and neighbours joined', async () => {
  const before: Unit = { id: 'before', kind: 'connective', text: 'Hello!', citations: [] }
  const after: Unit = { id: 'after', kind: 'connective', text: 'Let us continue.', citations: [] }
  const unit = claimUnit('c02')
  let repairs = 0
  const llm: GroundingLlm = {
    verify: async (candidate, quotes) => {
      // A verifier receives no earlier Units, passage text or repair history.
      expect(Object.keys(candidate).sort()).toEqual(['kind', 'text'])
      expect(quotes).toEqual(candidate.kind === 'factual' ? [unit.citations[0].quote] : [])
      return { verdict: candidate.kind === 'factual' ? 'partly-supported' : 'supported', reason: 'Checked only the quotes.' }
    },
    repair: async (candidate, quotes) => {
      expect(Object.keys(candidate).sort()).toEqual(['kind', 'text'])
      expect(quotes).toEqual([unit.citations[0].quote])
      repairs += 1
      return `Still unsupported attempt ${repairs}.`
    },
  }
  const result = await groundUnits([before, unit, after], llm)
  expect(result.units).toEqual([before, after])
  expect(result.text).toBe('Hello! Let us continue.')
  expect(repairs).toBe(2)
  expect(result.report.cuts).toEqual(['c02'])
  expect(result.report.passedAfterRepair).toEqual([])
  expect(result.report.units[1]).toMatchObject({ outcome: 'cut', repairs: [
    { from: unit.text, to: 'Still unsupported attempt 1.' },
    { from: 'Still unsupported attempt 1.', to: 'Still unsupported attempt 2.' },
  ] })
  expect(result.report.units[1].attempts).toHaveLength(3)
})

test.each([
  ['number', 'c10', '212', '213'],
  ['year', 'c10', '2018', '2019'],
  ['unit', 'c10', 'week', 'month'],
  ['date', 'c01', 'August', 'September'],
  ['name', 'c08', 'Inoue', 'Smith'],
  ['mixed-case name', 'c08', 'ChatGPT', 'FakeGPT'],
])('deterministically cuts an unsupported %s even when the LLM approves', async (_category, id, from, to) => {
  const unit = claimUnit(id)
  unit.text = unit.text.replace(from, to)
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([])
  expect(result.report.units[0].attempts[0].checks).toContainEqual(expect.objectContaining({ check: 'deterministic', passed: false }))
  expect(result.report.units[0].repairs).toHaveLength(2)
})

test.each([
  ['15%', '15 percent'], ['1,000', '1000'],
  ['5 seconds', '5 s'], ['10 weeks', '10-week'],
  ['5 kilograms', '5 kg'], ['20 millimetres', '20 mm'],
  ['128 hertz', '128 Hz'], ['37 degrees Celsius', '37 °C'],
  ['twenty-five', '25'], ['one hundred and twenty-five', '125'],
])('normalises %s and %s without converting quantities', async (written, quoted) => {
  const unit: Unit = { id: 'normalised', kind: 'factual', text: `The value was ${written}.`, citations: [
    { sourceId: 'source', passage: { page: 1, text: `The value was ${quoted}.` }, quote: `The value was ${quoted}.` },
  ] }
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([unit])
})

test('accepts real golden quotes with whitespace and pdfium U+FFFE line wrapping', async () => {
  const unit = claimUnit('c08')
  const citation = { ...unit.citations[0], quote: unit.citations[0].quote.replace('Kaneko', 'Ka\uFFFE\nneko').replace('and Inoue', 'and  \n Inoue') }
  const result = await groundUnits([{ ...unit, citations: [citation] }], supported)
  expect(result.units).toHaveLength(1)
  expect(result.report.units[0].repairs).toEqual([])
})

test.each(['missing', 'empty quote', 'wrong Passage', 'missing Source', 'invalid page'])('cuts factual Units with %s Citations', async (problem) => {
  const unit = claimUnit('c02')
  const citation = structuredClone(unit.citations[0])
  if (problem === 'empty quote') citation.quote = ' '
  if (problem === 'wrong Passage') citation.passage.text = 'An unrelated passage with no supporting quote.'
  if (problem === 'missing Source') citation.sourceId = ''
  if (problem === 'invalid page') citation.passage.page = 0
  unit.citations = problem === 'missing' ? [] : [citation]
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([])
  expect(result.report.units[0].attempts[0].checks).toContainEqual(expect.objectContaining({ check: 'citations', passed: false }))
})

test.each(['There were 212 participants.', 'That happened in 2024.', 'Welcome, Einstein!', 'This took three weeks.'])('a connective Unit cannot smuggle factual signals: %s', async (text) => {
  const result = await groundUnits([{ id: 'connective', kind: 'connective', text, citations: [] }], supported)
  expect(result.units).toEqual([])
  expect(result.report.units[0].attempts[0].checks).toContainEqual(expect.objectContaining({ check: 'connective', passed: false }))
})

test('the semantic verifier can reject a connective fact with no deterministic signals', async () => {
  const result = await groundUnits([{ id: 'fact', kind: 'connective', text: 'The method improves accuracy.', citations: [] }], {
    ...supported,
    verify: async () => ({ verdict: 'unsupported', reason: 'This states a finding.' }),
  })
  expect(result.report.cuts).toEqual(['fact'])
  expect(result.report.units[0].attempts[0].checks).toContainEqual({ check: 'semantic', passed: false, verdict: 'unsupported', reason: 'This states a finding.' })
})

test.each([
  ['5 kg', '5 kilograms'], ['128 Hz', '128 hertz'],
  ['15 per cent', '15%'], ['0.50 seconds', '0.5 s'],
])('also normalises %s when only the quote spells out %s', async (written, quoted) => {
  const unit: Unit = { id: 'reverse', kind: 'factual', text: `The value was ${written}.`, citations: [
    { sourceId: 'source', passage: { page: 1, text: quoted }, quote: quoted },
  ] }
  expect((await groundUnits([unit], supported)).units).toEqual([unit])
})

test.each([
  ['The change was -15%.', 'The change was 15%.'],
  ['The mass was 5 mg.', 'The mass was 5 kg.'],
  ['The count was 15.', 'The count was 150.'],
  ['There were four techniques.', 'There were two techniques.'],
  ['The range was 5-10.', 'The range was 510.'],
  ['We counted twenty-five participants.', 'We counted twenty-six participants.'],
])('does not accept %s against %s', async (text, quote) => {
  const unit: Unit = { id: 'changed', kind: 'factual', text, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  expect((await groundUnits([unit], supported)).report.cuts).toEqual(['changed'])
})

test('records a Unit that passes only after the second repair, without replacing its Citations', async () => {
  const original = claimUnit('c10')
  const unit = { ...original, text: original.text.replace('212', '999') }
  const snapshot = structuredClone(unit)
  const rewrites = [original.text.replace('212', '998'), original.text]
  const result = await groundUnits([unit], { ...supported, repair: async () => rewrites.shift()! })
  expect(result.units).toEqual([original])
  expect(result.report.passedAfterRepair).toEqual(['c10'])
  expect(result.report.units[0].attempts.map((attempt) => attempt.checks.every((check) => check.passed))).toEqual([false, false, true])
  expect(result.report.units[0].repairs).toHaveLength(2)
  expect(result.report.units[0].original).toEqual(snapshot)
  expect(unit).toEqual(snapshot)
  expect(JSON.parse(JSON.stringify(result.report))).toEqual(result.report)
})

test('a semantic failure is verified again after repair and stops at the first passing attempt', async () => {
  const original = claimUnit('c02')
  const unit = { ...original, text: 'The survey proves privacy concerns are solved.' }
  let repairCount = 0
  const result = await groundUnits([unit], {
    verify: async (candidate) => ({ verdict: candidate.text === original.text ? 'supported' : 'unsupported', reason: 'Checked the claim.' }),
    repair: async () => { repairCount += 1; return original.text },
  })
  expect(result.units).toEqual([original])
  expect(repairCount).toBe(1)
  expect(result.report.units[0].attempts).toHaveLength(2)
  expect(result.report.passedAfterRepair).toEqual(['c02'])
})

test.each(['Hello!', 'Welcome!', 'Thanks for joining us.', 'What should we discuss next?', "Let's continue."])('ships an ordinary connective: %s', async (text) => {
  const unit: Unit = { id: 'greeting', kind: 'connective', text, citations: [] }
  expect((await groundUnits([unit], supported)).units).toEqual([unit])
})

test.each(golden.claims.map((claim) => [claim.id]))('ships the supported golden claim %s without repair', async (id) => {
  const unit = claimUnit(id)
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([unit])
  expect(result.report.units[0].repairs).toEqual([])
})

test('an empty repair is cut instead of leaving an empty shipped Unit', async () => {
  const unit = claimUnit('c10')
  unit.text = unit.text.replace('212', '999')
  const result = await groundUnits([unit], { ...supported, repair: async () => ' \n ' })
  expect(result.units).toEqual([])
  expect(result.text).toBe('')
  expect(result.report.cuts).toEqual(['c10'])
})

test('a connective Unit cannot carry Citations even when the text contains no facts', async () => {
  const unit = { ...claimUnit('c02'), kind: 'connective' as const, text: 'Hello!' }
  const result = await groundUnits([unit], supported)
  expect(result.report.cuts).toEqual(['c02'])
  expect(result.report.units[0].attempts[0].checks).toContainEqual({ check: 'citations', passed: false, issues: ['Connective Units must carry no Citations.'] })
})

test('LLM failures reject the operation instead of returning unchecked Units', async () => {
  await expect(groundUnits([claimUnit('c02')], {
    ...supported, verify: async () => { throw new Error('Verifier unavailable') },
  })).rejects.toThrow('Verifier unavailable')
})

test.each(['connective', 'factual'] as const)('sentence openings and the pronoun I are not proper-name signals in %s Units', async (kind) => {
  const lines = [
    'Well, I think that is fascinating.',
    'So what does this mean in practice?',
    'Okay. Let me push back on that.',
    'Okay! Let me continue.',
    'Okay? Let me continue.',
    'Okay: Let me continue.',
    '"Well, let us continue."',
    "'Well, let us continue.'",
    '\u201cWell, let us continue.\u201d',
    '\u2018Well, let us continue.\u2019',
    '(Well, let us continue.)',
    '[Well, let us continue.]',
    '{Well, let us continue.}',
    "Well, I'm interested and I've listened; I'd agree and I'll continue.",
    'Well, I\u2019m interested and I\u2019ve listened; I\u2019d agree and I\u2019ll continue.',
  ]
  const units: Unit[] = lines.map((text, index) => ({
    id: String(index), kind, text, citations: kind === 'factual' ? claimUnit('c02').citations : [],
  }))
  const result = await groundUnits(units, supported)
  expect(result.units).toEqual(units)
  expect(result.report.units.every((unit) => unit.repairs.length === 0)).toBe(true)
})

test.each([
  'Well, I think that is fascinating.',
  'Thanks, Theo.',
  "That's a great question, Maya!",
  'So what does this mean in practice?',
  'Okay. Let me push back on that.',
])('ships podcast banter with known Host names: %s', async (text) => {
  const unit: Unit = { id: 'banter', kind: 'connective', text, citations: [] }
  const result = await groundUnits([unit], supported, { knownNames: ['Theo', 'Maya'] })
  expect(result.units).toEqual([unit])
  expect(result.report.units[0].repairs).toEqual([])
})

test.each([
  ['Theo, they had 16 participants!', '16'],
  ['As Ferrara showed, it works.', 'ferrara'],
  ['Right, and in 2024 that changed.', '2024'],
])('still cuts facts smuggled into connective banter: %s', async (text, signal) => {
  const unit: Unit = { id: 'smuggled', kind: 'connective', text, citations: [] }
  const result = await groundUnits([unit], supported, { knownNames: ['Theo', 'Maya'] })
  expect(result.units).toEqual([])
  expect(result.report.units[0].attempts[0].checks).toContainEqual(expect.objectContaining({
    check: 'connective', passed: false, issues: expect.arrayContaining([`Factual content in connective Unit: ${signal}`]),
  }))
})

test.each(['Theo', 'Ferrara'])('a factual Unit still checks the name %s against its quotes even if known', async (name) => {
  const unit = { ...claimUnit('c02'), text: `The method was described by ${name}.` }
  const result = await groundUnits([unit], supported, { knownNames: ['Theo', 'Maya'] })
  expect(result.units).toEqual([])
  expect(result.report.units[0].attempts[0].checks).toContainEqual({
    check: 'deterministic', passed: false, issues: [`Not in quoted evidence: ${name.toLowerCase()}`],
  })
})

test('known names are optional and only exempt names in connective Units', async () => {
  const unit: Unit = { id: 'thanks', kind: 'connective', text: 'Thanks, Theo.', citations: [] }
  expect((await groundUnits([unit], supported)).report.cuts).toEqual(['thanks'])
  expect((await groundUnits([unit], supported, {})).report.cuts).toEqual(['thanks'])
  const citadex = { ...unit, text: 'Welcome to Citadex.' }
  expect((await groundUnits([citadex], supported, { knownNames: ['Citadex'] })).units).toEqual([citadex])
})
