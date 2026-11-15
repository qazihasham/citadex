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

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })
const facts = ['The rate was 15%.', 'Training used squared error.', 'The trial lasted 7 days.', 'The sample included 40 participants.']
function reply(json: unknown): LlamaChatResponse {
  return { json, responseText: '', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }
}
const text = (value: string, claimIds: string[] = []) => ({ kind: claimIds.length ? 'factual' : 'connective', text: value, claimIds })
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
  type Draft = { title: ReturnType<typeof text>; bullets: (ReturnType<typeof text> & { subBullets: ReturnType<typeof text>[] })[]; talkingPoints: ReturnType<typeof text>[] }
  let write = (request: LlamaChatRequest): Draft => {
    const prompt = request.messages[0].content as string
    const kind = prompt.includes('Slide kind: title') ? 'title' : prompt.includes('Slide kind: recap') ? 'recap' : 'content'
    return { title: text(kind === 'title' ? 'Trial overview' : kind === 'recap' ? 'Key points' : 'Findings'),
      bullets: kind === 'title' ? [] : facts.slice(0, kind === 'recap' ? 3 : 4).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  }
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async () => 100,
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      const name = request.response_format?.json_schema.name
      if (name === 'claim_ledger') return reply({ claims: facts.map((fact, i) => ({ passageId: 'p1', claim: fact, quote: facts[i] })) })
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
  return { directory, database, notebook, input, requests, engine, artifacts, jobs, themes, run, setDraft: (fn: typeof write) => { write = fn } }
}

