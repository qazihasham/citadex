import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createArtifacts } from './artifacts'
import { createArtifactThemes } from './artifact-themes'
import { createBibliography } from './bibliography'
import { EngineScheduler } from './engine-scheduler'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'
import { createJobs } from './jobs'
import { createSlidesJobType } from './slides-job'
import { resolveIllustrationMediaPath, resolvePictureMediaPath } from './media'
import { resolveStillsFigureFiles } from './scene-stills-media'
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

test('matches Section dividers to every Agenda item in order and keeps content inside each section', async () => {
  const { setPlan, setDraft, run } = setup(12)
  setPlan(['Agenda', 'Section divider', 'Definition', 'Section divider', 'Cards', 'Section divider', 'Bullets', 'Definition', 'Cards', 'Bullets'], 3)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text('Trial'), fields: layoutFields[layout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const agenda = deck.slides.find(slide => slide.layout === 'Agenda')
  expect(agenda?.layout).toBe('Agenda')
  const dividers = deck.slides.filter(slide => slide.layout === 'Section divider')
  expect(dividers.map(slide => ({ number: slide.sectionNumber, title: slide.sectionTitle, heading: slide.title }))).toEqual([
    { number: 1, title: 'Methods', heading: 'Methods' },
    { number: 2, title: 'Findings', heading: 'Findings' },
    { number: 3, title: 'Discussion', heading: 'Discussion' },
  ])
  const positions = dividers.map(slide => deck.slides.indexOf(slide))
  expect(positions[0]).toBeGreaterThan(deck.slides.indexOf(agenda!))
  expect(deck.slides[positions[0] + 1].layout).toBe('Definition')
  expect(deck.slides[positions[1] + 1].layout).toBe('Cards')
  for (const position of positions) expect(['Agenda', 'Section divider', 'Recap', 'Sources', 'Closing']).not.toContain(deck.slides[position + 1].layout)
})

test.each(['no Agenda', 'missing divider', 'empty section', 'before Agenda', 'six Agenda items'] as const)('drops Section dividers with %s', async scenario => {
  const { setPlan, setDraft, run } = setup(12)
  const layouts: SlideLayout[] = scenario === 'empty section'
    ? ['Agenda', 'Section divider', 'Definition', 'Cards', 'Bullets', 'Section divider', 'Cards', 'Bullets', 'Definition', 'Section divider']
    : scenario === 'missing divider'
      ? ['Agenda', 'Section divider', 'Definition', 'Section divider', 'Cards', 'Bullets', 'Definition', 'Cards', 'Bullets', 'Definition']
      : scenario === 'before Agenda'
        ? ['Section divider', 'Definition', 'Agenda', 'Section divider', 'Cards', 'Section divider', 'Bullets', 'Definition', 'Cards', 'Bullets']
        : [scenario === 'no Agenda' ? 'Bullets' : 'Agenda', 'Section divider', 'Definition', 'Section divider', 'Cards', 'Section divider', 'Bullets', 'Definition', 'Cards', 'Bullets']
  setPlan(layouts, 3)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text('Trial'), fields: layout === 'Agenda' && scenario === 'six Agenda items'
      ? { sections: ['Methods', 'Findings', 'Discussion', 'Training', 'Validation', 'Limitations'].map(title => ({ title: text(title) })) } : layoutFields[layout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Section divider')).toBe(false)
  expect(deck.slides.some(slide => slide.layout === 'Recap')).toBe(true)
  if (scenario === 'six Agenda items') expect(deck.slides.find(slide => slide.layout === 'Agenda')).toMatchObject({ sections: [
    { number: 1, title: 'Methods' }, { number: 2, title: 'Findings' }, { number: 3, title: 'Discussion' },
    { number: 4, title: 'Training' }, { number: 5, title: 'Validation' }, { number: 6, title: 'Limitations' },
  ] })
})
function setup(slideCount: 8 | 12 | 20 = 8, illustrate?: (request: { subject: string; styleSheet: string; palette: string; seed: number }, signal: AbortSignal) => Promise<Buffer>) {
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
  let illustrationSubject: string | undefined
  let illustrationSubjectCount = 1
  let illustrationGridSubjects: string[] = []
  let write = (request: LlamaChatRequest): Draft => {
    const prompt = request.messages[0].content as string
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    const layout = prompt.split('Slide layout: ')[1]?.split('.')[0] as SlideLayout
    return { title: text(kind === 'title' ? 'Trial overview' : kind === 'recap' ? 'Key points' : 'Findings'), fields: layoutFields[layout] ?? (layout === 'Picture with caption' ? { caption: text(facts[0], ['c1']) } : {}),
      bullets: kind === 'title' ? [] : facts.slice(0, kind === 'recap' ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  }
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async (request: LlamaChatRequest) => request.messages.length * 100,
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      const name = request.response_format?.json_schema.name
      if (name === 'claim_ledger') return reply({ claims: evidence.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })) })
      if (name === 'slides_layout_plan') {
        const offered = JSON.parse(String(request.messages[0].content).split('Claims:\n')[1].split('\n')[0]) as { id: string }[]
        return reply({ sections, layouts: planned(Array.from({ length: slideCount - 2 }, (_, i) => plan[i % plan.length] ?? 'Bullets')).map((slide, i) => ({ ...slide, claimIds: offered.map(claim => claim.id), illustrationSubject: i < illustrationSubjectCount ? (i === 0 ? illustrationSubject : `${illustrationSubject} beside ${i === 1 ? 'a lantern' : 'a wooden boat'}`) ?? null : null, illustrationSubjects: i === 0 ? illustrationGridSubjects : [] })) })
      }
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
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [createSlidesJobType({ database, engine, artifacts, illustrate })] })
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
    setIllustrationSubject: (subject?: string, count = 1) => { illustrationSubject = subject; illustrationSubjectCount = count },
    setIllustrationGrid: (subjects: string[]) => { illustrationGridSubjects = subjects },
    setEvidence: (values: string[]) => { evidence = values; database.run("UPDATE passages SET text = ? WHERE id = 'selected'", evidence.join(' ')) } }
}

test('fits the layout plan by dropping figures below six only when claims are already at the slide minimum', async () => {
  const { database, engine, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  for (let i = 0; i < 18; i++) database.run("INSERT INTO source_figures (id, source_id, sort_order, page, caption, image_path) VALUES (?, 'selected', ?, 2, ?, 'figure.png')",
    `fig${i}`, i, `${i >= 16 ? 'Rate training trial sample participants' : 'Unrelated landscape'} ${Array<string>(22).fill('detail').join(' ')}`)
  type Candidate = { id: string; page: number; caption: string }
  const counted: Candidate[][] = []
  engine.countChatTokens = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return 100
    const figures = JSON.parse(String(request.messages[0].content).split('Figure catalogue candidates (id, Source, page, caption):\n')[1].split('\nClaims:\n')[0]) as Candidate[]
    counted.push(figures)
    return figures.length > 2 || figures.some(figure => figure.caption.split(/\s+/).length > 20) ? 8000 : 6000
  }
  const chat = engine.chat
  engine.chat = async request => {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    const figures = counted.at(-1)!
    expect(figures.map(figure => figure.id)).toEqual(['fig16', 'fig17'])
    expect(figures.every(figure => figure.page === 2)).toBe(true)
    return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId: figures[0].id, figureReason: 'Shows the trial results.' } : slide) })
  }
  const { deck } = await run()
  expect(counted[0]).toHaveLength(6)
  expect(counted.every(figures => figures.every(figure => figure.caption.split(/\s+/).length <= 20))).toBe(true)
  expect(deck.slides.find(slide => slide.picture)?.picture?.src).toBe('citadex-media://figures/fig16')
  expect(log.mock.calls.flat().join(' ')).toMatch(/trim/i)
})

