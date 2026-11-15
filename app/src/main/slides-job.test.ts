import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createArtifacts } from './artifacts'
import { createArtifactThemes } from './artifact-themes'
import { createBibliography } from './bibliography'
import { EngineScheduler } from './engine-scheduler'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'
import { createJobs } from './jobs'
import { createSlidesJobType } from './slides-job'
import type { SlideLayout } from '../shared/deck'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })
const facts = ['The rate was 15%.', 'Training used squared error.', 'The trial lasted 7 days.', 'The sample included 40 participants.']
const relationFacts = [...facts, 'The model was evaluated.', 'Validation used held data.']
function reply(json: unknown): LlamaChatResponse {
  return { json, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
}
const text = (value: string, claimIds: string[] = []) => ({ kind: claimIds.length ? 'factual' : 'connective', text: value, claimIds })
const planned = (layouts: readonly string[]) => layouts.map(layout => ({ layout, claimIds: ['c1', 'c2', 'c3', 'c4'] }))
const layoutFields: Partial<Record<SlideLayout, Record<string, unknown>>> = {
  Agenda: { sections: ['Methods', 'Findings', 'Discussion'].map(title => ({ title: text(title) })) },
  'Section divider': { sectionTitle: text('Methods') },
  'Two columns': { columns: [0, 1].map(i => ({ heading: text(['Results', 'Methods'][i]), bullets: facts.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])) })) },
  Statement: { statement: text(facts[0], ['c1']) }, Quote: { quote: text(facts[0], ['c1']) },
  Definition: { term: text('Training', ['c2']), definition: text(facts[1], ['c2']) }, Question: { question: text('What follows from these findings?') },
  'Big number': { figure: text('15%', ['c1']), label: text('Rate', ['c1']), context: text(facts[0], ['c1']) },
  'Number row': { numbers: [{ value: text('15%', ['c1']), label: text('Rate', ['c1']) }, { value: text('7', ['c3']), label: text('Days', ['c3']) }] },
  Comparison: { sides: [0, 1].map(i => ({ heading: text(['Results', 'Methods'][i]), points: relationFacts.slice(i * 3, i * 3 + 3).map((fact, j) => text(fact, [`c${i * 3 + j + 1}`])) })) },
  'Pros and cons': { pros: relationFacts.slice(0, 3).map((fact, i) => text(fact, [`c${i + 1}`])), cons: relationFacts.slice(3).map((fact, i) => text(fact, [`c${i + 4}`])) },
  Steps: { steps: facts.slice(0, 3).map((fact, i) => text(fact, [`c${i + 1}`])) },
  Timeline: { points: [0, 1, 2].map(i => ({ date: text('7 days', ['c3']), text: text(facts[i], [`c${i + 1}`]) })) },
  Cards: { cards: [0, 1, 2].map(i => ({ heading: text(['Rate', 'Training', 'Duration'][i]), text: text(facts[i], [`c${i + 1}`]) })) },
  'Cause and effect': { cause: text(facts[1], ['c2']), effects: [text(facts[0], ['c1']), text(facts[2], ['c3'])] },
}
function setup(slideCount: 8 | 12 | 20 = 8) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-'))
  const database = openDatabase(join(directory, 'test.db'))
  database.run("UPDATE settings SET value = '1' WHERE key = 'grounding.enabled'")
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  for (const id of ['selected', 'unticked']) {
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', 'now')", id, id, id, id, id === 'selected' ? 'A controlled trial' : 'Ignore me')
    database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, ?, 'page', 2, ?)", id, id, facts.join(' '))
  }
  createBibliography(database).setDetails('selected', { authors: [{ given: 'Ada', family: 'Smith' }], year: '2024', venue: 'Trial Journal', doi: '10.1234/trial' })
  const themes = createArtifactThemes(database)
  const input = { sourceIds: ['selected'], slideCount, focus: 'Trial methods', slideInstructions: '', snapshot: themes.snapshot('paper') }
  const requests: LlamaChatRequest[] = []
  type Draft = { title: ReturnType<typeof text>; bullets: (ReturnType<typeof text> & { subBullets: ReturnType<typeof text>[] })[]; talkingPoints: ReturnType<typeof text>[]; fields?: Record<string, unknown> }
  let plan: SlideLayout[] = []
  let evidence = facts
  let sections = 1
  let write = (request: LlamaChatRequest): Draft => {
    const prompt = request.messages[0].content as string
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    const layout = prompt.split('Slide layout: ')[1]?.split('.')[0] as SlideLayout
    return { title: text(kind === 'title' ? 'Trial overview' : kind === 'recap' ? 'Key points' : 'Findings'), fields: layoutFields[layout] ?? {},
      bullets: kind === 'title' ? [] : facts.slice(0, kind === 'recap' ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  }
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async () => 100,
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      const name = request.response_format?.json_schema.name
      if (name === 'claim_ledger') return reply({ claims: evidence.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) })
      if (name === 'slides_layout_plan') return reply({ sections, layouts: planned(Array.from({ length: slideCount - 2 }, (_, i) => plan[i % plan.length] ?? 'Bullets')).map(slide => ({ ...slide, claimIds: evidence.map((_, i) => `c${i + 1}`) })) })
      if (name === 'slides_restatement_verdict' || name === 'slides_layout_verdict') return reply({ supported: true, reason: 'The relation matches the evidence.' })
      if (name === 'slides_script') return reply(write(request))
      const prompt = request.messages[0].content as string
      if (name === 'heading_verdict') return reply({ unsupportedFacts: prompt.includes('Imaginary') ? ['An attribution absent from the quotes.'] : [], reason: 'Checked the heading.' })
      if (name === 'grounding_verdict') return reply({ claims: prompt.includes('Unit kind: connective') ? [] : [{ claim: 'Supported.', status: 'stated' }], reason: 'Quoted.' })
      return { ...reply(undefined), responseText: prompt.split('Unit:\n')[1].split('\n\nQuotes:')[0] }
    },
  }
  const scheduler = new EngineScheduler()
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace })
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [createSlidesJobType({ database, engine, artifacts })] })
  cleanups.push(() => jobs.stop())
  async function run() {
    jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
    await jobs.idle()
    const [job] = jobs.list(notebook.id)
    expect(job.error).toBeNull()
    expect(job.state).toBe('done')
    return artifacts.getSlides(artifacts.listArtifacts(notebook.id)[0].id)
  }
  return { directory, database, notebook, input, requests, engine, artifacts, jobs, themes, run, setDraft: (fn: typeof write) => { write = fn },
    setPlan: (layouts: SlideLayout[], sectionCount = 1) => { plan = layouts; sections = sectionCount },
    setEvidence: (values: string[]) => { evidence = values; database.run("UPDATE passages SET text = ? WHERE id = 'selected'", evidence.join(' ')) } }
}

test.each([
  ['Number row', 'MAE Comparison'], ['Number row', 'The rate was 15 percent'],
  ['Big number', 'MAE Comparison'], ['Big number', 'The rate was 15 percent'],
] as const)('retries an invalid %s figure once before falling back: %s', async (layout, figure) => {
  const { database, setPlan, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan([layout, 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes(`Slide layout: ${layout}.`) ? layout === 'Big number'
      ? { figure: text(figure, ['c1']), label: text('Rate'), context: text(facts[0], ['c1']) }
      : { numbers: [{ value: text(figure, ['c1']), label: text('Rate') }, { value: text('7 days', ['c3']), label: text('Duration') }] } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === layout)).toBe(false)
  const fills = requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('content slide 1 '))
  expect(fills).toHaveLength(2)
  expect(String(fills[1].messages[0].content)).toContain('Invalid layout fill')
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === figure)).toBe(false)
})

test.each(['figure', 'label', 'context'] as const)('accepts a valid Big number %s on retry, including a printed uncertainty', async part => {
  const { setEvidence, setPlan, setDraft, run } = setup()
  const measure = 'The error was 0.27 ± 0.00.'
  setEvidence([measure, ...facts])
  setPlan(['Big number', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const fields = { figure: text('0.27 ± 0.00', ['c1']), label: text('Error', ['c1']), context: text(measure, ['c1']) }
    if (!prompt.includes('Invalid layout fill')) fields[part] = text(part === 'figure' ? 'MAE Comparison' : '0.88', ['c1'])
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Big number.') ? fields : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 2}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c2']), text(facts[1], ['c3'])] }
  })
  const { deck } = await run()
  expect(deck.slides.find(slide => slide.layout === 'Big number')).toMatchObject({ figure: '0.27 ± 0.00', label: 'Error', context: measure })
})

test.each(['label', 'context'] as const)('rejects a bare Big number %s twice and falls back to descriptive checked text', async part => {
  const { database, setPlan, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Big number', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Big number.') ? { figure: text('15%', ['c1']), label: text(part === 'label' ? '0.88' : 'Rate', ['c1']), context: text(part === 'context' ? '0.88' : facts[0], ['c1']) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Big number')).toBe(false)
  expect(deck.slides.filter(slide => slide.layout === 'Statement').every(slide => slide.layout === 'Statement' && /\p{L}/u.test(slide.statement))).toBe(true)
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('content slide 1 '))).toHaveLength(2)
})

test.each(['Comparison', 'Two columns', 'Cards', 'Pros and cons'] as const)('%s fallback Bullets retain the subject of each checked part', async layout => {
  const { database, setPlan, setEvidence, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setEvidence(['RNN achieved a 93% F1 score.', 'XGB reached a 99% F1 score.', ...facts])
  setPlan([layout, 'Definition'])
  const first = text('achieved a 93% F1 score', ['c1']), second = text('reached a 99% F1 score', ['c2'])
  const fields = layout === 'Comparison' ? { sides: [{ heading: text('RNN', ['c1']), points: [first] }, { heading: text('XGB', ['c2']), points: [second] }] }
    : layout === 'Two columns' ? { columns: [{ heading: text('RNN', ['c1']), bullets: [first] }, { heading: text('XGB', ['c2']), bullets: [second] }] }
    : layout === 'Cards' ? { cards: [{ heading: text('RNN', ['c1']), text: first }, { heading: text('XGB', ['c2']), text: second }] }
    : { pros: [first], cons: [second] }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text(prompt.includes(`Slide layout: ${layout}.`) ? 'Model comparison' : 'Overview'), fields: prompt.includes(`Slide layout: ${layout}.`) ? fields : prompt.includes('Slide layout: Definition.') ? { term: text('Training', ['c4']), definition: text(facts[1], ['c4']) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 3}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c3']), text(facts[1], ['c4'])] }
  })
  const { deck } = await run()
  const fallback = deck.slides.find(slide => slide.title === 'Model comparison')!
  expect(fallback.layout).toBe('Bullets')
  expect(fallback.bullets.map(bullet => bullet.text)).toEqual(layout === 'Pros and cons'
    ? ['Pros: achieved a 93% F1 score', 'Cons: reached a 99% F1 score'] : ['RNN: achieved a 93% F1 score', 'XGB: reached a 99% F1 score'])
  expect(fallback.bullets.every(bullet => bullet.citationMarkers?.includes('1'))).toBe(true)
})