test('a Slides Job saves a grounded deck with Sources, speaker notes, settings and a snapshot', async () => {
  const { run, input, requests, themes, jobs, notebook } = setup()
  themes.updateTheme('paper', { illustrationPalette: 'Changed after the Job was configured' })
  const artifact = await run()
  expect(artifact).toMatchObject({ kind: 'slides', notebookId: notebook.id, sourceIds: ['selected'], settings: input,
    deck: { theme: input.snapshot.theme, style: { bulletLimit: 5 }, slides: [
      { layout: 'Title' }, ...Array.from({ length: 5 }, () => ({ layout: 'Bullets' })), { layout: 'Recap' },
      { layout: 'Sources', title: 'Sources', bullets: [{ text: '[1] Ada Smith · 2024 · A controlled trial · Trial Journal · 10.1234/trial' }] },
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
  expect(artifact.report.units.every(unit => unit.outcome === 'shipped' && unit.attempts.length === 0)).toBe(true)
  expect(requests.some(request => request.response_format?.json_schema.name === 'grounding_verdict')).toBe(false)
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
  expect(artifact.deck.slides.filter(slide => slide.layout !== 'Sources').every(slide => slide.title === heading)).toBe(true)
  expect(artifact.report.units.filter(unit => unit.original.text === heading)).toEqual(
    Array.from({ length: 7 }, () => expect.objectContaining({ original: expect.objectContaining({ kind: 'heading' }), outcome: 'shipped', repairs: [] })),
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

test('strips claim-id markers introduced by heading and factual repairs before verifying again', async () => {
  const { setDraft, engine, run } = setup()
  setDraft(request => ({ title: text('The rate was 99%.', ['c1']),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : [
      { ...text('The rate was 99%.', ['c1']), subBullets: [] },
      ...facts.slice(1, 3).map((fact, i) => ({ ...text(fact, [`c${i + 2}`]), subBullets: [] })),
    ], talkingPoints: [text('The rate was 99%.', ['c1']), text(facts[1], ['c2'])] }))
  const chat = engine.chat
  engine.chat = async request => !request.response_format
    ? { ...reply(undefined), responseText: String(request.messages[0].content).includes('Unit kind: heading') ? 'Trial findings (c9)' : `${facts[0]} [c1]` }
    : chat(request)
  const artifact = await run()
  expect(artifact.deck.title).toBe('Trial findings')
  expect(artifact.deck.slides[1].bullets[0].text).toBe(facts[0])
  expect(artifact.report.passedAfterRepair.length).toBeGreaterThan(0)
  expect(JSON.stringify(artifact.deck)).not.toMatch(/\bc\d+\b/i)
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

test.each(['The rate was 99%.', 'Results in 2099', 'A result attributed to Imaginary'])('repairs an unsupported heading assertion: %s', async title => {
  const { setDraft, engine, requests, run } = setup()
  setDraft(request => ({ title: text(title, ['c1']),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  const chat = engine.chat
  engine.chat = async request => {
    const prompt = String(request.messages[0].content)
    if (!request.response_format && prompt.includes('Unit kind: heading')) {
      requests.push(request)
      return { ...reply(undefined), responseText: 'Trial findings' }
    }
    return chat(request)
  }
  const artifact = await run()
  expect(artifact.deck.title).toBe('Trial findings')
  expect(artifact.report.units.filter(unit => unit.original.kind === 'heading')).toEqual(Array.from({ length: 7 }, () => expect.objectContaining({
    original: expect.objectContaining({ text: title }), outcome: 'shipped', repairs: [{ from: title, to: 'Trial findings' }],
  })))
  const repairs = requests.filter(request => !request.response_format)
  expect(repairs).toHaveLength(7)
  expect(repairs.every(request => String(request.messages[0].content).includes('shorter, neutral topic label'))).toBe(true)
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
  expect(artifact.report.cuts).toEqual([])
  expect(artifact.report.units.filter(unit => unit.original.kind === 'connective')).toEqual([])
})

test('drops a content slide when its heading remains cut and reports its checked bullets', async () => {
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
  expect(artifact.deck.slides.filter(slide => slide.layout === 'Bullets')).toHaveLength(4)
  expect(artifact.report.units).toEqual(expect.arrayContaining([
    expect.objectContaining({ original: expect.objectContaining({ kind: 'heading', text: cutHeading }), outcome: 'cut' }),
  ]))
  const heading = artifact.report.units.find(unit => unit.original.kind === 'heading' && unit.original.text === cutHeading)!
  expect(artifact.report.cuts).toContain(heading.original.id)
  const bullet = artifact.report.units.find(unit => unit.original.kind === 'factual' && unit.original.text === cutBullet)!
  expect(bullet.outcome).toBe('cut')
  expect(artifact.report.cuts).toContain(bullet.original.id)
})

test('uses the Notebook title when the title slide heading remains cut', async () => {
  const { setDraft, engine, run, notebook } = setup()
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
  expect(artifact.deck.title).toBe(notebook.title)
  expect(artifact.deck.slides[0]).toMatchObject({ layout: 'Title', title: notebook.title })
  const heading = artifact.report.units.find(unit => unit.original.kind === 'heading' && unit.original.text === cutHeading)!
  expect(artifact.report.cuts).toContain(heading.original.id)
})

test('uses Key points when the recap heading remains cut', async () => {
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
  expect(artifact.deck.slides.find(slide => slide.layout === 'Recap')?.title).toBe('Key points')
  const heading = artifact.report.units.find(unit => unit.original.kind === 'heading' && unit.original.text === cutHeading)!
  expect(artifact.report.cuts).toContain(heading.original.id)
})

test.each([
  'The dataset contains daily records with numerical features and several target variables',
  'Welcome to our presentation',
  'Hello everyone',
  'Good morning',
])('rejects an over-long or greeting title before grounding: %s', async title => {
  const { setDraft, jobs, notebook, input, artifacts } = setup()
  setDraft(request => ({ title: text(title),
    bullets: String(request.messages[0].content).includes('Slide kind: title') ? [] : facts.slice(0, 3).map((fact, i) => ({ ...text(fact, [`c${i + 1}`]), subBullets: [] })),
    talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }))
  jobs.enqueue({ notebookId: notebook.id, type: 'slides', title: 'Slides', input })
  await jobs.idle()
  expect(jobs.list(notebook.id)[0]).toMatchObject({ state: 'failed', error: 'Slides script returned an invalid slide' })
  expect(artifacts.listArtifacts(notebook.id)).toEqual([])
})

test('a 12-slide target asks for nine content slides plus title, recap and Sources from two Sources', async () => {
  const { input, setDraft, requests, run } = setup(12)
  input.sourceIds.push('unticked')
  setDraft(request => {
    const prompt = String(request.messages[0].content)
    const claims = JSON.parse(prompt.split('Claims:\n')[1]) as { id: string; claim: string }[]
    const unique = [...new Map(claims.map(claim => [claim.claim, claim])).values()].slice(0, 3)
    const points = unique.map(claim => text(claim.claim, [claim.id]))
    return { title: text('Trial design methods and performance evaluation across the selected studies'),
      bullets: prompt.includes('Slide kind: title') ? [] : points.map(point => ({ ...point, subBullets: [] })),
      talkingPoints: [points[0], points[1] ?? points[0]] }
  })
  const artifact = await run()
  expect(artifact.deck.slides.map(slide => slide.layout)).toEqual(['Title', ...Array<string>(9).fill('Bullets'), 'Recap', 'Sources'])
  expect(artifact.deck.slides.at(-1)?.bullets).toHaveLength(2)
  const contentRequests = requests.filter(request => request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('Slide kind: content'))
  expect(contentRequests).toHaveLength(9)
  expect(contentRequests.every(request => String(request.messages[0].content).includes('Target content slides: 9 (a target, not a limit)'))).toBe(true)
})

test.each(['', 'Use detailed bullets with sub-bullets.'])('splits overflow into new slides under the calm rules (%s)', async slideInstructions => {
  const { input, setDraft, run } = setup()
  input.slideInstructions = slideInstructions
  setDraft(request => {
    const kind = String(request.messages[0].content).includes('Slide kind: title') ? 'title'
      : String(request.messages[0].content).includes('Slide kind: recap') ? 'recap' : 'content'
    return { title: text('Overview'), bullets: kind === 'title' ? [] :
      Array.from({ length: kind === 'recap' ? 3 : 10 }, (_, i) => ({ ...text(facts[i % 4], [`c${i % 4 + 1}`]),
        subBullets: kind === 'content' && i === 0 ? [text(facts[1], ['c2'])] : [] })),
      talkingPoints: [text(facts[0], ['c1']), text(facts[1], ['c2'])] }
  })
  const { deck } = await run()
  const content = deck.slides.filter(slide => slide.layout === 'Bullets')
  expect(deck.slides.length).toBeGreaterThan(8)
  expect(deck.style.bulletLimit).toBe(slideInstructions ? 8 : 5)
  expect(content.flatMap(slide => slide.bullets).length).toBe(slideInstructions ? 50 : 55)
  for (const slide of content) {
    expect(slide.bullets.reduce((count, bullet) => count + 1 + bullet.subBullets.length, 0)).toBeLessThanOrEqual(slideInstructions ? 8 : 5)
    if (!slideInstructions) expect(slide.bullets.every(bullet => !bullet.subBullets.length)).toBe(true)
    expect(slide.notes.split('\n').filter(line => line.startsWith('- '))).toHaveLength(2)
  }
  const ids = deck.slides.flatMap(slide => slide.bullets.flatMap(bullet => [bullet.spanId, ...bullet.subBullets.map(sub => sub.spanId)]))
  expect(new Set(ids).size).toBe(ids.length)
})

test('checks titles, bullets, sub-bullets and notes; removes failed claims and repairs the recap from checked content', async () => {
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
  expect(JSON.stringify(artifact.deck)).not.toContain('99%')
  expect(artifact.deck.slides.at(-2)?.bullets).toHaveLength(3)
  for (const slide of artifact.deck.slides) {
    expect(slide.notes.split('\n').filter(line => line.startsWith('- ')).length).toBeGreaterThanOrEqual(2)
  }
  const content = artifact.deck.slides.find(slide => slide.layout === 'Bullets')!
  expect(content.bullets[0].subBullets).toEqual([{ id: expect.any(String), spanId: expect.any(String), text: facts[1], citationMarkers: ['1'] }])
  expect(artifact.report.cuts.length).toBeGreaterThan(0)
  expect(artifact.report.units.filter(unit => unit.original.kind !== 'heading' && unit.original.text.includes('99%')).every(unit => unit.outcome === 'cut' && unit.repairs.length === 2)).toBe(true)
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
  expect(requests.filter(request => request.response_format?.json_schema.name === 'slides_script')).toHaveLength(7)
  expect(requests.filter(request => String(request.messages[0].content).includes('Unit:\nTrial overview\n'))).toHaveLength(1)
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
  expect(deck.slides.at(-1)?.layout).toBe('Sources')
})
