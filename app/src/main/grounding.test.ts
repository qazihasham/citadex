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

test('heading topic words in title case are allowed without relaxing podcast connective checks', async () => {
  const quote = 'Deep learning classifies biosignals.'
  const unit: Unit = { id: 'heading', kind: 'heading', text: 'Deep Learning Classification Performance on Biosignal Data',
    citations: [{ sourceId: 'source', passage: { page: 1, text: quote }, quote }] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.units).toEqual([unit])
  const podcast = await groundUnits([{ ...unit, kind: 'connective', citations: [] }], supported, { repair: false })
  expect(podcast.report.cuts).toEqual(['heading'])
})

test('leaves every Unit unchanged and records an unchecked report when grounding is disabled', async () => {
  const units = [claimUnit('c10'), { id: 'line', kind: 'connective' as const, text: 'An unsupported connective.', citations: [] }]
  const llm: GroundingLlm = { verify: async () => { throw new Error('must not verify') }, repair: async () => { throw new Error('must not repair') } }
  const result = await groundUnits(units, llm, { enabled: false })

  expect(result.units).toEqual(units)
  expect(result.text).toBe(units.map(unit => unit.text).join(' '))
  expect(result.report).toEqual({ checked: false, units: units.map(original => ({ original, attempts: [], repairs: [], outcome: 'shipped' })), cuts: [], passedAfterRepair: [] })
})

test.each(['DCCA', 'WESAD', '1D-CNN', 'OpenAI'])('a heading still requires evidence for the name %s at the start', async name => {
  const quote = 'Training used squared error.'
  const unit: Unit = { id: 'heading', kind: 'heading', text: `${name} Performance Evaluation`,
    citations: [{ sourceId: 'source', passage: { page: 1, text: quote }, quote }] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.report.cuts).toEqual(['heading'])
  expect(result.report.units[0].attempts[0].deterministicIssues).toContainEqual({ rule: 'proper-name', detail: `Not in quoted evidence: ${name.toLowerCase().replaceAll('-', '').replace(/^\d+/, '')}` })
})

test.each(['DCCA', 'WESAD', '1D-CNN', 'OpenAI'])('a heading keeps the name %s when quoted', async name => {
  const quote = `The study evaluated ${name}.`
  const unit: Unit = { id: 'heading', kind: 'heading', text: `${name} Performance Evaluation`,
    citations: [{ sourceId: 'source', passage: { page: 1, text: quote }, quote }] }
  expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
})

test('Figure descriptions fail the citations check even when their quotes and semantics match', async () => {
  const unit: Unit = { id: 'figure', kind: 'factual', text: 'The loss decreases.', citations: [
    { sourceId: 'source', figureId: 'figure', passage: { page: 3, text: 'The loss decreases.', kind: 'figure-description' }, quote: 'The loss decreases.' },
  ] }
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([])
  expect(result.report.cuts).toEqual(['figure'])
  for (const attempt of result.report.units[0].attempts) expect(attempt.checks).toContainEqual({
    check: 'citations', passed: false, issues: ["Figure descriptions can't be cited; cite the caption or the text"],
  })
})