test('keeps six relevant figures in the plan budget by trimming excess claims first', async () => {
  const { database, engine, setEvidence, run } = setup()
  setEvidence([...facts, ...Array.from({ length: 8 }, (_, i) => `Trial condition ${i} was measured.`)])
  for (let i = 0; i < 18; i++) database.run("INSERT INTO source_figures (id, source_id, sort_order, page, caption, image_path) VALUES (?, 'selected', ?, 2, ?, 'figure.png')",
    `fig${i}`, i, `${i >= 12 ? 'Trial rate training sample participants' : 'Unrelated landscape'} ${Array<string>(22).fill('detail').join(' ')}`)
  const counts: { figures: { id: string; caption: string }[]; claims: unknown[] }[] = []
  engine.countChatTokens = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return 100
    const prompt = String(request.messages[0].content)
    const figures = JSON.parse(prompt.split('Figure catalogue candidates (id, Source, page, caption):\n')[1].split('\nClaims:\n')[0])
    const claims = JSON.parse(prompt.split('Claims:\n')[1].split('\n')[0])
    counts.push({ figures, claims })
    return figures.length > 6 || claims.length > 8 ? 8000 : 6000
  }
  await run()
  expect(counts.at(-1)?.figures.map(figure => figure.id)).toEqual(['fig12', 'fig13', 'fig14', 'fig15', 'fig16', 'fig17'])
  expect(counts.at(-1)?.claims).toHaveLength(8)
  expect(counts.every(count => count.figures.length === 6 && count.figures.every(figure => figure.caption.split(/\s+/).length <= 20))).toBe(true)
})

test.each(['fill', 'retry'] as const)('fits slide evidence to the context budget for a %s', async scenario => {
  const { database, engine, setDraft, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, 'Figure 3. Trial results.', 'figure.png')")
  const counted: { retry: boolean; claims: number }[] = []
  engine.countChatTokens = async request => {
    if (request.response_format?.json_schema.name !== 'slides_script') return 100
    const prompt = String(request.messages[0].content)
    const claims = JSON.parse(prompt.split('Claims:\n')[1].split('\n')[0]) as unknown[]
    const retry = prompt.includes('Invalid layout fill')
    counted.push({ retry, claims: claims.length })
    return claims.length > (retry ? 2 : 3) ? 8000 : 6000
  }
  const chat = engine.chat
  engine.chat = async request => {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId: 'fig', figureReason: 'Shows the trial results.' } : slide) })
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const offered = JSON.parse(prompt.split('Claims:\n')[1].split('\n')[0]) as { id: string; claim: string }[]
    const needsRetry = scenario === 'retry' && prompt.includes('content slide 1 ') && !prompt.includes('Invalid layout fill')
    return { title: text(needsRetry ? 'N/A' : 'Trial results'), fields: {},
      bullets: prompt.includes('Slide kind: title') ? [] : offered.map(claim => ({ ...text(claim.claim, [claim.id]), subBullets: [] })),
      talkingPoints: offered.slice(0, 2).map(claim => text(claim.claim, [claim.id])) }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.picture)).toBe(true)
  expect(counted).toContainEqual({ retry: false, claims: 3 })
  if (scenario === 'retry') expect(counted).toContainEqual({ retry: true, claims: 2 })
})

test.each(['slides_shorter', 'slides_restatement_verdict', 'slides_layout_verdict'] as const)('fits evidence for %s without sending an oversized request', async name => {
  const { engine, setPlan, setEvidence, setDraft, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  setPlan(name === 'slides_layout_verdict' ? ['Comparison', 'Bullets'] : name === 'slides_restatement_verdict' ? ['Bullets', 'Question', 'Definition'] : ['Definition', 'Bullets'])
  if (name === 'slides_layout_verdict') setEvidence(relationFacts)
  if (name === 'slides_shorter') setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Trial results'), fields: prompt.includes('Slide layout: Definition.') ? { term: text('Rate', ['c1']), definition: text(`${facts.join(' ')} ${facts.join(' ')}`, ['c1', 'c2']) } : {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  engine.countChatTokens = async request => {
    if (request.response_format?.json_schema.name !== name) return 100
    const label = name === 'slides_shorter' ? 'Quotes:' : name === 'slides_restatement_verdict' ? 'Previously stated points:' : 'Evidence:'
    const items = JSON.parse(String(request.messages[0].content).split(label)[1].trim()) as unknown[]
    return items.length > 1 ? 8200 : 6000
  }
  const chat = engine.chat
  let calls = 0
  engine.chat = async request => {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    if (request.response_format?.json_schema.name === name) {
      calls++
      if (name === 'slides_shorter') return reply({ text: facts[0] })
    }
    return chat(request)
  }
  const { deck } = await run()
  expect(calls).toBeGreaterThan(0)
  expect(deck.slides.some(slide => slide.layout === (name === 'slides_shorter' ? 'Definition' : name === 'slides_restatement_verdict' ? 'Question' : 'Comparison'))).toBe(true)
  expect(log.mock.calls.flat().join(' ')).toMatch(/trim/)
})

test.each(['claim_ledger', 'grounding_verdict'] as const)('fits Source evidence in the Slides %s call', async name => {
  const { database, engine, setDraft, run } = setup()
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('extra', 'selected', 'page', 3, 'Additional trial context.')")
  setDraft(request => ({ title: text('Trial results'), fields: {},
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, i === 0 ? ['c1', 'c2'] : [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1', 'c2']), text(facts[1], ['c2'])] }))
  engine.countChatTokens = async request => request.response_format?.json_schema.name === name
    && String(request.messages[0].content).includes(name === 'claim_ledger' ? '[p2]' : '[2]') ? 8000 : 6000
  const chat = engine.chat
  engine.chat = async request => {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    return chat(request)
  }
  const { deck } = await run()
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === facts[0])).toBe(true)
  expect(log.mock.calls.flat().join(' ')).toContain(name)
})

test.each(['claims', 'retry'] as const)('fits the plan %s deterministically while retaining a contextual figure', async scenario => {
  const { database, engine, setEvidence, run } = setup()
  if (scenario === 'claims') setEvidence([...facts, ...Array.from({ length: 4 }, (_, i) => `Condition ${i} was measured.`)])
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  for (const [id, caption] of [['unrelated', 'Landscape.'], ['relevant', 'Trial rate and sample participants.']]) database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES (?, 'selected', 2, ?, 'figure.png')", id, caption)
  const counted: { figures: string[]; claims: string[] }[] = []
  engine.countChatTokens = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return 100
    const prompt = String(request.messages[0].content)
    const figures = JSON.parse(prompt.split('Figure catalogue candidates (id, Source, page, caption):\n')[1].split('\nClaims:\n')[0]) as { id: string }[]
    const claims = JSON.parse(prompt.split('Claims:\n')[1].split('\n')[0]) as { id: string }[]
    counted.push({ figures: figures.map(figure => figure.id), claims: claims.map(claim => claim.id) })
    return (scenario === 'claims' ? figures.length > 1 || claims.length > 6 : prompt.includes('previous response') && figures.length > 1) ? 8000 : 6000
  }
  const chat = engine.chat
  let plans = 0
  engine.chat = async request => {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    if (scenario === 'retry' && plans++ === 0) return reply({})
    const kept = counted.at(-1)!
    expect(kept.figures).toEqual(['relevant'])
    expect(JSON.stringify(request.response_format.json_schema.schema).includes('"c4"')).toBe(true)
    return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => ({ ...slide, claimIds: kept.claims,
      ...(i === 0 ? { figureId: 'relevant', figureReason: 'Shows the trial results.' } : {}) })) })
  }
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.picture?.src === 'citadex-media://figures/relevant')).toBe(true)
  if (scenario === 'claims') {
    const firstFigureReduction = counted.findIndex(value => value.figures.length < 2)
    expect(counted.slice(0, firstFigureReduction).some(value => value.figures.length === 2 && value.claims.length === 6)).toBe(true)
    expect(log.mock.calls.flat().join(' ')).toContain('claim c8')
  }
})