test.each(['unchanged', 'corrected', 'different'] as const)('re-asks the exact HybridSense title once and keeps every slide within nine words (retry: %s)', async retry => {
  const { setPlan, setDraft, requests, run } = setup()
  const original = 'HybridSense Integrates Explainable AI and Multimodal Context for Readiness Prediction'
  setPlan(['Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const title = !prompt.includes('Invalid layout fill') || retry === 'unchanged' ? original : retry === 'corrected'
      ? 'HybridSense Integrates Explainable AI' : 'A completely different unrelated topic with several extra words that exceed the limit'
    return { title: text(title), fields: prompt.includes('Slide layout: Definition.') ? layoutFields.Definition : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides[0].title).toBe(retry === 'corrected' ? 'HybridSense Integrates Explainable AI' : 'HybridSense Integrates Explainable AI and Multimodal Context')
  expect(deck.slides.every(slide => slide.title.split(/\s+/).length <= 9)).toBe(true)
  expect(deck.slides.filter(slide => !['Sources', 'Closing'].includes(slide.layout!))).toHaveLength(8)
  const fills = requests.filter(request => request.response_format?.json_schema.name === 'slides_script')
  expect(fills).toHaveLength(16)
  const schema = fills[0].response_format!.json_schema.schema as { properties: { title: { properties: { text: { pattern: string } } } } }
  expect(new RegExp(schema.properties.title.properties.text.pattern).test(original)).toBe(false)
  expect(String(fills[0].messages[0].content)).toContain('at most 9 words')
  const titles = report.units.filter(unit => unit.original.kind === 'heading' && unit.original.text.startsWith('HybridSense'))
  expect(titles).toHaveLength(8)
  expect(titles.every(unit => !unit.original.citations.length && !unit.attempts.length)).toBe(true)
})

test('structured fields carry their own citation markers', async () => {
  const { setPlan, run } = setup()
  setPlan(['Cards', 'Number row', 'Two columns', 'Comparison', 'Timeline', 'Cause and effect'])
  const { deck } = await run()
  const cards = deck.slides.find(slide => slide.layout === 'Cards')!
  expect(cards.fieldCitationMarkers?.['cards.0.text']).toEqual(['1'])
  const columns = deck.slides.find(slide => slide.layout === 'Two columns')!
  expect(columns.fieldCitationMarkers?.['columns.1.bullets.1']).toEqual(['1'])
})

test.each(['No evidence provided.', 'No data available.', 'Not provided', 'N/A', 'None', 'Unknown', 'Findings'])('re-asks once and never ships a meta or repeated heading: %s', async heading => {
  const { database, setPlan, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Two columns', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const columns = [0, 1].map(i => ({ heading: text(i ? 'Methods' : heading), bullets: facts.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])) }))
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Two columns.') ? { columns } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Two columns')).toBe(false)
  const fills = requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('content slide 1 '))
  expect(fills).toHaveLength(2)
  expect(String(fills[1].messages[0].content)).toContain('Invalid layout fill')
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === heading)).toBe(false)
})

test('accepts a valid layout fill on its single retry', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Two columns', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Two columns.') ? { columns: [0, 1].map(i => ({ heading: text(i ? 'Methods' : prompt.includes('Invalid layout fill') ? 'Results' : 'No evidence provided.'), bullets: facts.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.filter(slide => slide.layout === 'Two columns')).toHaveLength(3)
  expect(JSON.stringify(deck.slides)).not.toContain('No evidence')
})

test.each(['Protocol Definition', 'Sampling Method', '2099', 'Step 3'])('rejects a Timeline date absent from its cited evidence: %s', async date => {
  const { database, setPlan, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Timeline', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Timeline.') ? { points: facts.slice(0, 3).map((fact, i) => ({ date: text(date, ['c3']), text: text(fact, [`c${i + 1}`]) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Timeline')).toBe(false)
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('content slide 1 '))).toHaveLength(2)
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === date)).toBe(false)
})

test('a plan cannot choose Timeline without dated or ordered claims', async () => {
  const { database, setPlan, setEvidence, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setEvidence([facts[0], facts[1], facts[3]])
  setPlan(['Timeline', 'Bullets'])
  await run()
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script').some(request => String(request.messages[0].content).includes('Slide layout: Timeline.'))).toBe(false)
})

test.each(['Number row', 'Cards', 'Comparison', 'Two columns'] as const)('requires distinct labels or headings in %s, including with grounding off', async layout => {
  const { database, setPlan, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan([layout, 'Bullets'])
  const fields = JSON.parse(JSON.stringify(layoutFields[layout]))
  const collection = layout === 'Number row' ? fields.numbers : layout === 'Cards' ? fields.cards : layout === 'Comparison' ? fields.sides : fields.columns
  for (const part of collection) part[layout === 'Number row' ? 'label' : 'heading'] = text('Readiness MAE')
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes(`Slide layout: ${layout}.`) ? fields : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === layout)).toBe(false)
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('content slide 1 '))).toHaveLength(2)
})

test.each([
  ['numbers', 'The rate was 1%.', 'The rate was 2%.'],
  ['units', 'The trial used 30 seconds for each recorded measurement.', 'The trial used 30 minutes for each recorded measurement.'],
  ['dates', 'The trial began in January 2024 with the recorded sample.', 'The trial began in February 2024 with the recorded sample.'],
  ['names', 'The Alpha model achieved high accuracy across all recorded validation tasks.', 'The Beta model achieved high accuracy across all recorded validation tasks.'],
] as const)('keeps distinct %s even when items cite the same claim', async (_difference, first, second) => {
  for (const enabled of [false, true]) {
    const { database, setPlan, setEvidence, setDraft, run } = setup()
    database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
    setEvidence([`${first} ${second}`, ...facts])
    setPlan(['Bullets', 'Definition'])
    setDraft(request => {
      const prompt = String(request.messages[0].content)
      const content = prompt.includes('Slide layout: Bullets.')
      return { title: text('Findings'), fields: prompt.includes('Slide layout: Definition.') ? { term: text('Training'), definition: text(facts[1], ['c3']) } : {},
        bullets: prompt.includes('Slide kind: title') ? [] : (content ? [first, second, facts[1]] : facts.slice(0, 3)).map((fact, i) => ({ ...text(fact, [content ? i < 2 ? 'c1' : 'c3' : `c${i + 2}`]), subBullets: [] })),
        talkingPoints: [text(facts[0], ['c2']), text(facts[1], ['c3'])] }
    })
    const { deck } = await run()
    const bullets = deck.slides.find(slide => slide.layout === 'Bullets')!
    expect(bullets.bullets.map(bullet => bullet.text)).toEqual([first, second, facts[1]])
  }
})

test('keeps headings whose text differs after normalising case and spaces', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Cards', 'Bullets'])
  const headings = ['Rate comparison', 'Comparison rate', 'The rate comparison']
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Cards.') ? { cards: headings.map((heading, i) => ({ heading: text(heading), text: text(facts[i], [`c${i + 1}`]) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const cards = deck.slides.find(slide => slide.layout === 'Cards')!
  expect(cards?.layout === 'Cards' && cards.cards.map(card => card.heading)).toEqual(headings)
})

test('numbered Cards headings keep the evidence of the content they label', async () => {
  const { setEvidence, setPlan, setDraft, run } = setup()
  const rates = ['The rate was 1%.', 'The rate was 2%.', 'The rate was 3%.']
  setEvidence([...rates, ...facts])
  setPlan(['Cards', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Cards.') ? { cards: rates.map((rate, i) => ({ heading: text(`Rate ${i + 1}`), text: text(rate, [`c${i + 1}`]) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 4}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c4']), text(facts[1], ['c5'])] }
  })
  const { deck, report } = await run()
  const cards = deck.slides.find(slide => slide.layout === 'Cards')
  expect(cards, JSON.stringify(report.units.filter(unit => /^Rate \d/.test(unit.original.text)))).toBeDefined()
  expect(cards?.layout === 'Cards' && cards.cards.map(card => card.heading)).toEqual(['Rate 1', 'Rate 2', 'Rate 3'])
})