test('ships a supported golden Unit and records its Citation and checks', async () => {
  const unit = claimUnit('c10')
  const result = await groundUnits([unit], supported)
  expect(result.units).toEqual([unit])
  expect(result.text).toBe(unit.text)
  expect(result.report).toEqual({
    checked: true,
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

test('preserves written quantity evidence while normalising quotes for the verifier', async () => {
  const quote = 'The study used twenty-five participants.'
  const unit: Unit = { id: 'written-evidence', kind: 'factual', text: 'The study used 25 participants.', citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
})

test.each(['al\uFFFE\nways', 'al-\nways'])(
  'normalises PDF artifacts before checking the quoted quantifier %s', async (quantifier) => {
    const quote = `The method ${quantifier} reports the result.`
    const unit: Unit = { id: 'normalised-scope', kind: 'factual', text: 'The method always reports the result.', citations: [
      { sourceId: 'source', passage: { page: 1, text: quote }, quote },
    ] }
    expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
  },
)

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

test('passes failed deterministic and semantic issues to repair', async () => {
  const quote = 'The study evaluated seven prompting strategies.'
  const unit: Unit = { id: 'hybridsense', kind: 'factual', text: 'HybridSense evaluated seven prompting strategies.', citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  const receivedIssues: string[][] = []
  await groundUnits([unit], {
    verify: async () => ({ verdict: 'unsupported', reason: 'The study identity is not supported.' }),
    repair: async (_candidate, _quotes, issues) => {
      receivedIssues.push([...issues])
      return 'The study evaluated seven prompting strategies.'
    },
  })
  expect(receivedIssues[0]).toContain('Not in quoted evidence: hybridsense')
  expect(receivedIssues[0]).toContain('The study identity is not supported.')
})

test('drops a Unit that repeats or restates an earlier Unit before verification', async () => {
  const original = claimUnit('c10')
  const repeated = { ...original, id: 'repeat' }
  const restatement = { ...original, id: 'restatement', text: `In summary, ${original.text}` }
  let checks = 0
  const result = await groundUnits([original, repeated, restatement], {
    verify: async () => { checks += 1; return { verdict: 'supported', reason: 'Supported.' } },
    repair: async (unit) => unit.text,
  })
  expect(checks).toBe(1)
  expect(result.units).toEqual([original])
  expect(result.report.cuts).toEqual(['repeat', 'restatement'])
})

test('only a shipped Unit can suppress a later repeat', async () => {
  const original = claimUnit('c10')
  const rejected: Unit = { ...original, id: 'rejected', text: `Some additional unsupported context. ${original.text}` }
  const result = await groundUnits([rejected, original], {
    verify: async (candidate) => ({
      verdict: candidate.text === rejected.text ? 'unsupported' : 'supported',
      reason: 'Checked the claim.',
    }),
    repair: async (candidate) => candidate.text,
  })

  expect(result.units).toEqual([original])
  expect(result.report.cuts).toEqual(['rejected'])
  expect(result.report.units[1].attempts).toHaveLength(1)
})

test('repeat matching requires four words and the same Unit kind', async () => {
  const connective: Unit = { id: 'connective', kind: 'connective', text: 'Yes.', citations: [] }
  const eyes: Unit = { id: 'eyes', kind: 'connective', text: 'The word eyes appears here.', citations: [] }
  const shortConnective: Unit = { id: 'short', kind: 'connective', text: 'the result was', citations: [] }
  const longerConnective: Unit = { id: 'longer-connective', kind: 'connective', text: 'The result was carefully reviewed today.', citations: [] }
  const factual: Unit = {
    id: 'fact', kind: 'factual', text: 'The result was reported in the study.', citations: [
      { sourceId: 'source', passage: { page: 1, text: 'The result was reported in the study.' }, quote: 'The result was reported in the study.' },
    ],
  }
  const sameWordsDifferentKind: Unit = {
    id: 'different-kind', kind: 'factual', text: 'The method improves accuracy.', citations: [
      { sourceId: 'source', passage: { page: 1, text: 'The method improves accuracy.' }, quote: 'The method improves accuracy.' },
    ],
  }
  const longConnective: Unit = { id: 'long-connective', kind: 'connective', text: 'The method improves accuracy.', citations: [] }
  const result = await groundUnits([connective, eyes, shortConnective, longerConnective, factual, longConnective, sameWordsDifferentKind], supported)

  expect(result.units).toEqual([connective, eyes, shortConnective, longerConnective, factual, longConnective, sameWordsDifferentKind])
  expect(result.report.cuts).toEqual([])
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

test('neither verifier nor repair receives quotes from an incorrectly cited connective Unit', async () => {
  const unit: Unit = { ...claimUnit('c02'), kind: 'connective', text: 'Let us discuss the results.' }
  const result = await groundUnits([unit], {
    verify: async (_unit, quotes) => {
      expect(quotes).toEqual([])
      return { verdict: 'unsupported', reason: 'Try again.' }
    },
    repair: async (_unit, quotes) => {
      expect(quotes).toEqual([])
      return unit.text
    },
  })
  expect(result.report.cuts).toEqual([unit.id])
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

test.each(['Li', 'Xu', 'Wu'])('checks short proper names such as %s against the quoted evidence', async (name) => {
  const quote = 'The authors were Tanwar et al. (2022).'
  const unit: Unit = { id: 'short-name', kind: 'factual', text: `The authors were ${name} et al. (2022).`, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.report.units[0].attempts[0].checks).toContainEqual({
    check: 'deterministic', passed: false, issues: [`Not in quoted evidence: ${name.toLowerCase()}`],
  })
})

test('matches a proper name as a whole word inside a hyphenated quote word', async () => {
  const quote = 'OpenAI-based inference used the GPT-4o-mini model.'
  const unit: Unit = { id: 'hyphenated-name-part', kind: 'factual', text: 'OpenAI inference used the GPT-4o-mini model.', citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.units).toEqual([unit])
  expect(result.report.units[0].attempts[0].checks).toContainEqual({ check: 'deterministic', passed: true, issues: [] })
})

test.each([
  ['Grad-CAM', 'Grad was evaluated with CAM.', 'gradcam'],
  ['1D-CNN', 'The 1D approach used a CNN.', 'dcnn'],
])('still requires the complete hyphenated Unit name %s in the quote', async (name, quote, signal) => {
  const unit: Unit = { id: 'complete-hyphenated-name', kind: 'factual', text: `The ${name} method was evaluated.`, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.units).toEqual([])
  expect(result.report.units[0].attempts[0].checks).toContainEqual({
    check: 'deterministic', passed: false, issues: [`Not in quoted evidence: ${signal}`],
  })
})

test.each(['Xu et al. (2021)', 'Wu (2020)', 'Ng et al.'])('checks a sentence-initial author attribution: %s', async (author) => {
  const quote = 'The study by Chen used 12 participants in 2020 and 2021.'
  const unit: Unit = { id: 'initial-author', kind: 'factual', text: `${author} used 12 participants.`, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.report.units[0].attempts[0].deterministicIssues).toContainEqual({
    rule: 'proper-name', detail: `Not in quoted evidence: ${author.split(' ')[0].toLowerCase()}`,
  })
})

test.each(['The study was reported by X\uFFFE\nu in 2021.', 'The study was reported by X-\nu in 2021.'])(
  'normalises PDF artifacts before checking a quoted author: %s', async (quote) => {
    const unit: Unit = { id: 'normalised-author', kind: 'factual', text: 'Xu (2021) reported the study.', citations: [
      { sourceId: 'source', passage: { page: 1, text: quote }, quote },
    ] }
    expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
  },
)

test('does not treat an ordinary sentence-initial word as a proper name', async () => {
  const quote = 'The method uses 12 participants.'
  const unit: Unit = { id: 'opening', kind: 'factual', text: quote, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
})

test.each([
  ['per target', 'per query; queries were logged'],
  ['per 100 queries', 'per 100 targets; queries were logged'],
  ['per day', 'per week; days were measured'],
])('compares the noun in rate expression "%s" with the quoted rate unit', async (claimedRate, quoteRate) => {
  const quote = `The rate was $0.07 ${quoteRate}.`
  const unit: Unit = { id: 'rate-unit', kind: 'factual', text: `The rate was $0.07 ${claimedRate}.`, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  const result = await groundUnits([unit], supported, { repair: false })
  expect(result.report.units[0].attempts[0].checks).toContainEqual(expect.objectContaining({
    check: 'deterministic', passed: false,
  }))
})

test('accepts a rate expression when the quote uses its plural form', async () => {
  const quote = 'The rate was $0.07 per queries.'
  const unit: Unit = { id: 'rate-plural', kind: 'factual', text: 'The rate was $0.07 per query.', citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
})

test.each([
  ['The cost was $2 per request, with 4 seconds per 100 requests.', 'The cost was $2 per batch, with 4 seconds per 100 requests.', false],
  ['The cost was $2 per request.', 'The cost was $2 per requests.', true],
  ['The report compares results per region.', 'The report compares results for each region.', true],
  ['The rate was 4 seconds per 100 targets.', 'The rate was 4 seconds per 100 tar-\ngets.', true],
  ['The rate was 4 seconds per 100 targets.', 'The rate was 4 seconds per 100 tar\uFFFE\ngets.', true],
])('checks quantitative rate denominators without treating distributive wording as a rate: %s', async (text, quote, passes) => {
  const unit: Unit = { id: 'rate-context', kind: 'factual', text, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  expect((await groundUnits([unit], supported, { repair: false })).units).toHaveLength(passes ? 1 : 0)
})

test.each(['every', 'all', 'always', 'never', 'any', 'inevitably', 'consistently', 'invariably'])(
  'flags unsupported universal quantifier %s', async (quantifier) => {
    const quote = 'The method can improve performance in some cases.'
    const unit: Unit = { id: 'scope', kind: 'factual', text: `The method ${quantifier} improves performance.`, citations: [
      { sourceId: 'source', passage: { page: 1, text: quote }, quote },
    ] }
    const result = await groundUnits([unit], supported, { repair: false })
    expect(result.report.units[0].attempts[0].checks).toContainEqual(expect.objectContaining({
      check: 'deterministic', passed: false,
    }))
  },
)

test.each([
  ['Every participant completed the task.', 'Every participant completed the task.'],
  ['All participants completed the task.', 'Every participant completed the task.'],
])('accepts supported universal scope in "%s"', async (claim, quote) => {
  const unit: Unit = { id: 'supported-scope', kind: 'factual', text: claim, citations: [
    { sourceId: 'source', passage: { page: 1, text: quote }, quote },
  ] }
  expect((await groundUnits([unit], supported, { repair: false })).units).toEqual([unit])
})