test('uses and logs a cited script fallback when even the minimum request cannot fit', async () => {
  const name = 'slides_script'
  const { directory, engine, database, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  engine.countChatTokens = async request => request.response_format?.json_schema.name === name ? 9000 : 100
  const chat = engine.chat
  engine.chat = async request => {
    expect(request.response_format?.json_schema.name).not.toBe(name)
    return chat(request)
  }
  const { deck } = await run()
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === facts[0] && bullet.citationMarkers?.includes('1'))).toBe(true)
  expect(log.mock.calls.flat().join(' ')).toContain('minimum request does not fit, using fallback')
  expect(readFileSync(join(directory, 'Jobs', deck.id, 'job.log'), 'utf8')).toContain('Script fallback')
})

test('plans a Source figure beside cited text with a reason and Bibliographic credit', async () => {
  const { database, engine, requests, jobs, notebook, run } = setup()
  database.run("INSERT INTO source_figures (id, source_id, page, caption, description, image_path) VALUES ('fig3', 'selected', 2, 'Figure 3. Trial accuracy.', 'Discovery hint only.', 'figure.png')")
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    requests.push(request)
    return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId: 'fig3', figureReason: 'Shows the trial results this slide states.' } : slide) })
  }
  const { deck } = await run()
  const slide = deck.slides.find(slide => slide.layout === 'Text and picture')!
  expect(slide?.picture).toEqual({ kind: 'source-figure', src: 'citadex-media://figures/fig3', alt: 'Figure 3. Trial accuracy.',
    credit: 'Figure 3 · Smith, 2024', reason: 'Shows the trial results this slide states.' })
  expect(slide.bullets.map(bullet => bullet.text)).toEqual(facts)
  expect(slide.citations.some(citation => citation.citation?.quote === facts[0])).toBe(true)
  const prompt = String(requests.find(request => request.response_format?.json_schema.name === 'slides_layout_plan')?.messages[0].content)
  expect(prompt).toContain('Figure 3. Trial accuracy.')
  expect(prompt).not.toContain('Discovery hint only.')
  expect(jobs.list(notebook.id)[0].stages.map(stage => stage.step)).toContain('Choosing figures')
})