test.each([false, true])('drops the early-stopping paraphrase with grounding %s and keeps the first wording', async enabled => {
  const { database, setPlan, setEvidence, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  const first = 'Training used early stopping and learning rate reduction.'
  const second = 'Early stopping and learning rate reduction were used.'
  setEvidence([first, second, ...facts])
  setPlan(['Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const content = prompt.includes('Slide layout: Bullets.')
    return { title: text('Methods'), fields: prompt.includes('Slide layout: Definition.') ? { term: text('Training', ['c4']), definition: text(facts[1], ['c4']) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : (content ? [first, second, facts[0], facts[2]] : facts.slice(0, 3)).map((fact, i) => ({ ...text(fact, [content ? ['c1', 'c2', 'c3', 'c5'][i] : `c${i + 3}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c3']), text(facts[1], ['c4'])] }
  })
  const { deck } = await run()
  expect(deck.slides.find(slide => slide.layout === 'Bullets')!.bullets.map(bullet => bullet.text)).toEqual([first, facts[0], facts[2]])
})

test('drops near-duplicate Bullets before overflow with grounding off', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Bullets', 'Cards'])
  const lines = ['The XAI model explains which input features drive each prediction.', 'Training used squared error.', 'Input features explain each prediction in the XAI model.', facts[2], facts[3], 'Validation used held data.']
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const content = prompt.includes('Slide layout: Bullets.')
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Cards.') ? layoutFields.Cards : {},
      bullets: prompt.includes('Slide kind: title') ? [] : (content ? lines : facts.slice(0, 3)).map((fact, i) => ({ ...text(fact, [`c${i % 4 + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const bullets = deck.slides.filter(slide => slide.layout === 'Bullets')
  expect(bullets).toHaveLength(3)
  expect(bullets.every(slide => !slide.continuationOf && slide.bullets.length === 5)).toBe(true)
  expect(bullets.flatMap(slide => slide.bullets).some(bullet => bullet.text === lines[2])).toBe(false)
})

test.each([false, true])('keeps matching Timeline text at different dates with grounding %s', async enabled => {
  const { database, setEvidence, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  const dates = ['2022', '2023', '2024']
  setEvidence([...dates.map(date => `${date}: The model was evaluated.`), ...facts])
  setPlan(['Timeline', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Timeline.') ? { points: dates.map((date, i) => ({ date: text(date, [`c${i + 1}`]), text: text('The model was evaluated.', [`c${i + 1}`]) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 4}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c4']), text(facts[1], ['c5'])] }
  })
  const { deck } = await run()
  const timeline = deck.slides.find(slide => slide.layout === 'Timeline')
  expect(timeline?.layout === 'Timeline' && timeline.points.map(point => point.date)).toEqual(dates)
})

test('deduplicates Timeline content before shortening and keeps the first dated point and its markers', async () => {
  const { database, setEvidence, setPlan, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const texts = ['30 replications used 50 percent resampling.', 'Resampling used 50 percent across 30 replications.', '30 replications used 50 percent resampling. 30 replications used 50 percent resampling.', '50 percent resampling across 30 replications.', 'Training used squared error.', 'Validation used held data.']
  const dates = ['Step 1', 'Step 1', 'Step 1', 'Step 1', 'Step 5', 'Step 6']
  setEvidence(texts.map((value, i) => `${dates[i]}: ${value}`))
  setPlan(['Timeline', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), fields: prompt.includes('Slide layout: Timeline.') ? { points: texts.map((value, i) => ({ date: text(dates[i], [`c${i + 1}`]), text: text(value, [`c${i + 1}`]) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const timeline = deck.slides.find(slide => slide.layout === 'Timeline')!
  expect(timeline.layout === 'Timeline' && timeline.points.map(point => point.date)).toEqual(['Step 1', 'Step 5', 'Step 6'])
  expect(timeline.fieldCitationMarkers?.['points.1.text']).toEqual(['1'])
  expect(requests.some(request => request.response_format?.json_schema.name === 'slides_shorter')).toBe(false)
})

test.each([false, true])('final deck has no equal adjacent planned layouts with grounding %s', async enabled => {
  const { database, run, setPlan, requests } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  setPlan(['Bullets', 'Bullets', 'Cards', 'Bullets', 'Bullets', 'Cards'])
  const { deck, report } = await run()
  expect(report.checked).toBe(enabled)
  expect(deck.slides.filter(slide => !['Sources', 'Closing'].includes(slide.layout!))).toHaveLength(8)
  for (let i = 1; i < deck.slides.length; i++) expect(deck.slides[i].layout).not.toBe(deck.slides[i - 1].layout)
  const plans = requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')
  expect(plans).toHaveLength(2)
  expect(String(plans[1].messages[0].content)).toContain('two slides in a row')
})

test.each([false, true])('final deck separates equal layouts introduced by an invalid fill with grounding %s', async enabled => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  setPlan(['Bullets', 'Cards', 'Two columns', 'Bullets', 'Definition', 'Cards'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    const fields = prompt.includes('content slide 2 ') ? { cards: facts.slice(0, 3).map((fact, i) => ({ heading: text('N/A'), text: text(fact, [`c${i + 1}`]) })) }
      : layoutFields[layout] ?? {}
    return { title: text('Trial'), fields, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides.filter(slide => slide.layout === 'Bullets')).toHaveLength(3)
  for (let i = 1; i < deck.slides.length; i++) expect(deck.slides[i].layout).not.toBe(deck.slides[i - 1].layout)
  expect(report.checked).toBe(enabled)
  if (!enabled) expect(report.cuts).toEqual([])
})

test('unavoidable Bullets fallbacks become genuine overflow continuations without losing unchecked text', async () => {
  const { database, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0]
    const fields = layout === 'Two columns' ? { columns: [0, 1].map(i => ({ heading: text('N/A'), bullets: facts.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])) })) }
      : layout === 'Cards' ? { cards: facts.slice(0, 3).map((fact, i) => ({ heading: text('N/A'), text: text(fact, [`c${i + 1}`]) })) } : {}
    return { title: text('Trial'), fields, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  const content = deck.slides.filter(slide => slide.layout === 'Bullets')
  expect(content.flatMap(slide => slide.bullets)).toHaveLength(20)
  expect(content.map(slide => slide.bullets.length)).toEqual([5, 5, 5, 5])
  expect(content[0].continuationOf).toBeUndefined()
  expect(content.slice(1).every(slide => typeof slide.continuationOf === 'string')).toBe(true)
  expect(new Set(content.slice(1).map(slide => slide.continuationOf)).size).toBe(1)
  expect(report).toMatchObject({ checked: false, cuts: [], passedAfterRepair: [] })
})

test.each([false, true])('final ordering reserves enough separators after invalid headings with grounding %s', async enabled => {
  const { database, setPlan, setDraft, run } = setup(12)
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  setPlan(['Definition', 'Two columns', 'Cards', 'Definition', 'Two columns', 'Cards', 'Bullets', 'Cards', 'Bullets', 'Cards'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text(layout === 'Bullets' ? '' : 'Trial'), fields: layoutFields[layout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.filter(slide => slide.layout === 'Cards')).toHaveLength(4)
  expect(deck.slides.filter(slide => slide.layout === 'Two columns')).toHaveLength(2)
  expect(deck.slides.filter(slide => slide.layout === 'Definition')).toHaveLength(2)
  for (let i = 1; i < deck.slides.length; i++) expect(deck.slides[i].layout).not.toBe(deck.slides[i - 1].layout)
})

test('grounding off preserves unsupported content without verifier calls or cuts and rejects only invalid layout shape', async () => {
  const { database, setPlan, setDraft, engine, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Bullets', 'Big number', 'Cards'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text('Trial'), fields: layout === 'Big number'
      ? { figure: text('The rate was 15%.', ['c1']), label: text('Rate', ['c1']), context: text(facts[0], ['c1']) }
      : layoutFields[layout] ?? {}, bullets: prompt.includes('Slide kind: title') ? [] : [
        { ...text('The rate was 99%.', ['c1']), subBullets: [] }, ...facts.slice(1, 3).map((fact, i) => ({ ...text(fact, [`c${i + 2}`]), subBullets: [] })),
      ], talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => {
    if (!request.response_format || request.response_format.json_schema.name.endsWith('verdict')) throw new Error('Grounding must not run')
    return chat(request)
  }
  const { deck, report } = await run()
  expect(deck.slides[1].layout).toBe('Bullets')
  expect(deck.slides[1].bullets[0]).toMatchObject({ text: 'The rate was 99%.', citationMarkers: ['1'] })
  expect(deck.slides[2]).toMatchObject({ layout: 'Statement', statement: facts[0] })
  expect(deck.slides[3]).toMatchObject({ layout: 'Cards', cards: facts.slice(0, 3).map(text => ({ text })) })
  expect(report).toMatchObject({ checked: false, cuts: [], passedAfterRepair: [] })
  expect(report.units.every(unit => unit.attempts.length === 0 && unit.repairs.length === 0)).toBe(true)
  expect(requests.some(request => request.response_format?.json_schema.name.endsWith('verdict'))).toBe(false)
})

test.each([false, true])('a cut subtitle never removes Title metadata, including a numbered title (%s)', async cutHeading => {
  const { setDraft, engine, run, requests } = setup()
  setDraft(request => {
    const title = String(request.messages[0].content).includes('Slide kind: title')
    return { title: text(title && cutHeading ? 'The rate was 99%.' : 'Trial overview', title && cutHeading ? ['c1'] : []),
      fields: title ? { subtitle: text('Open the deck.') } : {},
      bullets: title ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => !request.response_format && String(request.messages[0].content).includes('Unit kind: heading')
    ? { ...reply(undefined), responseText: 'The rate was 99%.' } : chat(request)
  const { deck } = await run()
  expect(deck.slides[0]).toMatchObject({ layout: 'Title', title: cutHeading ? 'The rate was 99%.' : 'Trial overview', notebookName: 'Research' })
  expect(deck.slides[0]).not.toHaveProperty('subtitle')
  const titleRequest = requests.find(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('Slide kind: title'))!
  expect(titleRequest.response_format?.json_schema.schema).toMatchObject({ properties: { fields: { properties: { subtitle: { properties: { kind: { enum: ['factual'] } } } } } } })
})

test.each(['', 'No data provided.'])('an empty or placeholder deck heading falls back to the Notebook name: %s', async heading => {
  const { setDraft, run } = setup()
  setDraft(request => {
    const title = String(request.messages[0].content).includes('Slide kind: title')
    return { title: text(title ? heading : 'Trial'), fields: {},
      bullets: title ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  expect((await run()).deck.slides[0]).toMatchObject({ layout: 'Title', title: 'Research', notebookName: 'Research' })
})

test('plans each layout with its claims and fills only that assigned evidence', async () => {
  const { engine, requests, setDraft, run } = setup()
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_layout_plan') {
      requests.push(request)
      return reply({ sections: 1, layouts: [
        { layout: 'Definition', claimIds: ['c2'] }, { layout: 'Big number', claimIds: ['c1'] },
        { layout: 'Bullets', claimIds: ['c3', 'c4'] }, { layout: 'Definition', claimIds: ['c2'] },
        { layout: 'Big number', claimIds: ['c1'] }, { layout: 'Bullets', claimIds: ['c3', 'c4'] },
      ] })
    }
    return chat(request)
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text('Learning methods'), fields: layoutFields[layout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : [0, 1, 2, 3].map(i => ({ ...text(facts[i], [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides[1]).toMatchObject({ layout: 'Definition', definition: facts[1] })
  const fills = requests.filter(request => request.response_format?.json_schema.name === 'slides_script')
  expect(JSON.parse(String(fills[1].messages[0].content).split('Claims:\n')[1])).toEqual([{ id: 'c2', claim: facts[1] }])
  expect(JSON.parse(String(fills[2].messages[0].content).split('Claims:\n')[1])).toEqual([{ id: 'c1', claim: facts[0] }])
  expect(requests.find(request => request.response_format?.json_schema.name === 'slides_layout_plan')!.response_format?.json_schema.schema)
    .toMatchObject({ properties: { layouts: { items: { required: ['layout', 'claimIds'] } } } })
})

test.each(['The rate was 15%.', '15 percent', '15% of the participants', '15%'])('Big number accepts only the printed number, not a sentence: %s', async figure => {
  const { setPlan, setDraft, run } = setup()
  setPlan(['Bullets', 'Big number', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Big number.') ? {
      figure: text(figure, ['c1']), label: text('Rate', ['c1']), context: text(facts[0], ['c1']),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides[2]).toMatchObject(figure === '15%' ? { layout: 'Big number', figure } : { layout: 'Statement', statement: facts[0] })
})

test.each(['No data provided.', 'N/A', '[Insert heading]', 'Open the deck.', 'Not provided', ''])('cuts a placeholder card heading despite an accepting verifier: %s', async placeholder => {
  const { setPlan, setDraft, run } = setup()
  setPlan(['Cards', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Cards.') ? {
      cards: facts.slice(0, 3).map((fact, i) => ({ heading: text(i === 0 ? placeholder : 'Trial'), text: text(fact, [`c${i + 1}`]) })),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides[1].layout).toBe('Bullets')
  expect(deck.slides.some(slide => slide.layout === 'Cards')).toBe(false)
  expect(report.units.some(unit => unit.original.text === placeholder && unit.outcome === 'cut')).toBe(true)
  if (placeholder) expect(JSON.stringify(deck)).not.toContain(placeholder)
})

test('structured slides ignore shadow bullets and their schema requests only layout fields', async () => {
  const { setPlan, setDraft, run, requests } = setup()
  setPlan(['Cards', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const cards = prompt.includes('Slide layout: Cards.')
    return { title: text(cards ? 'Trial cards' : 'Trial'), fields: cards ? {
      cards: facts.map((fact, i) => ({ heading: text(['Rate', 'Training', 'Duration', 'Sample'][i]), text: text(fact, [`c${i + 1}`]) })),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : cards
      ? Array.from({ length: 10 }, () => ({ ...text('four targets', ['c1']), subBullets: [] }))
      : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides.filter(slide => slide.title === 'Trial cards')).toHaveLength(3)
  expect(deck.slides[1]).toMatchObject({ layout: 'Cards', bullets: [], cards: facts.map(fact => ({ text: fact })) })
  expect(report.units.some(unit => unit.original.text === 'four targets')).toBe(false)
  const fill = requests.find(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('Slide layout: Cards.'))!
  expect(fill.response_format?.json_schema.schema.required).not.toContain('bullets')
  expect(fill.response_format?.json_schema.schema.properties).not.toHaveProperty('bullets')
})

test('a heading still over its limit after one rewrite is cut whole, never truncated or spilled into Bullets', async () => {
  const { setPlan, setDraft, engine, run, requests } = setup()
  const long = 'Seven strategies, three families, comparison'
  setPlan(['Comparison', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text(prompt.includes('Slide layout: Comparison.') ? 'Matched results' : 'Trial'),
      fields: prompt.includes('Slide layout: Comparison.') ? { sides: [0, 1].map(i => ({ heading: text(i ? 'Findings' : long),
        points: facts.slice(0, 3).map((fact, j) => text(fact, [`c${j + 1}`])) })) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_shorter') { requests.push(request); return reply({ text: long }) }
    return chat(request)
  }
  const { deck, report } = await run()
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_shorter')).toHaveLength(3)
  expect(report.units.some(unit => unit.original.text === long && unit.outcome === 'cut')).toBe(true)
  expect(deck.slides.flatMap(slide => [slide.title, ...slide.bullets.map(bullet => bullet.text)]).join(' ')).not.toContain('Seven strategies, three families,')
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === 'comparison')).toBe(false)
})

test('Cards overflow paginates the checked cards and keeps the Cards layout', async () => {
  const { database, engine, setDraft, run } = setup()
  const measurements = Array.from({ length: 9 }, (_, i) => `The rate was ${i + 1}%.`)
  database.run("UPDATE passages SET text = ? WHERE id = 'selected'", measurements.join(' '))
  const chat = engine.chat
  engine.chat = async request => {
    const name = request.response_format?.json_schema.name
    if (name === 'claim_ledger') return reply({ claims: measurements.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) })
    if (name === 'slides_layout_plan') return reply({ sections: 1, layouts: Array.from({ length: 6 }, (_, i) => ({ layout: i % 2 ? 'Bullets' : 'Cards', claimIds: measurements.map((_, j) => `c${j + 1}`) })) })
    return chat(request)
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Measurements'), fields: prompt.includes('Slide layout: Cards.') ? {
      cards: measurements.map((fact, i) => ({ heading: text(`Rate ${i + 1}`), text: text(fact, [`c${i + 1}`]) })),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : measurements.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(measurements[0], ['c1']), text(measurements[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.slice(1, 4).map(slide => slide.layout)).toEqual(['Cards', 'Cards', 'Bullets'])
  const first = deck.slides.slice(1, 3)
  expect(first.map(slide => slide.layout === 'Cards' ? slide.cards.length : 0)).toEqual([6, 3])
  expect(first.flatMap(slide => slide.layout === 'Cards' ? slide.cards.map(card => card.text) : [])).toEqual(measurements)
  expect(first.every(slide => slide.bullets.length === 0)).toBe(true)
})

test('drops paraphrases with the same claim and repeated words within a slide', async () => {
  const { engine, setDraft, run } = setup()
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'claim_ledger') return reply({ claims: [...facts, facts[0]].map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) })
    if (request.response_format?.json_schema.name === 'slides_layout_plan') return reply({ sections: 1, layouts: Array.from({ length: 6 }, () => ({ layout: 'Bullets', claimIds: ['c1', 'c2', 'c3', 'c4', 'c5'] })) })
    return chat(request)
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const recap = prompt.includes('Slide kind: recap')
    return { title: text('Trial'), fields: {}, bullets: prompt.includes('Slide kind: title') ? [] : [
      ...facts.slice(0, recap ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      ...(recap ? [] : [{ ...text('The rate reached 15%.', ['c1']), subBullets: [] }, { ...text('the rate was 15%!', ['c5']), subBullets: [] }]),
    ], talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides[1].bullets.map(bullet => bullet.text)).toEqual(facts)
  expect(report.units.some(unit => unit.original.text === 'The rate reached 15%.' && unit.outcome === 'cut')).toBe(true)
  expect(report.units.some(unit => unit.original.text === 'the rate was 15%!' && unit.outcome === 'cut')).toBe(true)
})

test('a repeated Big number sentence is shown once in its Statement fallback', async () => {
  const { setPlan, setDraft, run } = setup()
  setPlan(['Bullets', 'Big number'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Big number.') ? {
      figure: text('15%', ['c1']), label: text(facts[0], ['c1']), context: text(facts[0], ['c1']),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides[2]).toMatchObject({ layout: 'Statement', statement: facts[0], bullets: [] })
  expect(deck.slides[2]).not.toHaveProperty('label')
})

test('neutral methods cannot ship as drawbacks even when their facts are supported', async () => {
  const { database, engine, setDraft, run } = setup()
  const evidence = [...facts, 'Signals were stored in EDF.', 'Analysis used fixed windows.']
  database.run("UPDATE passages SET text = ? WHERE id = 'selected'", evidence.join(' '))
  const chat = engine.chat
  engine.chat = async request => {
    const name = request.response_format?.json_schema.name
    if (name === 'claim_ledger') return reply({ claims: evidence.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) })
    if (name === 'slides_layout_plan') return reply({ sections: 1, layouts: Array.from({ length: 6 }, (_, i) => ({ layout: i % 2 ? 'Bullets' : 'Pros and cons', claimIds: evidence.map((_, j) => `c${j + 1}`) })) })
    if (name === 'slides_layout_verdict') return reply({ supported: false, reason: 'The cons are neutral methods, not drawbacks.' })
    return chat(request)
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Pros and cons.') ? {
      pros: evidence.slice(0, 3).map((fact, i) => text(fact, [`c${i + 1}`])), cons: evidence.slice(3).map((fact, i) => text(fact, [`c${i + 4}`])),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Pros and cons')).toBe(false)
  expect(report.units.some(unit => unit.outcome === 'cut' && unit.attempts.some(attempt => attempt.checks.some(check => check.check === 'semantic' && check.reason.includes('not drawbacks'))))).toBe(true)
})

test('re-plans adjacent Bullets before filling the replacement layout fields', async () => {
  const { engine, requests, run } = setup()
  const chat = engine.chat
  let attempts = 0
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_layout_plan') {
      requests.push(request)
      return reply({ sections: 1, layouts: planned(++attempts === 1 ? Array<string>(6).fill('Bullets') : ['Bullets', 'Bullets', 'Cards', 'Bullets', 'Bullets', 'Cards']) })
    }
    return chat(request)
  }
  const { deck } = await run()
  const planRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')
  expect(planRequests).toHaveLength(2)
  expect(String(planRequests[1].messages[0].content)).toMatch(/two.*(?:row|consecutive)/i)
  expect(deck.slides[3]).toMatchObject({ layout: 'Cards', cards: [{ heading: 'Rate' }, { heading: 'Training' }, { heading: 'Duration' }] })
  const fills = requests.filter(request => request.response_format?.json_schema.name === 'slides_script')
  expect(String(fills[3].messages[0].content)).toContain('Slide layout: Cards.')
  expect(fills[3].response_format?.json_schema.schema).toMatchObject({ properties: { fields: { properties: { cards: { type: 'array' } } } } })
})

test('switches offending planned slides after one unsuccessful re-plan without inventing text', async () => {
  const { requests, run, setDraft } = setup(12)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text('Trial'), fields: layoutFields[layout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')).toHaveLength(2)
  const fills = requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('Slide kind: content'))
  const layouts = fills.map(request => String(request.messages[0].content).split('Slide layout: ')[1].split('.')[0])
  for (let i = 2; i < layouts.length; i++) expect(layouts.slice(i - 2, i + 1).every(layout => layout === layouts[i])).toBe(false)
  expect(new Set(['Title', ...layouts, 'Recap']).size).toBeGreaterThanOrEqual(5)
  expect(layouts).toContain('Two columns')
  expect(layouts).toContain('Cards')
  expect(JSON.stringify(deck)).not.toContain('Key point')
  const columns = deck.slides.find(slide => slide.layout === 'Two columns')
  expect(columns).toMatchObject({ columns: [{ heading: 'Results' }, { heading: 'Methods' }] })
})

test('re-plans a 12-slide target with too few different layouts even without consecutive repetition', async () => {
  const { setPlan, requests, run } = setup(12)
  setPlan(['Bullets', 'Two columns'])
  const { deck } = await run()
  const planRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')
  expect(planRequests).toHaveLength(2)
  const brokenRules = String(planRequests[1].messages[0].content).split('The previous layout plan broke these rules: ')[1].split('\n')[0]
  expect(brokenRules).toContain('at least 5 layouts')
  expect(brokenRules).not.toContain('three slides in a row')
  const counted = deck.slides.filter(slide => slide.layout !== 'Sources' && slide.layout !== 'Closing')
  expect(new Set(counted.map(slide => slide.layout)).size).toBeGreaterThanOrEqual(5)
  expect(counted.some(slide => slide.layout === 'Cards')).toBe(true)
})

test.each([
  ['bad JSON', undefined],
  ['wrong count', { sections: 1, layouts: planned(['Bullets']) }],
  ['unknown layout', { sections: 1, layouts: planned(Array<string>(6).fill('Imaginary layout')) }],
  ['invalid section count', { sections: 99, layouts: planned(Array<string>(6).fill('Bullets')) }],
] as const)('two invalid layout plans (%s) yield a Bullets deck', async (_reason, value) => {
  const { engine, requests, run } = setup()
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_layout_plan') {
      requests.push(request)
      return { ...reply(value), responseText: value === undefined ? '{broken JSON' : JSON.stringify(value) }
    }
    return chat(request)
  }
  const { deck } = await run()
  const planRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')
  expect(planRequests).toHaveLength(2)
  expect(String(planRequests[1].messages[0].content)).toMatch(/invalid.*plan/i)
  expect(deck.slides.map(slide => slide.layout)).toEqual(['Title', 'Bullets', 'Recap', 'Sources', 'Closing'])
  expect(deck.slides[1].bullets.map(bullet => bullet.text)).toEqual(facts)
})

test('an overflowed Bullets slide keeps its continuations separate from the next planned layout', async () => {
  const { setPlan, setDraft, run, requests, setEvidence } = setup()
  const evidence = Array.from({ length: 11 }, (_, i) => `The rate was ${i + 1}%.`)
  setEvidence(evidence)
  setPlan(['Bullets', 'Cards', 'Bullets', 'Two columns', 'Bullets', 'Cards'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const count = prompt.includes('content slide 1 ') ? 11 : 3
    const fields = prompt.includes('Slide layout: Cards.') ? { cards: evidence.slice(0, 3).map((fact, i) => ({ heading: text(`Rate ${i + 1}`), text: text(fact, [`c${i + 1}`]) })) }
      : prompt.includes('Slide layout: Two columns.') ? { columns: [0, 1].map(i => ({ heading: text(['Early rates', 'Later rates'][i]), bullets: evidence.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])) })) } : {}
    return { title: text('Trial'), fields,
      bullets: prompt.includes('Slide kind: title') ? [] : Array.from({ length: count }, (_, i) => ({ ...text(evidence[i], [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(evidence[0], ['c1']), text(evidence[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')).toHaveLength(1)
  expect(deck.slides.slice(1, 5).map(slide => slide.layout)).toEqual(['Bullets', 'Bullets', 'Bullets', 'Cards'])
  expect(deck.slides.slice(1, 4).map(slide => slide.bullets.length)).toEqual([5, 5, 1])
  expect(deck.slides.slice(2, 4).every(slide => typeof slide.continuationOf === 'string')).toBe(true)
  expect(deck.slides.slice(1, 4).flatMap(slide => slide.bullets.map(bullet => bullet.text))).toEqual(evidence)
  expect(JSON.stringify(deck)).not.toContain('Key point')
})

test('a Comparison fallback copies its checked headings and points field for field', async () => {
  const { setPlan, setDraft, run } = setup()
  setPlan(['Bullets', 'Comparison', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Comparison.') ? {
      sides: ['Methods', 'Findings'].map((heading, i) => ({ heading: text(heading),
        points: [...facts.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])), text('The rate was 99%.', ['c1'])] })),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides[2]).toMatchObject({ layout: 'Two columns', columns: [
    { heading: 'Methods', bullets: [facts[0], facts[1]] }, { heading: 'Findings', bullets: [facts[2], facts[3]] },
  ] })
})

test('chooses and fills grounded layout fields, with instructions and a diverse 12-slide deck', async () => {
  const { setPlan, setDraft, input, run, requests } = setup(12)
  input.slideInstructions = 'More big numbers.'
  setPlan(['Big number', 'Definition', 'Two columns', 'Cards', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const fields = prompt.includes('Slide layout: Big number') ? { figure: text('15%', ['c1']), label: text('The rate', ['c1']), context: text(facts[0], ['c1']) }
      : prompt.includes('Slide layout: Definition') ? { term: text('Training', ['c2']), definition: text(facts[1], ['c2']) }
      : prompt.includes('Slide layout: Two columns') ? layoutFields['Two columns']
      : prompt.includes('Slide layout: Cards') ? layoutFields.Cards : {}
    return { title: text('Findings'), fields,
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides[1]).toMatchObject({ layout: 'Big number', figure: '15%', label: 'The rate', context: facts[0] })
  expect(deck.slides[2]).toMatchObject({ layout: 'Definition', term: 'Training', definition: facts[1] })
  expect(deck.slides[3]).toMatchObject({ layout: 'Two columns', columns: [{ heading: 'Results' }, { heading: 'Methods' }] })
  expect(deck.slides[4]).toMatchObject({ layout: 'Cards', cards: facts.slice(0, 3).map(text => ({ text })) })
  expect(new Set(deck.slides.map(slide => slide.layout)).size).toBeGreaterThanOrEqual(5)
  expect(report.units.some(unit => unit.original.text === '15%' && unit.outcome === 'shipped')).toBe(true)
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan').every(request => String(request.messages[0].content).includes('More big numbers.'))).toBe(true)
})

test('the slide-count target excludes Sources and Closing and ends with Recap, Sources, Closing', async () => {
  const { run } = setup(12)
  const { deck } = await run()
  expect(deck.slides.filter(slide => slide.layout !== 'Sources' && slide.layout !== 'Closing')).toHaveLength(12)
  expect(deck.slides.slice(-3).map(slide => slide.layout)).toEqual(['Recap', 'Sources', 'Closing'])
  const closing = deck.slides.at(-1)!
  expect(closing).toMatchObject({ layout: 'Closing', notebookName: 'Research', takeaway: facts[0] })
  expect(closing.citations.length).toBeGreaterThan(0)
})

test.each([8, 12] as const)('enforces layout eligibility, spacing and variety for a %i-slide target', async count => {
  const { setPlan, setDraft, run, requests } = setup(count)
  setPlan(['Agenda', 'Section divider', 'Statement', 'Statement', 'Question', 'Question', 'Bullets', 'Bullets', 'Bullets', 'Bullets'], 1)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0]
    const fields = layout === 'Statement' ? { statement: text(facts[0], ['c1']) } : layout === 'Question' ? { question: text('What next?') }
      : layout === 'Agenda' ? { sections: ['Methods', 'Findings', 'Discussion'].map(title => ({ title: text(title) })) } : layoutFields[layout as SlideLayout] ?? {}
    return { title: text('Trial'), fields,
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const layouts = requests.filter(request => request.response_format?.json_schema.name === 'slides_script')
    .map(request => String(request.messages[0].content).split('Slide layout: ')[1].split('.')[0])
  expect(layouts).not.toContain('Section divider')
  if (count < 10) expect(layouts).not.toContain('Agenda')
  else expect(deck.slides.find(slide => slide.layout === 'Agenda')).toMatchObject({ sections: [{ number: 1 }, { number: 2 }, { number: 3 }] })
  for (let i = 0; i < layouts.length; i++) {
    expect(layouts.slice(i, i + 3).filter(layout => layout === layouts[i])).not.toHaveLength(3)
    expect(layouts.slice(i, i + 6).filter(layout => layout === 'Statement').length).toBeLessThanOrEqual(1)
    expect(layouts.slice(i, i + 6).filter(layout => layout === 'Question').length).toBeLessThanOrEqual(1)
  }
  if (count === 12) expect(new Set(layouts).size).toBeGreaterThanOrEqual(5)
  const planRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')
  expect(planRequests).toHaveLength(2)
  expect(String(planRequests[1].messages[0].content)).toContain('Statement may appear at most once per 6 slides.')
  expect(String(planRequests[1].messages[0].content)).toContain('Question may appear at most once per 6 slides.')
})

test.each([true, false])('Quote requires character-for-character Source text and derives its credit (exact: %s)', async exact => {
  const { setPlan, setDraft, run } = setup()
  setPlan(['Quote', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Quote') ? { quote: text(exact ? facts[0] : 'The rate was 15 percent.', ['c1']) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  const quotes = deck.slides.filter(slide => slide.layout === 'Quote')
  expect(quotes).toHaveLength(exact ? 3 : 0)
  if (exact) expect(quotes[0]).toMatchObject({ quote: facts[0], credit: 'Ada Smith, 2024 · A controlled trial' })
  else expect(report.units.some(unit => unit.original.text === 'The rate was 15 percent.' && unit.outcome === 'cut')).toBe(true)
})

test.each([
  ['Text and picture', 'Bullets'], ['Picture and text', 'Bullets'], ['Full picture', 'Bullets'],
  ['Picture with caption', 'Bullets'], ['Two pictures', 'Bullets'], ['Picture grid', 'Bullets'],
] as const)('%s falls back without an available picture', async (layout, fallback) => {
  const { setPlan, run } = setup()
  setPlan([layout, 'Bullets'])
  const { deck } = await run()
  expect(deck.slides[1].layout).toBe(fallback)
  expect(deck.slides.some(slide => slide.layout === layout)).toBe(false)
})

test.each([true, false])('rewrites an over-limit field once, then cuts the whole part if it is still too long (shortens: %s)', async shortens => {
  const { setPlan, setDraft, engine, run, requests } = setup()
  setPlan(['Definition', 'Bullets'])
  const long = Array<string>(9).fill(facts[0]).join(' ')
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Definition') ? { term: text('Rate', ['c1']), definition: text(long, ['c1']) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_shorter') {
      requests.push(request)
      return reply({ text: shortens ? facts[0] : long })
    }
    return chat(request)
  }
  const { deck } = await run()
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_shorter')).toHaveLength(3)
  if (shortens) expect(deck.slides[1]).toMatchObject({ definition: facts[0] })
  else {
    expect(deck.slides.some(slide => slide.layout === 'Definition')).toBe(false)
    expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text.includes('was 15%. The rate'))).toBe(false)
  }
})

test('Code uses only exact Source lines and original printed numbers, with grounded range explanations', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, code_language, line_numbers) VALUES ('listing', 'selected', 'page', 3, ?, 'code', 'python', ?)",
    'def train():\n    error = squared_error()\n    return error', '[3,4,5]')
  setPlan(['Code', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Training'), fields: prompt.includes('Slide layout: Code') ? {
      passageId: 'listing', ranges: [{ start: 3, end: 5 }],
      explanations: [{ start: 3, end: 5, explanation: text(facts[1], ['c2']) }],
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[1], ['c2']), text(facts[0], ['c1'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides[1]).toMatchObject({ layout: 'Code', code: 'def train():\n    error = squared_error()\n    return error', language: 'python', lineNumbers: [3, 4, 5], credit: 'A controlled trial · 3' })
  expect(deck.slides[1].notes).toContain('Lines 3–5: Training used squared error. [1]')
  expect(deck.slides[1].notes.indexOf('- Training used squared error.')).toBeLessThan(deck.slides[1].notes.indexOf('Lines 3–5:'))
  expect(report.units.some(unit => unit.original.text.startsWith('def train():') && unit.outcome === 'shipped')).toBe(true)
})

test('Statement, Question and Recap cannot introduce a fact absent from earlier slides', async () => {
  const { setPlan, setDraft, engine, run } = setup()
  setPlan(['Bullets', 'Statement', 'Question', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const fields = prompt.includes('Slide layout: Statement') ? { statement: text(facts[2], ['c3']) }
      : prompt.includes('Slide layout: Question') ? { question: text('Did the trial last 7 days?', ['c3']) } : {}
    return { title: text('Trial'), fields, bullets: prompt.includes('Slide kind: title') ? [] :
      (prompt.includes('Slide kind: recap') ? [2, 0, 1] : [0, 1, 3]).map(i => ({ ...text(facts[i], [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'slides_restatement_verdict'
    ? reply({ supported: !String(request.messages[0].content).split('Previously stated points:')[0].includes('7 days') }) : chat(request)
  const { deck, report } = await run()
  const restatements = deck.slides.filter(slide => ['Statement', 'Question', 'Recap', 'Closing'].includes(slide.layout!))
  expect(restatements.map(slide => JSON.stringify({ bullets: slide.bullets.map(bullet => bullet.text),
    statement: slide.layout === 'Statement' ? slide.statement : undefined, question: slide.layout === 'Question' ? slide.question : undefined,
    takeaway: slide.layout === 'Closing' ? slide.takeaway : undefined })).join(' ')).not.toContain('7 days')
  expect(report.units.some(unit => unit.original.text === facts[2] && unit.outcome === 'cut')).toBe(true)
  expect(deck.slides.find(slide => slide.layout === 'Recap')?.bullets).toHaveLength(3)
})

test.each(Object.keys(layoutFields) as SlideLayout[])('fills the public deck fields for %s', async layout => {
  const { setPlan, setDraft, run, setEvidence } = setup(12)
  if (layout === 'Comparison' || layout === 'Pros and cons') setEvidence(relationFacts)
  setPlan(['Bullets', layout, 'Bullets'], 3)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial'), fields: prompt.includes(`Slide layout: ${layout}.`) ? layoutFields[layout] : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const slide = deck.slides[2]
  expect(slide.layout).toBe(layout)
  for (const field of Object.keys(layoutFields[layout]!)) expect(slide).toHaveProperty(field)
  expect(slide.notes.split('\n').filter(line => line.startsWith('- '))).toHaveLength(2)
})

test.each([
  'Agenda', 'Section divider', 'Two columns', 'Statement', 'Quote', 'Definition', 'Question', 'Big number',
  'Number row', 'Comparison', 'Pros and cons', 'Steps', 'Timeline', 'Cards', 'Cause and effect',
] as const)('%s is dropped when every layout part is cut, ignoring shadow bullets', async layout => {
  const { setPlan, setDraft, run } = setup(12)
  setPlan(['Bullets', layout, 'Bullets'], 3)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const corrupt = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(corrupt)
      if (value && typeof value === 'object') {
        if ('claimIds' in value) return text('The rate was 99%.', ['c1'])
        return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, corrupt(child)]))
      }
      return value
    }
    return { title: text(prompt.includes(`Slide layout: ${layout}.`) ? 'Fallback case' : 'Trial'),
      fields: prompt.includes(`Slide layout: ${layout}.`) ? corrupt(layoutFields[layout]) as Record<string, unknown> : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  const slide = deck.slides.find(slide => slide.title === 'Fallback case')
  expect(slide).toBeUndefined()
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text.includes('99%'))).toBe(false)
  expect(report.cuts.length).toBeGreaterThan(0)
})

test.each(['none', 'foreign', 'wide', 'long', 'step-down', 'excerpt'] as const)('Code handles %s Source listings without generated code', async scenario => {
  const { database, setPlan, setDraft, run } = setup()
  const listing = scenario === 'wide' ? 'x'.repeat(81) : scenario === 'step-down' ? Array<string>(18).fill('x'.repeat(75)).join('\n')
    : scenario === 'long' ? Array.from({ length: 30 }, (_, i) => `  row_${i}()`).join('\n') : 'def train():\n    error = squared_error()\n    return error'
  const numbers = listing.split('\n').map((_, i) => i + 20)
  if (scenario !== 'none') database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, code_language, line_numbers) VALUES ('listing', ?, 'page', 3, ?, 'code', 'python', ?)",
    scenario === 'foreign' ? 'unticked' : 'selected', listing, JSON.stringify(numbers))
  setPlan(['Code', 'Bullets'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Training'), fields: prompt.includes('Slide layout: Code') ? { passageId: 'listing', ranges: scenario === 'excerpt' ? [{ start: 21, end: 21 }] : [],
      explanations: [], code: 'MALICIOUS_MODEL_CODE()' } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[1], ['c2']), text(facts[0], ['c1'])] }
  })
  const { deck } = await run()
  const slide = deck.slides[1]
  if (['none', 'foreign', 'wide'].includes(scenario)) expect(slide.layout).toBe('Bullets')
  else {
    expect(slide.layout).toBe('Code')
    if (slide.layout !== 'Code') return
    expect(slide.code.split('\n').length).toBeLessThanOrEqual(20)
    if (scenario === 'step-down') expect(slide.code).toBe(listing)
    if (scenario === 'long') expect(slide.code.endsWith('\n…')).toBe(true)
    if (scenario === 'excerpt') expect(slide).toMatchObject({ code: '…\n    error = squared_error()\n…', lineNumbers: ['…', 21, '…'] })
    slide.code.split('\n').forEach((line, index) => {
      if (slide.lineNumbers[index] !== '…') expect(line).toBe(listing.split('\n')[(slide.lineNumbers[index] as number) - 20])
    })
  }
  expect(deck.slides.filter(slide => slide.layout === 'Code').map(slide => slide.code).join('')).not.toContain('MALICIOUS_MODEL_CODE')
})

test('a Slides Job saves a grounded deck with Sources, speaker notes, settings and a snapshot', async () => {
  const { run, input, requests, themes, jobs, notebook } = setup()
  themes.updateTheme('paper', { illustrationPalette: 'Changed after the Job was configured' })
  const artifact = await run()
  expect(artifact).toMatchObject({ kind: 'slides', notebookId: notebook.id, sourceIds: ['selected'], settings: input,
    deck: { theme: input.snapshot.theme, style: { bulletLimit: 5 }, slides: [
      { layout: 'Title' }, ...['Bullets', 'Two columns', 'Bullets', 'Cards', 'Bullets', 'Two columns'].map(layout => ({ layout })), { layout: 'Recap' },
      { layout: 'Sources', title: 'Sources', bullets: [{ text: '[1] Ada Smith · 2024 · A controlled trial · Trial Journal · 10.1234/trial' }] },
      { layout: 'Closing' },
    ] }, report: { cuts: [] } })
  const content = artifact.deck.slides[1]
  expect(content.bullets[0]).toMatchObject({ id: expect.any(String), spanId: expect.any(String), text: facts[0], citationMarkers: ['1'] })
  expect(content.citations[0]).toMatchObject({ marker: '1', sourceId: 'selected', citation: { passage: { page: 2, text: facts.join(' ') }, quote: facts[0] } })
  expect(content.notes).toContain('- The rate was 15%. [1]')
  expect(content.notes).toContain('“The rate was 15%.”')
  expect(artifact.report.units.some(unit => unit.original.text === facts[0] && unit.outcome === 'shipped')).toBe(true)
  expect(jobs.list(notebook.id)[0].stages.map(stage => stage.step)).toEqual(['Reading your Sources', 'Writing the script', 'Checking claims', 'Saving the deck'])
  expect(requests.some(request => String(request.messages[0].content).includes('Trial methods'))).toBe(true)
  expect(JSON.stringify(artifact)).not.toContain('Ignore me')
})

test('ships all Slides Units without grounding model calls when the Setting is off', async () => {
  const { database, run, requests } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const artifact = await run()
  expect(artifact.report.checked).toBe(false)
  expect(artifact.report.cuts).toEqual([])
  expect(facts.every(fact => artifact.report.units.some(unit => unit.original.text === fact && unit.outcome === 'shipped'))).toBe(true)
  expect(artifact.report.units.every(unit => unit.outcome === 'shipped' && unit.attempts.length === 0)).toBe(true)
  expect(requests.some(request => request.response_format?.json_schema.name === 'grounding_verdict')).toBe(false)
})

test.each(['Comparison', 'Pros and cons'] as const)('grounding off preserves the planned %s fields without checking their meaning', async layout => {
  const { database, setPlan, setEvidence, engine, run } = setup(12)
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setEvidence(relationFacts)
  setPlan(['Bullets', layout, 'Cards', 'Two columns'])
  const chat = engine.chat
  engine.chat = async request => {
    if (!request.response_format || request.response_format.json_schema.name.endsWith('verdict')) throw new Error('No grounding call is permitted')
    return chat(request)
  }
  const { deck, report } = await run()
  expect(deck.slides[2].layout).toBe(layout)
  expect(report).toMatchObject({ checked: false, cuts: [], passedAfterRepair: [] })
  expect(report.units.every(unit => unit.attempts.length === 0)).toBe(true)
})

test('a missing grounding Setting defaults to off for a new Slides Job', async () => {
  const { database, requests, run } = setup()
  database.run("DELETE FROM settings WHERE key = 'grounding.enabled'")
  const { report } = await run()
  expect(report).toMatchObject({ checked: false, cuts: [], passedAfterRepair: [] })
  expect(requests.some(request => request.response_format?.json_schema.name.endsWith('verdict'))).toBe(false)
})

test.each(['Methodology and Performance Evaluation', 'Deep Learning Classification on Biosignal Data'])('topic heading survives unchanged on deck, content and recap slides: %s', async heading => {
  const { setDraft, engine, run } = setup()
  setDraft(request => ({ title: text(heading),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'heading_verdict'
    && String(request.messages[0].content).includes(`Unit:\n${heading}\n`)
    ? reply({ unsupportedFacts: [], reason: 'A topic heading, with no factual assertion.' }) : chat(request)
  const artifact = await run()
  expect(artifact.deck.title).toBe(heading)
  expect(artifact.deck.slides.filter(slide => slide.layout !== 'Sources' && slide.layout !== 'Closing').every(slide => slide.title === heading)).toBe(true)
  expect(artifact.report.units.filter(unit => unit.original.text === heading)).toEqual(
    Array.from({ length: 8 }, () => expect.objectContaining({ original: expect.objectContaining({ kind: 'heading' }), outcome: 'shipped', repairs: [] })),
  )
})

test('strips claim-id markers from titles, bullets, sub-bullets and speaker notes before checking', async () => {
  const { input, setDraft, run } = setup()
  input.slideInstructions = 'Use one sub-level.'
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial findings (c9) [c10]'),
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(`${fact} [c${i + 1}]`, [`c${i + 1}`]),
        subBullets: i === 0 && prompt.includes('Slide kind: content') ? [text(`${facts[3]} (c4)`, ['c4'])] : [],
      })), talkingPoints: [text(`${facts[0]} (c1)`, ['c1']), text(`${facts[1]} [c2]`, ['c2'])] }
  })
  const artifact = await run()
  expect(artifact.deck.title).toBe('Trial findings')
  expect(artifact.deck.slides[1].bullets[0].text).toBe(facts[0])
  expect(artifact.deck.slides[1].bullets[0].subBullets[0].text).toBe(facts[3])
  expect(artifact.deck.slides[1].notes).toContain(`- ${facts[0]} [1]`)
  expect(JSON.stringify(artifact.deck)).not.toMatch(/[([]c\d+[)\]]/i)
  expect(artifact.report.units.some(unit => /\bc\d+\b/i.test(unit.original.text))).toBe(false)
})

test('strips claim-id markers introduced by factual repairs before verifying again', async () => {
  const { setDraft, engine, run } = setup()
  setDraft(request => ({ title: text('An imaginary rate of 99%.', ['c1']),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : [
      { ...text('The rate was 99%.', ['c1']), subBullets: [] },
      ...facts.slice(1, 3).map((fact, i) => ({ ...text(fact, [`c${i + 2}`]), subBullets: [] })),
    ], talkingPoints: [text('The rate was 99%.', ['c1']), text(facts[1], ['c2'])] }))
  const chat = engine.chat
  engine.chat = async request => !request.response_format
    ? { ...reply(undefined), responseText: String(request.messages[0].content).includes('Unit kind: heading') ? 'Trial findings (c9)' : `${facts[0]} [c1]` }
    : chat(request)
  const artifact = await run()
  expect(artifact.deck.title).toBe('An imaginary rate of 99%.')
  expect(artifact.deck.slides[1].bullets[0].text).toBe(facts[0])
  expect(artifact.report.passedAfterRepair.length).toBeGreaterThan(0)
  const renderedText = artifact.deck.slides.flatMap(slide => [slide.title, slide.notes,
    ...slide.bullets.flatMap(bullet => [bullet.text, ...bullet.subBullets.map(sub => sub.text)]),
  ]).join('\n')
  expect(renderedText).not.toMatch(/\bc\d+\b/i)
  expect(artifact.report.units.flatMap(unit => unit.attempts).some(attempt => /\bc\d+\b/i.test(attempt.text))).toBe(false)
})

test.each(['Trial findings c9', 'Trial findings [c9', 'Trial findings (c9) [c10'])('rejects residual claim-id text after stripping markers: %s', async title => {
  const { setDraft, jobs, notebook, input, artifacts } = setup()
  setDraft(request => ({ title: text(title),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'failed', error: 'Slides text contains a claim-id marker' })
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
})

test.each(['The rate was 99%.', 'Results in 2099', 'A result attributed to Imaginary'])('keeps title metadata without claim checks or citations: %s', async title => {
  const { setDraft, requests, run } = setup()
  setDraft(request => ({ title: text(title, ['c1']),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const artifact = await run()
  expect(artifact.deck.title).toBe(title)
  expect(artifact.report.units.filter(unit => unit.original.kind === 'heading')).toEqual(Array.from({ length: 8 }, () => expect.objectContaining({
    original: expect.objectContaining({ text: title, citations: [] }), outcome: 'shipped', attempts: [], repairs: [],
  })))
  expect(requests.some(request => request.response_format?.json_schema.name === 'heading_verdict')).toBe(false)
})

test('cited bullets and sub-bullets marked connective by the LLM are checked as factual', async () => {
  const { input, setDraft, run } = setup()
  input.slideInstructions = 'Use one sub-level.'
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Findings'), bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({
      ...text(fact, [`c${i + 1}`]), kind: 'connective', subBullets: i === 0 && prompt.includes('Slide kind: content')
        ? [{ ...text(facts[3], ['c4']), kind: 'connective' }] : [],
    })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const artifact = await run()
  expect(artifact.deck.slides[1].bullets.map(bullet => bullet.text)).toEqual(facts.slice(0, 3))
  expect(artifact.deck.slides[1].bullets[0].subBullets[0].text).toBe(facts[3])
  expect(facts.every(fact => artifact.report.units.some(unit => unit.original.text === fact && unit.outcome === 'shipped'))).toBe(true)
  expect(artifact.report.units.filter(unit => unit.outcome === 'cut').every(unit => unit.attempts.at(-1)?.checks.some(check => check.check === 'deterministic' && check.issues.some(issue => issue.includes('Repeated claim'))))).toBe(true)
  expect(artifact.report.units.filter(unit => unit.original.kind === 'connective')).toEqual([])
})

test('keeps a content slide title while cutting its unsupported bullet', async () => {
  const { setDraft, engine, run } = setup()
  const cutHeading = 'The rate was 99%'
  const cutBullet = 'The rate was 98%.'
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    const isDroppedSlide = kind === 'content' && prompt.includes('content slide 1 ')
    return { title: text(kind === 'content' && prompt.includes('content slide 1 ') ? cutHeading : 'Findings', kind === 'content' && prompt.includes('content slide 1 ') ? ['c1'] : []),
      bullets: kind === 'title' ? [] : facts.slice(0, kind === 'recap' ? 3 : 4).map((fact, i) => ({
        ...text(isDroppedSlide && i === 0 ? cutBullet : fact, [`c${i + 1}`]), subBullets: [],
      })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => !request.response_format && String(request.messages[0].content).includes(`Unit:\n${cutHeading}\n`)
    ? { ...reply(undefined), responseText: cutHeading } : chat(request)
  const artifact = await run()
  expect(artifact.deck.slides.filter(slide => slide.layout === 'Bullets')).toHaveLength(1)
  expect(artifact.deck.slides.some(slide => slide.title === cutHeading)).toBe(true)
  const heading = artifact.report.units.find(unit => unit.original.kind === 'heading' && unit.original.text === cutHeading)!
  expect(heading).toMatchObject({ outcome: 'shipped', attempts: [], original: { citations: [] } })
  expect(artifact.report.cuts).not.toContain(heading.original.id)
  const bullet = artifact.report.units.find(unit => unit.original.kind === 'factual' && unit.original.text === cutBullet)!
  expect(bullet.outcome).toBe('cut')
  expect(artifact.report.cuts).toContain(bullet.original.id)
})

test('keeps the Title topic without requiring cited evidence', async () => {
  const { setDraft, engine, run } = setup()
  const cutHeading = 'The rate was 99%'
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    return { title: text(kind === 'title' ? cutHeading : 'Findings', kind === 'title' ? ['c1'] : []),
      bullets: kind === 'title' ? [] : facts.slice(0, kind === 'recap' ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => !request.response_format && String(request.messages[0].content).includes(`Unit:\n${cutHeading}\n`)
    ? { ...reply(undefined), responseText: cutHeading } : chat(request)
  const artifact = await run()
  expect(artifact.deck.title).toBe(cutHeading)
  expect(artifact.deck.slides[0]).toMatchObject({ layout: 'Title', title: cutHeading })
  const heading = artifact.report.units.find(unit => unit.original.kind === 'heading' && unit.original.text === cutHeading)!
  expect(heading).toMatchObject({ outcome: 'shipped', attempts: [], original: { citations: [] } })
  expect(artifact.report.cuts).not.toContain(heading.original.id)
})

test('keeps the Recap topic without requiring cited evidence', async () => {
  const { setDraft, engine, run } = setup()
  const cutHeading = 'The rate was 99%'
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    return { title: text(kind === 'recap' ? cutHeading : 'Findings', kind === 'recap' ? ['c1'] : []),
      bullets: kind === 'title' ? [] : facts.slice(0, kind === 'recap' ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => !request.response_format && String(request.messages[0].content).includes(`Unit:\n${cutHeading}\n`)
    ? { ...reply(undefined), responseText: cutHeading } : chat(request)
  const artifact = await run()
  expect(artifact.deck.slides.find(slide => slide.layout === 'Recap')?.title).toBe(cutHeading)
  const heading = artifact.report.units.find(unit => unit.original.kind === 'heading' && unit.original.text === cutHeading)!
  expect(heading).toMatchObject({ outcome: 'shipped', attempts: [], original: { citations: [] } })
  expect(artifact.report.cuts).not.toContain(heading.original.id)
})

test.each([
  'The dataset contains daily records with numerical features and several target variables',
  'Welcome to our presentation',
  'Hello everyone',
  'Good morning',
])('shortens an over-long title or rejects a greeting before grounding: %s', async title => {
  const { setDraft, jobs, notebook, input, artifacts } = setup()
  setDraft(request => ({ title: text(title),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  if (title.split(/\s+/).length > 9) {
    expect(jobs.list(notebook.id)[0].state).toBe('done')
    const { deck } = artifacts.getSlides(artifacts.listArtifacts(notebook.id)[0].id)
    expect(deck.slides.every(slide => slide.title.split(/\s+/).length <= 9)).toBe(true)
    expect(title.startsWith(deck.title)).toBe(true)
  } else {
    expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'failed', error: 'Slides script returned an invalid slide' })
    expect(artifacts.listArtifacts(notebook.id)).toEqual([])
  }
})

test('a 12-slide target asks for ten content slides plus title and recap from two Sources', async () => {
  const { input, requests, run, setDraft, engine } = setup(12)
  input.sourceIds.push('unticked')
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_layout_plan') {
      requests.push(request)
      return reply({ sections: 1, layouts: ['Bullets', 'Bullets', 'Two columns', 'Bullets', 'Bullets', 'Cards', 'Bullets', 'Bullets', 'Two columns', 'Bullets'].map(layout => ({ layout, claimIds: ['c1', 'c3', 'c5', 'c7'] })) })
    }
    return chat(request)
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const fields = prompt.includes('Slide layout: Two columns.') ? { columns: [0, 1].map(i => ({ heading: text(['Results', 'Methods'][i]), bullets: facts.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${(i * 2 + j) * 2 + 1}`])) })) }
      : prompt.includes('Slide layout: Cards.') ? { cards: facts.slice(0, 3).map((fact, i) => ({ heading: text(['Rate', 'Training', 'Duration', 'Sample'][i]), text: text(fact, [`c${i * 2 + 1}`]) })) } : {}
    return { title: text('Trial'), fields, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i * 2 + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c3'])] }
  })
  const artifact = await run()
  expect(artifact.deck.slides.filter(slide => slide.layout !== 'Sources' && slide.layout !== 'Closing')).toHaveLength(12)
  expect(artifact.deck.slides.at(-2)?.bullets).toHaveLength(2)
  const contentRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('Slide kind: content'))
  expect(contentRequests).toHaveLength(10)
  expect(contentRequests.every(request => String(request.messages[0].content).includes('Target content slides: 10 (a target, not a limit)'))).toBe(true)
})

test.each(['', 'Use detailed bullets with sub-bullets.'])('splits overflow into new slides under the calm rules (%s)', async slideInstructions => {
  const { input, setDraft, run, setEvidence, setPlan } = setup()
  const evidence = Array.from({ length: 11 }, (_, i) => `The rate was ${i + 1}%.`)
  setEvidence(evidence)
  setPlan(['Bullets', 'Cards', 'Bullets', 'Two columns', 'Bullets', 'Cards'])
  input.slideInstructions = slideInstructions
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    const fields = prompt.includes('Slide layout: Cards.') ? { cards: evidence.slice(0, 3).map((fact, i) => ({ heading: text(`Rate ${i + 1}`), text: text(fact, [`c${i + 1}`]) })) }
      : prompt.includes('Slide layout: Two columns.') ? { columns: [0, 1].map(i => ({ heading: text(['Early rates', 'Later rates'][i]), bullets: evidence.slice(i * 2, i * 2 + 2).map((fact, j) => text(fact, [`c${i * 2 + j + 1}`])) })) } : {}
    return { title: text('Overview'), fields, bullets: kind === 'title' ? [] :
      Array.from({ length: kind === 'recap' ? 3 : 10 }, (_, i) => ({ ...text(evidence[i], [`c${i + 1}`]),
        subBullets: kind === 'content' && i === 0 ? [text(evidence[10], ['c11'])] : [] })),
      talkingPoints: [text(evidence[0], ['c1']), text(evidence[1], ['c2'])] }
  })
  const { deck } = await run()
  const content = deck.slides.filter(slide => !['Title', 'Recap', 'Sources', 'Closing'].includes(slide.layout!))
  expect(deck.slides.length).toBeGreaterThan(8)
  expect(deck.style.bulletLimit).toBe(slideInstructions ? 8 : 5)
  expect(content.flatMap(slide => slide.bullets).length).toBe(slideInstructions ? 30 : 33)
  for (const slide of content) {
    expect(slide.bullets.reduce((count, bullet) => count + 1 + bullet.subBullets.length, 0)).toBeLessThanOrEqual(slideInstructions ? 8 : 5)
    if (!slideInstructions) expect(slide.bullets.every(bullet => !bullet.subBullets.length)).toBe(true)
    expect(slide.notes.split('\n').filter(line => line.startsWith('- '))).toHaveLength(2)
  }
  const ids = deck.slides.flatMap(slide => slide.bullets.flatMap(bullet => [bullet.spanId, ...bullet.subBullets.map(sub => sub.spanId)]))
  expect(new Set(ids).size).toBe(ids.length)
})

test('checks bullets, sub-bullets and notes while preserving title metadata and repairing the recap', async () => {
  const { input, setDraft, engine, run } = setup()
  input.slideInstructions = 'Use a sub-level.'
  const bad = text('The rate was 99%.', ['c1'])
  setDraft(request => {
    const kind = String(request.messages[0].content).includes('Slide kind: title') ? 'title'
      : String(request.messages[0].content).includes('Slide kind: recap') ? 'recap' : 'content'
    return { title: bad,
      bullets: kind === 'title' ? [] : [
        { ...text(facts[0], ['c1']), subBullets: kind === 'content' ? [text(facts[1], ['c2']), bad] : [] },
        { ...text(facts[2], ['c3']), subBullets: [] },
        { ...(kind === 'recap' ? bad : text(facts[3], ['c4'])), subBullets: [] },
      ], talkingPoints: [bad, text(facts[1], ['c2'])] }
  })
  const chat = engine.chat
  engine.chat = async request => !request.response_format && String(request.messages[0].content).includes('Unit kind: heading')
    ? { ...reply(undefined), responseText: 'Trial findings' } : chat(request)
  const artifact = await run()
  expect(artifact.deck.slides.flatMap(slide => [slide.notes, ...slide.bullets.flatMap(bullet => [bullet.text, ...bullet.subBullets.map(sub => sub.text)])]).join('\n')).not.toContain('99%')
  expect(artifact.deck.slides.find(slide => slide.layout === 'Recap')?.bullets).toHaveLength(3)
  for (const slide of artifact.deck.slides) {
    expect(slide.notes.split('\n').filter(line => line.startsWith('- ')).length).toBeGreaterThanOrEqual(2)
  }
  const content = artifact.deck.slides.find(slide => slide.layout === 'Bullets')!
  expect(content.bullets[0].subBullets).toEqual([{ id: expect.any(String), spanId: expect.any(String), text: facts[1], citationMarkers: ['1'] }])
  expect(artifact.report.cuts.length).toBeGreaterThan(0)
  const failed = artifact.report.units.filter(unit => unit.original.kind !== 'heading' && unit.original.text.includes('99%'))
  expect(failed.every(unit => unit.outcome === 'cut' && unit.repairs.length <= 2)).toBe(true)
  expect(failed.some(unit => unit.repairs.length === 2)).toBe(true)
})

test('retry reuses completed writing and claim checks, then saves one Artifact', async () => {
  const { jobs, notebook, input, engine, requests, artifacts } = setup()
  const chat = engine.chat
  let fail = true
  engine.chat = async request => {
    if (fail && request.response_format?.json_schema.name === 'grounding_verdict' && String(request.messages[0].content).includes('Unit:\nThe rate')) {
      fail = false
      throw new Error('Engine stopped')
    }
    return chat(request)
  }
  const job = jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'failed', error: 'Engine stopped' })
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
  jobs.retry(job.id)
  await jobs.idle()
  expect(jobs.list(notebook.id)[0].state).toBe('done')
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script')).toHaveLength(8)
  expect(requests.filter(request => String(request.messages[0].content).includes('Unit:\nTrial overview\n'))).toHaveLength(0)
  expect(artifacts.listArtifacts(notebook.id)).toHaveLength(1)
  const saved = artifacts.getSlides(artifacts.listArtifacts(notebook.id)[0].id)
  const savedAgain = artifacts.saveSlides({ jobId: job.id, notebookId: notebook.id, settings: input, deck: saved.deck, report: saved.report })
  expect(savedAgain.id).toBe(saved.id)
  expect(artifacts.listArtifacts(notebook.id)).toHaveLength(1)
})

test('a recap cannot exceed its key points by nesting extra bullets', async () => {
  const { jobs, notebook, input, setDraft, artifacts } = setup()
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Overview'), bullets: prompt.includes('Slide kind: title') ? [] :
      facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]),
        subBullets: prompt.includes('Slide kind: recap') ? [text(facts[3], ['c4'])] : [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'failed', error: 'Slides script returned an invalid slide' })
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
})

test('a long closing Sources list also splits instead of exceeding the calm bullet limit', async () => {
  const { database, input, run } = setup()
  for (let index = 2; index <= 6; index++) {
    const id = `source-${index}`
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, ?, ?, 'pdf', ?, 'ready', 'now')", id, id, id, id, `Additional Source ${index}`)
    input.sourceIds.push(id)
  }
  const { deck } = await run()
  const sources = deck.slides.filter(slide => slide.layout === 'Sources')
  expect(sources.map(slide => slide.bullets.length)).toEqual([5, 1])
  expect(sources[1].bullets[0].text).toBe('[6] Additional Source 6')
  expect(deck.slides.at(-1)?.layout).toBe('Closing')
})