test('a contextual figure may come from another ticked Source', async () => {
  const { database, engine, input, setDraft, run } = setup()
  input.sourceIds.push('unticked')
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('context', 'unticked', 2, 'Figure 1. Trial design.', 'figure.png')")
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'slides_layout_plan'
    ? reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => ({ ...slide,
      claimIds: ['c1', 'c3', 'c5', 'c7'], ...(i === 0 ? { figureId: 'context', figureReason: 'Shows the design behind the trial results.' } : {}) })) }) : chat(request)
  setDraft(request => ({ title: text('Trial overview'), fields: {},
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.map((fact, i) => ({ ...text(fact, [`c${i * 2 + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c3'])] }))
  const { deck } = await run()
  expect(deck.slides.find(slide => slide.layout === 'Text and picture')?.picture).toMatchObject({ src: 'citadex-media://figures/context',
    reason: 'Shows the design behind the trial results.' })
})

test.each(['plan repair', 'caption cut'] as const)('text fallbacks do not retain figures after %s', async scenario => {
  const { database, engine, setDraft, run } = setup()
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, 'Figure 3. Trial results.', 'figure.png')")
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'slides_layout_plan'
    ? reply({ sections: 1, layouts: planned(scenario === 'plan repair' ? Array<string>(6).fill('Text and picture')
      : ['Picture with caption', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map(slide => ({ ...slide, figureId: 'fig', figureReason: 'Shows the trial results.' })) }) : chat(request)
  if (scenario === 'caption cut') setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Overview'), fields: prompt.includes('Slide layout: Picture with caption.') ? { caption: text('The rate was 99%.', ['c1']) }
      : layoutFields[prompt.split('Slide layout: ')[1]?.split('.')[0] as SlideLayout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  if (scenario === 'plan repair') expect(deck.slides.some(slide => slide.picture)).toBe(true)
  else expect(deck.slides.some(slide => slide.picture)).toBe(false)
  expect(deck.slides.filter(slide => !/picture/i.test(slide.layout ?? '')).every(slide => !slide.picture)).toBe(true)
})

test.each(['Text and picture', 'Picture and text'] as const)('%s overflow keeps the picture once and citations on the text continuation', async layout => {
  const { database, engine, setEvidence, setDraft, run } = setup()
  const extra = ['Follow-up lasted 30 days.', 'Recruitment included 60 people.', 'The rate dropped to 12%.']
  setEvidence([...facts, ...extra])
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, 'Figure 3. Trial results.', 'figure.png')")
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'slides_layout_plan'
    ? reply({ sections: 1, layouts: planned([layout, 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, claimIds: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], figureId: 'fig', figureReason: 'Shows the trial results.' } : slide) }) : chat(request)
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const picture = prompt.includes(`Slide layout: ${layout}.`)
    return { title: text(picture ? 'Trial results' : 'Overview'), fields: layoutFields[prompt.split('Slide layout: ')[1]?.split('.')[0] as SlideLayout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, prompt.includes('Slide kind: recap') ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]),
        subBullets: picture && i === 0 ? extra.map((fact, j) => text(fact, [`c${j + 5}`])) : [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const pages = deck.slides.filter(slide => slide.title === 'Trial results')
  expect(pages.map(slide => slide.bullets.length)).toEqual([4, 3])
  expect(pages[0].picture).toMatchObject({ kind: 'source-figure', reason: 'Shows the trial results.' })
  expect(pages[1].layout).toBe('Bullets')
  expect(pages[1].picture).toBeUndefined()
  expect(pages.flatMap(slide => slide.bullets).map(bullet => bullet.text)).toEqual([facts[0], ...extra, ...facts.slice(1)])
  expect(pages.flatMap(slide => slide.bullets).every(bullet => bullet.subBullets.length === 0 && bullet.citationMarkers?.includes('1'))).toBe(true)
  expect(pages[1].continuationOf).toBeTruthy()
})

test.each([
  'Illustrates the proposed framework mentioned in claim c9.',
  'Supports claim c5 about trial accuracy.',
  'Shows the framework supporting C9.',
  'Supports the claim about trial accuracy.',
  'Shows the selected figureId in the prompt.',
  'Shows the figure from the JSON schema.',
  'Shows the framework from the claim ledger.',
  'Shows the figure with id fig.',
  'Shows fig beside the trial results.',
  'Shows the framework described by sourceTitle.',
  'Shows the figure_id returned for this slide.',
  'Shows the figure catalogue entry for this slide.',
])('re-asks once for a plain figure reason: %s', async reason => {
  const { database, engine, run } = setup()
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, 'Figure 9. Trial framework.', 'figure.png')")
  const chat = engine.chat
  const prompts: string[] = []
  engine.chat = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    prompts.push(String(request.messages[0].content))
    return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId: 'fig', figureReason: prompts.length === 1 ? reason : 'Shows how the trial framework connects its stages.' } : slide) })
  }
  const { deck } = await run()
  expect(prompts).toHaveLength(2)
  expect(prompts[0]).toContain('Do not mention ids')
  expect(prompts[1]).toContain('figure reason')
  expect(deck.slides.find(slide => slide.picture)?.picture).toMatchObject({
    kind: 'source-figure', reason: 'Shows how the trial framework connects its stages.',
  })
  expect(JSON.stringify(deck)).not.toContain(reason)
})

test('drops the figure after one retry still returns a reason with prompt jargon', async () => {
  const { database, engine, run } = setup()
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, 'Figure 9. Trial framework.', 'figure.png')")
  const chat = engine.chat
  let plans = 0
  engine.chat = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    plans++
    return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId: 'fig', figureReason: plans === 1 ? 'Illustrates the framework mentioned in claim c9.' : 'Supports the assigned claim.' } : slide) })
  }
  const { deck } = await run()
  expect(plans).toBe(2)
  expect(deck.slides.every(slide => !slide.picture && !/picture/i.test(slide.layout ?? ''))).toBe(true)
  expect(JSON.stringify(deck)).not.toContain('assigned claim')
})

test.each([
  [true, 'caption'], [false, 'caption'], [true, 'passage'], [false, 'passage'],
  [true, 'description'], [false, 'description'],
] as const)('figure claims use Source words with grounding %s: %s', async (grounding, evidenceKind) => {
  const { database, engine, requests, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", grounding ? '1' : '0')
  const caption = 'Figure 3. Accuracy reached 91%.'
  const description = 'The green bar proves perfect accuracy.'
  const claim = evidenceKind === 'description' ? description : 'Accuracy reached 91%.'
  database.run("INSERT INTO source_figures (id, source_id, page, caption, description, image_path) VALUES ('fig', 'selected', 3, ?, ?, 'figure.png')", caption, description)
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('caption', 'selected', 'page', 3, ?, 'figure-caption', 'fig')", caption)
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, figure_id) VALUES ('description', 'selected', 'page', 3, ?, 'figure-description', 'fig')", description)
  if (evidenceKind === 'passage') database.run("UPDATE passages SET text = text || ' Accuracy reached 91%.' WHERE id = 'selected'")
  const chat = engine.chat
  engine.chat = async request => {
    const name = request.response_format?.json_schema.name
    if (name === 'claim_ledger') return reply({ claims: [...facts.map(fact => ({ passageId: 'p1', claim: fact, quote: fact })),
      { passageId: evidenceKind === 'passage' ? 'p1' : evidenceKind === 'caption' ? 'p2' : 'p3', claim, quote: claim }] })
    if (name === 'slides_layout_plan') return reply({ sections: 1, layouts: planned(['Text and picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, claimIds: evidenceKind === 'description' ? slide.claimIds : [...slide.claimIds, 'c5'], figureId: 'fig', figureReason: 'Shows the accuracy comparison this slide states.' } : slide) })
    return chat(request)
  }
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const picture = prompt.includes('Slide layout: Text and picture.')
    return { title: text(picture ? 'Accuracy comparison' : 'Overview'), fields: layoutFields[prompt.split('Slide layout: ')[1]?.split('.')[0] as SlideLayout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : (picture ? [...facts, claim] : facts.slice(0, 3)).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: picture ? [text(claim, ['c5']), text(facts[1], ['c2'])] : [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  const slide = deck.slides.find(slide => slide.layout === 'Text and picture' && slide.bullets.some(bullet => bullet.text === claim))
    ?? deck.slides.find(slide => slide.layout === 'Text and picture')!
  expect(slide.picture).toMatchObject({ reason: 'Shows the accuracy comparison this slide states.' })
  if (evidenceKind === 'description') {
    expect(slide.bullets.some(bullet => bullet.text === description)).toBe(false)
    expect(slide.notes).not.toContain(description)
  } else {
    const pages = deck.slides.filter(page => page.title === 'Accuracy comparison')
    expect(pages.flatMap(page => page.bullets).some(bullet => bullet.text === claim && bullet.citationMarkers?.includes('1'))).toBe(true)
    expect(pages.flatMap(page => page.citations).some(({ citation }) => citation?.quote === claim && citation.passage.text === (evidenceKind === 'caption' ? caption : `${facts.join(' ')} Accuracy reached 91%.`)
      && (evidenceKind !== 'caption' || citation.figureId === 'fig'))).toBe(true)
  }
  expect(deck.slides.flatMap(slide => slide.citations).some(({ citation }) => citation?.quote === description || citation?.passage.text === description)).toBe(false)
  expect(report.checked).toBe(grounding)
  expect(requests.some(request => request.response_format?.json_schema.name === 'grounding_verdict')).toBe(grounding)
})

test.each([
  ['Text and picture', 'fig', 'Shows the trial results.', 'Text and picture'],
  ['Picture and text', 'fig', 'Shows the trial results.', 'Picture and text'],
  ['Picture with caption', 'fig', 'Shows the trial results.', 'Picture with caption'],
  ['Two pictures', 'fig', 'Shows the trial results.', 'Text and picture'],
  ['Full picture', 'fig', 'Shows the trial results.', 'Picture with caption'],
  ['Picture grid', 'fig', 'Shows the trial results.', 'Picture with caption'],
  ['Text and picture', null, '', undefined],
  ['Text and picture', 'missing', 'Shows the trial results.', undefined],
  ['Text and picture', 'unticked-fig', 'Shows the trial results.', undefined],
  ['Text and picture', ['fig', 'unticked-fig'], 'Shows the trial results.', undefined],
  ['Text and picture', 'fig', '  ', undefined],
  ['Text and picture', 'fig', 'N/A', undefined],
  ['Bullets', 'fig', 'Shows the trial results.', undefined],
] as const)('keeps at most one contextual figure in an uncropped layout: %s / %s / %s', async (layout, figureId, figureReason, expected) => {
  const { database, engine, run } = setup()
  for (const sourceId of ['selected', 'unticked']) database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES (?, ?, 2, 'Figure 3. Trial results.', 'figure.png')", sourceId === 'selected' ? 'fig' : 'unticked-fig', sourceId)
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name !== 'slides_layout_plan') return chat(request)
    expect(String(request.messages[0].content)).not.toContain('unticked-fig')
    return reply({ sections: 1, layouts: planned([layout, 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId, figureReason } : slide) })
  }
  const { deck } = await run()
  const pictures = deck.slides.filter(slide => slide.picture || 'pictures' in slide)
  expect(pictures).toHaveLength(expected ? 1 : 0)
  if (expected) {
    expect(pictures[0].layout).toBe(expected)
    expect(pictures[0].picture).toMatchObject({ reason: figureReason, src: 'citadex-media://figures/fig' })
    expect(pictures[0]).not.toHaveProperty('pictures')
  } else expect(deck.slides.some(slide => /picture/i.test(slide.layout ?? ''))).toBe(false)
})

test.each([
  ['Figure 3. Accuracy.', 1, '2024', 'Figure 3 · Smith, 2024'],
  ['Fig. 3: Accuracy.', 2, '2024', 'Figure 3 · Smith & Jones, 2024'],
  ['Figure 3. Accuracy.', 3, '2024', 'Figure 3 · Smith et al., 2024'],
  ['Accuracy comparison.', 1, '2024', 'Figure · Smith, 2024'],
  ['Accuracy comparison (see Figure 7).', 1, '2024', 'Figure · Smith, 2024'],
  ['Figure 3. Accuracy.', 0, '', 'Figure 3 · A controlled trial'],
  ['Figure 3. Accuracy.', 1, '', 'Figure 3 · Smith'],
  ['Figure 3. Accuracy.', 2, '', 'Figure 3 · Smith & Jones'],
] as const)('credits the figure’s own number and available Bibliographic details: %s / %s authors / %s', async (caption, count, year, credit) => {
  const { database, engine, run } = setup()
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, ?, 'figure.png')", caption)
  createBibliography(database).setDetails('selected', { authors: ['Smith', 'Jones', 'Taylor'].slice(0, count).map(family => ({ given: '', family })), year })
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'slides_layout_plan'
    ? reply({ sections: 1, layouts: planned(['Picture and text', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition']).map((slide, i) => i === 0
      ? { ...slide, figureId: 'fig', figureReason: 'Shows the trial results.' } : slide) }) : chat(request)
  const { deck } = await run()
  expect(deck.slides.find(slide => slide.layout === 'Picture and text')?.picture).toMatchObject({ credit })
})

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
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => bullet.text === figure)).toBe(layout === 'Number row' && figure === 'The rate was 15 percent')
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
  const first = text(layout === 'Pros and cons' ? 'RNN achieved a 93% F1 score' : 'achieved a 93% F1 score', ['c1']), second = text(layout === 'Pros and cons' ? 'XGB reached a 99% F1 score' : 'reached a 99% F1 score', ['c2'])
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
    ? ['RNN achieved a 93% F1 score', 'XGB reached a 99% F1 score'] : ['RNN: achieved a 93% F1 score', 'XGB: reached a 99% F1 score'])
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

test.each([false, true])('removes repeated Model Selection and Access card text with grounding %s', async enabled => {
  const { database, setEvidence, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  const repeated = 'Three large language model families are evaluated.'
  setEvidence([repeated, ...facts])
  setPlan(['Cards', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text('Model Selection and Access'), fields: prompt.includes('Slide layout: Cards.') ? {
      cards: [repeated, facts[1], repeated, facts[2]].map((value, i) => ({ heading: text(['Model families', 'Training', 'Evaluated families', 'Duration'][i]), text: text(value, [i === 1 ? 'c3' : i === 3 ? 'c4' : 'c1']) })),
    } : prompt.includes('Slide layout: Definition.') ? layoutFields.Definition : {},
    bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((value, i) => ({ ...text(value, [`c${i + 2}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c2']), text(facts[1], ['c3'])] }
  })
  const { deck } = await run()
  const cards = deck.slides.find(slide => slide.layout === 'Cards')
  expect(cards?.layout === 'Cards' && cards.cards.map(card => card.text)).toEqual([repeated, facts[1], facts[2]])
})

test.each([false, true])('deduplicates Model Efficiency and Precision facts across a fallback slide group before overflow with grounding %s', async enabled => {
  const { database, setEvidence, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  const metrics = ['The model achieved 90.41% arousal accuracy.', 'The model achieved 89.89% dominance accuracy.']
  setEvidence([...metrics, ...facts])
  setPlan(['Two columns', 'Cards', 'Definition', 'Cards', 'Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const first = prompt.includes('content slide 1 ')
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text(first ? 'Performance findings' : 'Trial'), fields: first ? { columns: [
      { heading: text('Model Efficiency and Precision'), bullets: [...metrics, facts[0], facts[1]].map(value => text(value, [`c${[...metrics, ...facts].indexOf(value) + 1}`])) },
      { heading: text('N/A'), bullets: [...metrics, facts[2], facts[3]].map(value => text(value, [`c${[...metrics, ...facts].indexOf(value) + 1}`])) },
    ] } : layoutFields[layout] ?? {},
    bullets: prompt.includes('Slide kind: title') ? [] : (first ? [...metrics, facts[0], facts[2], facts[3]] : facts.slice(0, 3)).map(value => ({ ...text(value, [`c${[...metrics, ...facts].indexOf(value) + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c3']), text(facts[1], ['c4'])] }
  })
  const { deck } = await run()
  const pages = deck.slides.filter(slide => slide.title === 'Performance findings')
  const bullets = pages.flatMap(slide => slide.bullets)
  expect(bullets.filter(bullet => bullet.text.includes('90.41%'))).toHaveLength(1)
  expect(bullets.filter(bullet => bullet.text.includes('89.89%'))).toHaveLength(1)
  expect(bullets).toHaveLength(6)
  expect(pages).toHaveLength(2)
  expect(pages[0].continuationOf).toBeUndefined()
  expect(pages[1].continuationOf).toBeDefined()
})

test.each([false, true])('compares scalar fields with list fields before overflow with grounding %s', async enabled => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", enabled ? '1' : '0')
  setPlan(['Cause and effect', 'Cards', 'Definition', 'Cards', 'Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1].split('.')[0] as SlideLayout
    return { title: text('Trial'), fields: layout === 'Cause and effect' ? {
      cause: text(facts[0], ['c1']), effects: [facts[0], facts[1], facts[2]].map((value, i) => text(value, [`c${i === 0 ? 1 : i + 1}`])),
    } : layoutFields[layout] ?? {},
    bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((value, i) => ({ ...text(value, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const slide = deck.slides.find(slide => slide.layout === 'Cause and effect')
  expect(slide).toMatchObject({ cause: facts[0], effects: [facts[1], facts[2]] })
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

test('separately planned fallback slides retain repeated unchecked facts and remain separate groups', async () => {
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
  expect(content).toHaveLength(6)
  expect(content.flatMap(slide => slide.bullets)).toHaveLength(20)
  expect(content.every(slide => !slide.continuationOf)).toBe(true)
  expect(report).toMatchObject({ checked: false, cuts: [], passedAfterRepair: [] })
})

test('separately planned Bullets slides retain their titles and only their own overflow continuations', async () => {
  const { database, setPlan, setDraft, setEvidence, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const lines = [...facts, 'Validation used held data.', 'The model was evaluated.']
  setEvidence(lines)
  setPlan(['Bullets', 'Two columns', 'Bullets', 'Cards', 'Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const index = Number(prompt.match(/Write content slide (\d+)/)?.[1] ?? 0)
    // All specialised fills fail shape validation and fall back to their own text.
    const layout = prompt.split('Slide layout: ')[1].split('.')[0]
    return { title: text(index ? `Topic ${index}` : 'Overview'), fields: layout === 'Two columns'
      ? { columns: [{ heading: text('Methods'), bullets: lines.map((value, i) => text(value, [`c${i + 1}`])) }] }
      : layout === 'Cards' ? { cards: lines.map((value, i) => ({ heading: text('N/A'), text: text(value, [`c${i + 1}`]) })) }
        : layout === 'Definition' ? { term: text('N/A'), definition: text(lines[0], ['c1']) } : {},
    bullets: prompt.includes('Slide kind: title') ? [] : lines.slice(0, index ? 6 : 3).map((value, i) => ({ ...text(value, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const groups = deck.slides.filter(slide => slide.layout === 'Bullets' && !slide.continuationOf)
  expect(groups.map(slide => slide.title)).toEqual(['Topic 1', 'Topic 2', 'Topic 3', 'Topic 4', 'Topic 5', 'Topic 6'])
  for (const title of ['Topic 1', 'Topic 3', 'Topic 5']) {
    const pages = deck.slides.filter(slide => slide.title === title)
    expect(pages.map(page => page.bullets.length)).toEqual([5, 1])
    expect(pages[1].continuationOf).toBeDefined()
    expect(pages.flatMap(page => page.bullets).map(bullet => bullet.text)).toEqual(lines)
  }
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
    .toMatchObject({ properties: { layouts: { items: { required: ['layout', 'claimIds', 'figureId', 'figureReason', 'illustrationSubject', 'illustrationSubjects'] } } } })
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

test.each([true, false])('neutral methods cannot ship as drawbacks with grounding %s', async grounding => {
  const { database, engine, setDraft, run } = setup()
  database.run("UPDATE settings SET value = ? WHERE key = 'grounding.enabled'", grounding ? '1' : '0')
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
    return { title: text(prompt.includes('Slide layout: Pros and cons.') ? 'Pros and cons of trial methods' : 'Trial'), fields: prompt.includes('Slide layout: Pros and cons.') ? {
      pros: evidence.slice(0, 3).map((fact, i) => text(fact, [`c${i + 1}`])), cons: evidence.slice(3).map((fact, i) => text(fact, [`c${i + 4}`])),
    } : {}, bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck, report } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Pros and cons')).toBe(false)
  expect(deck.slides.some(slide => /pros and cons/i.test(slide.title))).toBe(false)
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => /^(Pros|Cons):/i.test(bullet.text))).toBe(false)
  expect(report.units.some(unit => unit.outcome === 'cut' && unit.attempts.some(attempt => attempt.checks.some(check => check.check === 'semantic' && check.reason.includes('not drawbacks'))))).toBe(true)
})

test('ships statements with less common verbs unchanged without a rewrite', async () => {
  const { database, setPlan, setEvidence, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const statements = ['Participants wore smartwatches for several weeks.', 'Chest sensors excel in subject-dependent tests.', 'Readiness originates from self-reports.']
  setEvidence(statements)
  setPlan(['Bullets', 'Definition'])
  setDraft(request => ({ title: text('Study'), fields: String(request.messages[0].content).includes('Slide layout: Definition.') ? { term: text('Readiness'), definition: text(statements[2], ['c3']) } : {},
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : statements.map((statement, i) => ({ ...text(statement, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(statements[0], ['c1']), text(statements[1], ['c2'])] }))
  const { deck } = await run()
  expect(deck.slides.find(slide => slide.layout === 'Bullets')?.bullets.map(bullet => bullet.text)).toEqual(statements)
  expect(requests.some(request => String(request.messages[0].content).includes('Invalid layout fill:'))).toBe(false)
})

test.each(['Bullets', 'Cards'] as const)('keeps the original %s statement when its one rewrite still has an unrecognised verb', async layout => {
  const { database, setPlan, setEvidence, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const original = 'The sensor transduces ambient vibrations.'
  setEvidence([original, ...facts])
  setPlan([layout, 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const statement = prompt.includes('Invalid layout fill:') ? 'A circuit oscillates during operation.' : original
    return { title: text('Study'), fields: prompt.includes('Slide layout: Cards.') ? { cards: [statement, facts[1], facts[2]].map((fact, i) => ({ heading: text(['Sensor', 'Training', 'Duration'][i]), text: text(fact, [`c${i ? i + 2 : 1}`]) })) } : prompt.includes('Slide layout: Definition.') ? layoutFields.Definition : {},
      bullets: prompt.includes('Slide kind: title') ? [] : [statement, facts[1], facts[2]].map((fact, i) => ({ ...text(fact, [`c${i ? i + 2 : 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[1], ['c3']), text(facts[2], ['c4'])] }
  })
  const { deck } = await run()
  const slide = deck.slides.find(slide => slide.layout === layout)!
  expect(layout === 'Cards' && slide.layout === 'Cards' ? slide.cards[0].text : slide.bullets[0].text).toBe(original)
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('content slide 1 '))).toHaveLength(2)
})

test.each([true, false])('rewrites fragment bullets or rejects a persistent fragment (rewrite succeeds: %s)', async rewritten => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const fragment = rewritten && prompt.includes('Invalid layout fill:') ? facts[0] : 'Latency error'
    return { title: text('Trial'), fields: prompt.includes('Slide layout: Definition.') ? layoutFields.Definition : {},
      bullets: prompt.includes('Slide kind: title') ? [] : [
        { ...text(fragment, ['c1']), subBullets: [] },
        ...facts.slice(1, 4).map((fact, i) => ({ ...text(fact, [`c${i + 2}`]), subBullets: [] })),
      ], talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const bullets = deck.slides.filter(slide => slide.layout === 'Bullets').flatMap(slide => slide.bullets)
  expect(bullets.some(bullet => bullet.text.includes('Latency error'))).toBe(false)
  expect(bullets.some(bullet => bullet.text === facts[0])).toBe(rewritten)
})

test('rejects fragment card text after a failed rewrite, including when grounding is off', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Cards', 'Bullets'])
  setDraft(request => ({ title: text('Trial'), fields: String(request.messages[0].content).includes('Slide layout: Cards.') ? {
    cards: ['Rate', 'Training', 'Duration'].map(heading => ({ heading: text(heading), text: text('Latency error', ['c1']) })),
  } : {}, bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
  talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const { deck } = await run()
  expect(JSON.stringify(deck)).not.toContain('Latency error')
})

test('keeps genuine benefits and drawbacks of one subject with a supported meaning verdict and grounding off', async () => {
  const { database, setPlan, setEvidence, setDraft, requests, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const pros = ['Caching reduces network traffic.', 'Caching enables work without connectivity.', 'Caching lowers retrieval latency.']
  const cons = ['Caching consumes disk space.', 'Caching risks stale results.', 'Caching requires invalidation logic.']
  setEvidence([...pros, ...cons, ...facts])
  setPlan(['Pros and cons', 'Bullets'])
  setDraft(request => ({ title: text('Offline caching'), fields: String(request.messages[0].content).includes('Slide layout: Pros and cons.') ? {
    pros: pros.map((value, i) => text(value, [`c${i + 1}`])), cons: cons.map((value, i) => text(value, [`c${i + 4}`])),
  } : {}, bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 7}`]), subBullets: [] })),
  talkingPoints: [text(pros[0], ['c1']), text(cons[0], ['c4'])] }))
  const { deck, report } = await run()
  expect(deck.slides.find(slide => slide.layout === 'Pros and cons')).toMatchObject({ layout: 'Pros and cons', pros, cons })
  expect(requests.some(request => request.response_format?.json_schema.name === 'slides_layout_verdict')).toBe(true)
  expect(report.units.some(unit => unit.original.id.endsWith('-layout') && unit.outcome === 'shipped' && unit.attempts.some(attempt => attempt.checks.some(check => check.check === 'semantic' && check.passed)))).toBe(true)
})

test.each(['repeated point', 'missing drawback'] as const)('drops Pros and cons framing for %s with grounding off', async scenario => {
  const { database, setPlan, setEvidence, setDraft, run, directory } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Pros and cons', 'Bullets'])
  setEvidence(relationFacts)
  setDraft(request => ({ title: text('Trial'), fields: String(request.messages[0].content).includes('Slide layout: Pros and cons.') ? {
    ...layoutFields['Pros and cons'], cons: [text(scenario === 'repeated point' ? facts[0] : 'No specific drawbacks were cited', ['c1']), ...relationFacts.slice(4).map((fact, i) => text(fact, [`c${i + 5}`]))],
  } : {}, bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
  talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Pros and cons')).toBe(false)
  expect(JSON.stringify(deck)).not.toContain('No specific drawbacks')
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => /^(Pros|Cons):/.test(bullet.text))).toBe(false)
  const jobDirectory = join(directory, 'Jobs', readdirSync(join(directory, 'Jobs'))[0])
  expect(readFileSync(join(jobDirectory, 'job.log'), 'utf8')).toMatch(/Pros and cons could not retain valid checked fields.*Invalid paths:.*fields\.cons/)
})

test('rejects equivalent Cause and effect points introduced by shorter rewrites with grounding off', async () => {
  const { database, setPlan, setEvidence, setDraft, engine, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  const cause = 'Adaptive cooling reduces processor temperature.'
  const effects = ['Cooling lowers heat and preserves stable clocks.', 'The controller suppresses thermal peaks across several processors throughout each computation cycle.', 'Fans stabilize internal temperatures during the demanding graphics benchmark and lengthy compilation sessions.']
  setEvidence([cause, ...effects, ...facts])
  setPlan(['Cause and effect', 'Bullets'])
  const chat = engine.chat
  engine.chat = async request => request.response_format?.json_schema.name === 'slides_shorter' ? reply({ text: 'Cooling lowers heat and preserves processor clocks.' }) : chat(request)
  setDraft(request => ({ title: text(String(request.messages[0].content).includes('Slide layout: Cause and effect.') ? 'Cooling control' : 'Overview'), fields: String(request.messages[0].content).includes('Slide layout: Cause and effect.') ? {
    cause: text(cause, ['c1']), effects: effects.map((value, i) => text(value, [`c${i + 2}`])),
  } : {}, bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 5}`]), subBullets: [] })),
  talkingPoints: [text(cause, ['c1']), text(effects[0], ['c2'])] }))
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.layout === 'Cause and effect')).toBe(false)
  const points = deck.slides.filter(slide => slide.title === 'Cooling control' && !slide.continuationOf).slice(0, 1).flatMap(slide => slide.bullets).map(bullet => bullet.text)
  expect(points).toEqual([cause, effects[0]])
})

test('rejects label-only fragments when invalid Number row values fall back to Bullets', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Number row', 'Bullets'])
  setDraft(request => ({ title: text('Trial'), fields: String(request.messages[0].content).includes('Slide layout: Number row.') ? {
    numbers: [{ value: text(facts[1], ['c2']), label: text('Method efficiency') }, { value: text(facts[2], ['c3']), label: text('Study duration') }],
  } : {}, bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
  talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const { deck } = await run()
  expect(deck.slides.flatMap(slide => slide.bullets).some(bullet => ['Method efficiency', 'Study duration'].includes(bullet.text))).toBe(false)
})

test('Number row fallback preserves cited value statements instead of promoting long labels to bullets', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Number row', 'Bullets'])
  setDraft(request => ({ title: text(String(request.messages[0].content).includes('Slide layout: Number row.') ? 'Method metrics' : 'Overview'), fields: String(request.messages[0].content).includes('Slide layout: Number row.') ? {
    numbers: [{ value: text(facts[1], ['c2']), label: text('Training method average score') }, { value: text(facts[2], ['c3']), label: text('Trial duration summary value') }],
  } : {}, bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
  talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const { deck } = await run()
  const slide = deck.slides.find(slide => slide.title === 'Method metrics')!
  expect(slide).toMatchObject({ layout: 'Bullets' })
  expect(slide.bullets.map(bullet => bullet.text)).toEqual([facts[1], facts[2]])
  expect(slide.bullets.every(bullet => bullet.citationMarkers?.includes('1'))).toBe(true)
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
] as const)('two invalid layout plans (%s) fail the Job with a logged reason', async (_reason, value) => {
  const { directory, engine, requests, jobs, notebook, input } = setup()
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'slides_layout_plan') {
      requests.push(request)
      return { ...reply(value), responseText: value === undefined ? '{broken JSON' : JSON.stringify(value) }
    }
    return chat(request)
  }
  jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  const [job] = jobs.list(notebook.id)
  expect(job.state).toBe('failed')
  expect(job.error).toContain('Layout plan failed after two attempts')
  expect(readFileSync(join(directory, 'Jobs', job.id, 'job.log'), 'utf8')).toContain('Layout plan attempt 2 rejected:')
  const planRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_layout_plan')
  expect(planRequests).toHaveLength(2)
  expect(String(planRequests[1].messages[0].content)).toMatch(/invalid.*plan/i)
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

test.each(Object.keys(layoutFields).filter(layout => layout !== 'Section divider') as SlideLayout[])('fills the public deck fields for %s', async layout => {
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
  expect(jobs.list(notebook.id)[0].stages.map(stage => stage.step)).toEqual(['Reading your Sources', 'Choosing figures', 'Writing the script', 'Checking claims', 'Drawing Illustrations', 'Saving the deck'])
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

test.each(['Comparison'] as const)('grounding off preserves the planned %s fields without checking their meaning', async layout => {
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
  const { setDraft, engine, run, directory } = setup()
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
  const jobDirectory = join(directory, 'Jobs', readdirSync(join(directory, 'Jobs'))[0])
  expect(readFileSync(join(jobDirectory, 'job.log'), 'utf8')).toContain('Stripped claim-id marker')
})

test.each(['Trial findings c9', 'Trial findings [c9', 'Trial findings (c9) [c10'])('strips residual claim-id text without failing the Job: %s', async title => {
  const { setDraft, run, directory } = setup()
  setDraft(request => ({ title: text(title),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const { deck } = await run()
  expect(deck.title).toBe('Trial findings')
  const jobDirectory = join(directory, 'Jobs', readdirSync(join(directory, 'Jobs'))[0])
  expect(readFileSync(join(jobDirectory, 'job.log'), 'utf8')).toContain('Stripped claim-id marker')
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
  expect(artifact.deck.slides.filter(slide => slide.layout === 'Bullets')).toHaveLength(3)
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

test('the layout planner can select a concept-only Illustration subject', async () => {
  const { requests, run } = setup()
  await run()
  const plan = requests.find(request => request.response_format?.json_schema.name === 'slides_layout_plan')!
  expect(String(plan.messages[0].content)).toContain('illustrationSubject')
  expect(plan.response_format?.json_schema.schema).toMatchObject({ properties: { layouts: { items: { required: expect.arrayContaining(['illustrationSubject']) } } } })
})

test('resolves every saved picture from the real numbered Job layout for figures and Illustrations', async () => {
  const { directory, database, engine, jobs, notebook, setPlan, setIllustrationSubject, run } = setup(8, async () => Buffer.from('png'))
  database.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  const figurePath = join(directory, 'Library', 'selected', 'figure.png')
  mkdirSync(join(directory, 'Library', 'selected'), { recursive: true })
  writeFileSync(figurePath, 'figure')
  database.run("INSERT INTO source_figures (id, source_id, page, caption, image_path) VALUES ('fig', 'selected', 2, 'Trial results.', ?)", figurePath)
  setPlan(['Text and picture', 'Picture and text', 'Bullets', 'Cards', 'Bullets', 'Definition'])
  setIllustrationSubject('A paper bridge connecting two islands', 2)
  const chat = engine.chat
  engine.chat = async request => {
    const response = await chat(request)
    if (request.response_format?.json_schema.name === 'slides_layout_plan') {
      const plan = response.json as { layouts: Record<string, unknown>[] }
      Object.assign(plan.layouts[0], { figureId: 'fig', figureReason: 'Shows the trial results.' })
    }
    return response
  }
  const { deck } = await run()
  const pictures = deck.slides.flatMap(slide => [slide.picture, ...('pictures' in slide ? slide.pictures.map(item => item.picture) : [])]).filter(picture => picture !== undefined)
  expect(new Set(pictures.map(picture => picture.kind))).toEqual(new Set(['source-figure', 'illustration']))
  expect(readdirSync(join(directory, 'Jobs', deck.id), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)).toEqual([
    '01-ledger', '02-figures', '03-script', '04-grounding', '05-illustrations', '06-save',
  ])
  const files = resolveStillsFigureFiles(join(directory, 'test.db'), deck)
  for (const picture of pictures) {
    expect(files[picture.src]).toBeDefined()
    expect(existsSync(fileURLToPath(files[picture.src]))).toBe(true)
    expect(resolvePictureMediaPath(directory, picture.src, id => id === 'fig' ? figurePath : null)).toBe(fileURLToPath(files[picture.src]))
  }
  expect(jobs.list(notebook.id)[0].stages.every(stage => stage.outputPath && existsSync(stage.outputPath))).toBe(true)
})

test('draws a selected Illustration with the Artifact snapshot and saves it on the slide', async () => {
  const requests: { subject: string; styleSheet: string; palette: string; seed: number }[] = []
  const { directory, requests: llmRequests, setPlan, setIllustrationSubject, run, input } = setup(8, async request => {
    requests.push(request)
    return Buffer.from('png')
  })
  setPlan(['Full picture', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition'])
  setIllustrationSubject('A paper bridge connecting two islands')
  const { deck } = await run()
  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({ subject: 'A paper bridge connecting two islands', styleSheet: input.snapshot.style.sheet, palette: input.snapshot.theme.illustrationPalette })
  expect(requests[0].seed).toBeGreaterThan(0)
  const picture = deck.slides.find(slide => slide.picture?.kind === 'illustration')?.picture
  expect(picture).toMatchObject({
    kind: 'illustration', alt: 'A paper bridge connecting two islands', src: expect.stringMatching(/^citadex-media:\/\/illustrations\//),
  })
  expect(resolveIllustrationMediaPath(directory, picture!.src)).toBe(join(directory, 'Jobs', deck.id, '05-illustrations', picture!.src.split('/').at(-1)!))
  expect(llmRequests.some(request => request.response_format?.json_schema.name === 'slides_layout_plan')).toBe(true)
})

test('fills Picture grid only with three or more Illustrations', async () => {
  const { setPlan, setIllustrationGrid, run } = setup(8, async () => Buffer.from('png'))
  setPlan(['Picture grid', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition'])
  setIllustrationGrid(['A paper bridge', 'A lantern in a forest', 'A compass beside a map'])
  const { deck } = await run()
  const grid = deck.slides.find(slide => slide.layout === 'Picture grid') as unknown as { pictures: { picture: { kind: string } }[] } | undefined
  expect(grid?.pictures).toHaveLength(3)
  expect(grid?.pictures.every(item => item.picture.kind === 'illustration')).toBe(true)
})

test('records when the Illustration model is unavailable', async () => {
  const { run } = setup()
  const { deck } = await run()
  expect(deck.illustrationNotice).toBe('Made without Illustrations')
})

test('caps Illustration selection at half the content slides and resumes from saved pieces', async () => {
  let draws = 0
  let failedOnce = false
  const { jobs, notebook, input, setPlan, setIllustrationSubject, artifacts } = setup(8, async () => {
    draws++
    if (draws === 2 && !failedOnce) { failedOnce = true; throw new Error('temporary draw failure') }
    return Buffer.from('png')
  })
  setPlan(['Text and picture', 'Picture and text', 'Text and picture', 'Definition', 'Cards', 'Bullets'])
  setIllustrationSubject('A paper bridge joining two islands', 6)
  const job = jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  expect(jobs.list(notebook.id)[0].state).toBe('failed')
  jobs.retry(job.id)
  await jobs.idle()
  expect(jobs.list(notebook.id)[0].state).toBe('done')
  const { deck } = artifacts.getSlides(artifacts.listArtifacts(notebook.id)[0].id)
  const finalPictures = deck.slides.filter(slide => slide.picture?.kind === 'illustration')
  expect(finalPictures.length).toBeLessThanOrEqual(3)
  expect(draws).toBe(finalPictures.length + 1)
})

test('does not draw an Illustration when the final grounded slide drops its picture', async () => {
  let draws = 0
  const { setPlan, setIllustrationSubject, setDraft, run } = setup(8, async () => { draws++; return Buffer.from('png') })
  setPlan(['Picture with caption', 'Definition', 'Bullets', 'Cards', 'Bullets', 'Definition'])
  setIllustrationSubject('A paper bridge connecting two islands')
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const layout = prompt.split('Slide layout: ')[1]?.split('.')[0] as SlideLayout
    return { title: text('Findings'), fields: layout === 'Picture with caption' ? {} : layoutFields[layout] ?? {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  expect(deck.slides.some(slide => slide.picture?.kind === 'illustration')).toBe(false)
  expect(draws).toBe(0)
})

test('keeps claims on picture slides and allows at most one Full picture layout', async () => {
  const { setPlan, setIllustrationSubject, run } = setup(8, async () => Buffer.from('png'))
  setPlan(['Full picture', 'Picture and text', 'Definition', 'Full picture', 'Cards', 'Bullets'])
  setIllustrationSubject('A paper bridge connecting two islands', 2)
  const { deck } = await run()
  expect(deck.slides.filter(slide => slide.layout === 'Full picture')).toHaveLength(0)
  expect(deck.slides.slice(1, 3).every(slide => ['Text and picture', 'Picture and text'].includes(slide.layout ?? ''))).toBe(true)
  expect(deck.slides.slice(1, 3).flatMap(slide => slide.bullets).some(bullet => facts.includes(bullet.text))).toBe(true)
})

test('strips a "Slide N:" numbering prefix the model wrote from content slide titles', async () => {
  const { database, setPlan, setDraft, run } = setup()
  database.run("UPDATE settings SET value = '0' WHERE key = 'grounding.enabled'")
  setPlan(['Bullets', 'Definition'])
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    return { title: text(prompt.includes('Slide kind: title') ? 'Findings' : 'Slide 8: Model Findings'), fields: {},
      bullets: prompt.includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })), talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const titles = deck.slides.map(slide => slide.title)
  expect(titles.some(title => /^slide\s+\d+/i.test(title))).toBe(false)
  expect(titles).toContain('Model Findings')
})
