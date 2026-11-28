import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import type { Deck, DeckSlide } from '../shared/deck'
import type { DeckVideoInput, VideoScript } from '../shared/video'
import type { LedgerClaim } from './source-ledger'
import { LlamaServer, type LlamaChatRequest, type LlamaChatResponse } from './llama-server'
import { runDevVideo } from './video-dev'
import type { VideoRenderer } from './video-render'
import { createArtifacts } from './artifacts'
import { createArtifactThemes } from './artifact-themes'
import { openDatabase } from './database'
import { claimsFromDeck, createDeckVideoJobType } from './deck-video-job'
import { EngineScheduler } from './engine-scheduler'
import { writeMonoPcmWav } from './higgs'
import { jobStageDirectoryName } from './job-stage-paths'
import { createJobs } from './jobs'
import { resolveStillsFigureFiles } from './scene-stills-media'
import { createWorkspace } from './workspace'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const reply = (json: unknown): LlamaChatResponse => ({ json, responseText: '', reasoningChars: 0,
  promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null })

const slidesJobId = '5c60b26c-40a8-4c9f-b83f-6cd17ffd7693'
const illustrationName = 'illustration-0123456789abcdef.png'
const illustrationUrl = `citadex-media://illustrations/${slidesJobId}/${illustrationName}`
const rate = 'The rate was 15%.'
const days = 'The trial lasted 7 days.'
const validation = 'Validation used held data.'
// What the fake writer says for each claim, and what it says about it in a Recap.
const spoken: Record<string, string> = { [rate]: 'The measured rate came to fifteen percent.', [days]: 'Everything ran across a single week.', [validation]: 'Held back samples checked the result.',
  'The study uses the public PMData dataset.': 'Researchers drew on the openly shared PMData collection.', 'Sixteen adults wore Fitbit watches.': 'Sixteen volunteers carried wrist trackers throughout.',
  'Every report uses five-point Likert scales.': 'Answers were given on five-step agreement scales.',
  'The set holds recorded brain signals.': 'Brain recordings make up the collection.', 'It is designed for analysing valence, arousal and dominance.': 'Its purpose is studying three emotional dimensions.',
  'The structure suits affective brain studies.': 'That layout fits research on affective responses.' }
const recapped: Record<string, string> = { [rate]: 'In short, fifteen percent was the headline number.', [days]: 'It all fit within seven days.', [validation]: 'Held out data backed it up.' }

const cite = (marker: string, sourceId: string, label: string, quote: string, spanId: string, page: number, passage: string) =>
  ({ marker, sourceId, label, spanId, citation: { sourceId, quote, passage: { page, text: passage } } })
const bullet = (id: string, text: string, marker: string) => ({ id, spanId: id, text, citationMarkers: [marker], subBullets: [] })

/** A finished Slides deck: three cited facts (one repeated in the Recap), an Illustration, a Sources slide and a Closing. */
function slidesDeck(columns = false): Deck {
  const base = { notes: '', bullets: [] as DeckSlide['bullets'], citations: [] as DeckSlide['citations'] }
  const slides: DeckSlide[] = [
    { ...base, layout: 'Title', kind: 'title', title: 'Training study', subtitle: 'Methods' },
    { ...base, layout: 'Bullets', title: 'Results', bullets: [bullet('slide-1-span-1', rate, '1'), bullet('slide-1-span-2', days, '1')],
      citations: [cite('1', 'selected', 'Trial', rate, 'slide-1-span-1', 2, `${rate} ${days}`), cite('1', 'selected', 'Trial', days, 'slide-1-span-2', 2, `${rate} ${days}`)] },
    { ...base, layout: 'Text and picture', title: 'Method', picture: { kind: 'illustration', src: illustrationUrl, alt: 'A paper boat' },
      bullets: [bullet('slide-2-span-1', validation, '2')], citations: [cite('2', 'second', 'Second paper', validation, 'slide-2-span-1', 9, validation)] },
    { ...base, layout: 'Recap', kind: 'recap', title: 'Key points', bullets: [bullet('slide-3-span-1', rate, '1')],
      citations: [cite('1', 'selected', 'Trial', rate, 'slide-3-span-1', 2, `${rate} ${days}`)] },
    { ...base, layout: 'Sources', kind: 'Sources', title: 'Sources', bullets: [{ id: 'source-selected', spanId: 'source-selected', text: '[1] Trial', subBullets: [] }] },
    { ...base, layout: 'Closing', title: 'Thank you', takeaway: 'Training helped' },
  ]
  if (columns) slides.splice(3, 0, columnsSlide())
  return { id: 'deck-1', title: 'Training study', theme: { id: 'night', tokens: { 'at-bg': '#101820' } }, style: { illustrationStyle: 'ink' }, slides }
}

function setup(options: { full?: boolean; claims?: boolean; columns?: boolean; deck?: Deck } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-deck-video-'))
  const databasePath = join(directory, 'test.db')
  const database = openDatabase(databasePath)
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'storage.root', directory)
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const other = workspace.create('Other')
  for (const [id, title] of [['selected', 'Trial'], ['second', 'Second paper']]) {
    database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES (?, ?, 'study.pdf', 'study.pdf', 'pdf', ?, 'ready', 'now')", id, id, title)
    database.run('INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, ?)', notebook.id, id)
  }
  const themes = createArtifactThemes(database)
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace })
  const deck = options.deck ?? slidesDeck(options.columns)
  if (options.claims === false) for (const slide of deck.slides) slide.citations = []
  const slides = artifacts.saveSlides({ jobId: slidesJobId, notebookId: notebook.id, deck, report: { checked: true, units: [], cuts: [], passedAfterRepair: [] },
    settings: { sourceIds: ['selected', 'second'], slideCount: 8, focus: 'Training', slideInstructions: 'Concise.', snapshot: themes.snapshot('paper') } })
  const elsewhere = artifacts.saveSlides({ jobId: 'f0000000-0000-4000-8000-000000000000', notebookId: other.id, deck: slidesDeck(), report: { units: [], cuts: [], passedAfterRepair: [] },
    settings: { sourceIds: ['selected'], slideCount: 8, snapshot: themes.snapshot('paper') } })
  // The Slides Job's own folder still holds the Illustration the deck shows.
  const illustrations = join(directory, 'Jobs', slidesJobId, jobStageDirectoryName(4, 'illustrations'))
  mkdirSync(illustrations, { recursive: true })
  writeFileSync(join(illustrations, illustrationName), 'illustration')

  const input: DeckVideoInput = { slidesArtifactId: slides.id, lengthMinutes: 1, presenterVoiceId: 'presenter', format: '16:9', teachingStyle: 'Standard', showCitations: true, showLaser: false }
  const requests: LlamaChatRequest[] = []
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async (request: LlamaChatRequest) => request.messages.length * 100,
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      const prompt = String(request.messages[0].content)
      const name = request.response_format?.json_schema.name
      if (name !== 'video_narration') throw new Error(`Unexpected request ${name}`)
      const offered = JSON.parse(prompt.split('\n\nClaims:\n')[1]) as { id: string; claim: string }[]
      const ending = /"layout":"Recap"/.test(prompt)
      return reply({ sentences: offered.map(claim => ({ kind: 'factual', text: (ending ? recapped : spoken)[claim.claim], claimIds: [claim.id] })) })
    },
  }
  const voices = join(directory, 'voices')
  const renders: Parameters<VideoRenderer['render']>[0][] = []
  const full = options.full ? (() => {
    mkdirSync(voices)
    writeFileSync(join(voices, 'catalogue.json'), JSON.stringify({ voices: [{ id: 'presenter', name: 'Presenter', reference: 'presenter.wav', referenceText: 'Reference words.' }] }))
    const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
    const render = async (request: Parameters<VideoRenderer['render']>[0]) => { renders.push(request); writeFileSync(request.outputPath, 'MP4'); return { renderSeconds: 1, videoEncoderPath: 'hardware', audioEncoderPath: 'native' } }
    return {
      audio: { audioEngine, voicesDirectory: voices, voiceLines: (async ({ texts }: { texts: string[] }) => texts.map(() => writeMonoPcmWav({ sampleRate: 24_000, samples: new Int16Array(24_000).fill(1000) }))) as never },
      render: { renderer: { render }, figureFiles: (value: Deck) => resolveStillsFigureFiles(databasePath, value), artifacts },
    }
  })() : {}
  const deps = { database, engine, groundingEnabled: false, artifacts, ...full }
  const jobs = createJobs(database, { storageRoot: directory, scheduler: new EngineScheduler(), types: [createDeckVideoJobType(deps)] })
  cleanups.push(() => jobs.stop())
  async function run(patch: Partial<DeckVideoInput> = {}) {
    const queued = jobs.enqueue({ notebookId: notebook.id, type: 'deck-video', title: 'Video', input: { ...input, ...patch } })
    await jobs.idle()
    return jobs.list(notebook.id).find(job => job.id === queued.id)!
  }
  async function runScript(patch: Partial<DeckVideoInput> = {}) {
    const job = await run(patch)
    expect(job.error).toBeNull()
    expect(job.state).toBe('done')
    return { job, script: JSON.parse(readFileSync(job.stages.find(stage => stage.name === 'save')!.outputPath!, 'utf8')) as VideoScript }
  }
  return { directory, database, notebook, other, slides, elsewhere, input, requests, engine, deps, jobs, artifacts, renders, run, runScript }
}

test('the Make video Job has its own stage order: read the slides, narrate, check, save, then record, render and save the video', () => {
  const base = { database: {} as never, engine: {} as never, artifacts: {} as never }
  const names = (type: ReturnType<typeof createDeckVideoJobType>) => type.stages.map(stage => [stage.name, stage.step])
  expect(createDeckVideoJobType(base).type).toBe('deck-video')
  // No ledger, figures, script, claim checks of the deck or Illustrations stage: the deck is used as it is.
  expect(names(createDeckVideoJobType(base))).toEqual([
    ['deck', 'Reading the slides'], ['narration', 'Writing the narration'], ['narration-grounding', 'Checking claims'], ['save', 'Saving the narration'],
  ])
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
  const render = { renderer: { render: vi.fn() }, figureFiles: () => ({}), artifacts: { saveVideo: vi.fn() } as never }
  expect(names(createDeckVideoJobType({ ...base, audio: { audioEngine, voicesDirectory: 'voices' }, render })).slice(4)).toEqual([
    ['narration-audio', 'Recording narration'], ['render', 'Rendering'], ['save-video', 'Saving the video'],
  ])
  expect(() => createDeckVideoJobType({ ...base, render })).toThrow('needs the narration audio stage')
})

test('the deck stage rebuilds one claim per distinct cited passage, worded as the slide that cites it', async () => {
  const { jobs, notebook, input, run } = setup()
  const job = await run()
  expect(job.error).toBeNull()
  const output = JSON.parse(readFileSync(job.stages[0].outputPath!, 'utf8')) as { deck: Deck; report: unknown; claims: LedgerClaim[]; groundingEnabled: boolean }
  expect(jobs.list(notebook.id)).toHaveLength(1)
  // The Recap cites the first fact again, but it is one passage, and the claim is the Results slide's own wording.
  expect(output.claims).toEqual([
    { id: 'c1', sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: `${rate} ${days}`, quote: rate, claim: rate },
    { id: 'c2', sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: `${rate} ${days}`, quote: days, claim: days },
    { id: 'c3', sourceId: 'second', sourceTitle: 'Second paper', location: { type: 'page', number: 9 }, passageText: validation, quote: validation, claim: validation },
  ])
  expect(output.groundingEnabled).toBe(false)
  // The slides were checked, but this Job's narration was not (grounding is off), so the video's report says so.
  expect(output.report).toMatchObject({ checked: false })
  expect(output.deck.slides.map(slide => slide.layout)).toEqual(['Title', 'Bullets', 'Text and picture', 'Recap', 'Sources', 'Closing'])
  expect(input.slidesArtifactId).toBeTruthy()
})

test.each([[true, true, true], [true, false, false], [false, true, false], [false, false, false]])(
  'the video report is checked only when the slides report (%s) and the grounding setting (%s) both are: %s', async (slidesChecked, grounding, expected) => {
    const { deps, slides, notebook, directory } = setup()
    const artifacts = { getSlides: (id: string) => ({ ...deps.artifacts.getSlides(id), report: { checked: slidesChecked, units: [], cuts: [], passedAfterRepair: [] } }) }
    const stage = createDeckVideoJobType({ ...deps, artifacts, groundingEnabled: grounding }).stages[0]
    const result = await stage.run({ jobId: 'job', notebookId: notebook.id, input: { slidesArtifactId: slides.id, lengthMinutes: 1, presenterVoiceId: 'p', format: '16:9', teachingStyle: 'Standard', showCitations: false, showLaser: true },
      outputPaths: [], workDirectory: directory, signal: new AbortController().signal, reportProgress: () => {}, runEngine: () => { throw new Error('No model') }, piece: async () => '' })
    expect('json' in result && (result.json as { report: { checked: boolean } }).report.checked).toBe(expected)
  })

/** A Two columns slide as the Slides Job saves it: positional span ids (heading 0, bullets 1-2, heading 3, bullet 4), here carrying another slide's number. */
const pmdata = ['The study uses the public PMData dataset.', 'Sixteen adults wore Fitbit watches.', 'Every report uses five-point Likert scales.']
function columnsSlide(): DeckSlide {
  const at = (k: number, text: string) => cite('1', 'selected', 'Trial', `The source says: ${text}`, `slide-9-span-${k}`, 4, pmdata.map(item => `The source says: ${item}`).join(' '))
  return { notes: '', bullets: [], layout: 'Two columns', title: 'Data sources', fieldCitationMarkers: {},
    columns: [{ heading: 'Dataset composition', bullets: [pmdata[0], pmdata[1]] }, { heading: 'Reporting', bullets: [pmdata[2]] }],
    citations: [at(0, pmdata[0]), at(0, pmdata[1]), at(1, pmdata[0]), at(2, pmdata[1]), at(3, pmdata[2]), at(4, pmdata[2]), at(6, pmdata[0])] }
}

test('claims on a layout-field slide are worded as the bullet that states them, not its part heading, and the deck names real units', () => {
  const deck: Deck = { ...slidesDeck(), slides: [columnsSlide()] }
  const claims = claimsFromDeck(deck)
  expect(claims.map(claim => claim.claim)).toEqual(pmdata)
  expect(deck.slides[0].citations.map(citation => citation.spanId).slice(0, 3)).toEqual(['slide-0-columns-0-heading', 'slide-0-columns-0-heading', 'slide-0-columns-0-bullets-0'])
})

test('every sentence on a Two columns slide points at the unit that states its claim', async () => {
  const { runScript } = setup({ columns: true })
  const { script } = await runScript()
  const index = script.deck.slides.findIndex(slide => slide.layout === 'Two columns')
  const sentences = script.narration[index].sentences
  const factual = sentences.filter(sentence => sentence.kind === 'factual')
  expect(factual).toHaveLength(3)
  // Each fact lasers its own bullet, so the pointing spreads over the slide instead of sitting on the first heading.
  expect(factual.map(sentence => sentence.cues[0]?.spanId)).toEqual([`slide-${index}-columns-0-bullets-0`, `slide-${index}-columns-0-bullets-1`, `slide-${index}-columns-1-bullets-0`])
  for (const sentence of sentences) for (const id of [...sentence.revealSpanIds, ...sentence.cues.map(cue => cue.spanId)]) expect(id.startsWith(`slide-${index}-`)).toBe(true)
})

/** A Bullets slide whose three bullets cite the same quote, then a later slide and the Recap citing it again; notes cite it by numbers no bullet has. */
const sharedQuote = 'The set holds signals and is designed for analysing valence, arousal and dominance, so it suits affective brain studies.'
const sharedUnits = ['The set holds recorded brain signals.', 'It is designed for analysing valence, arousal and dominance.', 'The structure suits affective brain studies.']
function sharedQuoteDeck(): Deck {
  const base = { notes: '', bullets: [] as DeckSlide['bullets'], citations: [] as DeckSlide['citations'] }
  const at = (id: string) => cite('1', 'selected', 'Trial', sharedQuote, id, 2, sharedQuote)
  const unit = (id: string, text: string) => ({ id, spanId: id, text, citationMarkers: ['1'], subBullets: [] })
  return { ...slidesDeck(), slides: [
    { ...base, layout: 'Title', kind: 'title', title: 'Emotion study' },
    { ...base, layout: 'Bullets', title: 'Emotion dataset', bullets: sharedUnits.map((text, i) => unit(`slide-1-span-${i + 1}`, text)), citations: [1, 2, 3, 5, 6].map(k => at(`slide-1-span-${k}`)) },
    { ...base, layout: 'Bullets', title: 'Dataset again', bullets: [unit('slide-2-span-1', 'The collection suits brain research.')], citations: [at('slide-2-span-1')] },
    { ...base, layout: 'Recap', kind: 'recap', title: 'Key points', bullets: [unit('slide-3-span-1', 'The set suits affective brain studies.')], citations: [at('slide-3-span-1')] },
    { ...base, layout: 'Closing', title: 'Thank you', takeaway: 'Brain data' },
  ] }
}

test('units of one slide that cite the same quote each become a claim worded as that unit; other slides add none', () => {
  const claims = claimsFromDeck(sharedQuoteDeck())
  expect(claims.map(claim => [claim.id, claim.claim, claim.quote])).toEqual(sharedUnits.map((text, i) => [`c${i + 1}`, text, sharedQuote]))
})

test('a slide whose bullets share one quote narrates each bullet and points at it', async () => {
  const { runScript } = setup({ deck: sharedQuoteDeck() })
  const { script } = await runScript()
  const facts = script.narration[1].sentences.filter(sentence => sentence.kind === 'factual')
  expect(facts).toHaveLength(3)
  expect(facts.map(sentence => sentence.cues[0]?.spanId)).toEqual(['slide-1-span-1', 'slide-1-span-2', 'slide-1-span-3'])
})

test('claims are worded from layout fields too, keep a Source figure, fall back to the quote and skip a citation without a passage', () => {
  const base = { notes: '', bullets: [] as DeckSlide['bullets'] }
  const passage = { sourceId: 'selected', passage: { page: 4, text: 'Full passage.' } }
  const claims = claimsFromDeck({ slides: [
    { ...base, layout: 'Recap', title: 'Early recap', citations: [cite('1', 'selected', 'Trial', 'Quote one.', 'slide-0-span-1', 4, 'Full passage.')] },
    { ...base, layout: 'Cards', title: 'Cards', cards: [{ heading: 'Rate', text: 'It was 15%.' }], spanIds: { 'cards.0': 'slide-1-span-3' },
      citations: [{ marker: '1', sourceId: 'selected', label: 'Trial', spanId: 'slide-1-span-3', citation: { ...passage, quote: 'Quote one.' } },
        { marker: '1', sourceId: 'selected', label: 'Trial', spanId: 'gone', citation: { ...passage, quote: 'Quote two.', figureId: 'figure-1' } },
        { marker: '1', sourceId: 'selected', label: 'Trial', spanId: 'slide-1-span-3' }] },
  ] })
  // The Recap came first, but the content slide that states the fact words the claim.
  expect(claims).toEqual([
    { id: 'c1', sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 4 }, passageText: 'Full passage.', quote: 'Quote one.', claim: 'Rate: It was 15%.' },
    { id: 'c2', sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 4 }, passageText: 'Full passage.', quote: 'Quote two.', claim: 'Quote two.', figureId: 'figure-1' },
  ])
})

test('the Job runs only the Video stages, with no ledger, figures, script, grounding or Illustrations work and no model request for the deck', async () => {
  const { run, requests } = setup()
  const job = await run()
  expect(job.error).toBeNull()
  expect(job.state).toBe('done')
  expect(job.stages.map(stage => stage.name)).toEqual(['deck', 'narration', 'narration-grounding', 'save'])
  const names = requests.map(request => request.response_format?.json_schema.name)
  expect(names.length).toBeGreaterThan(0)
  expect(new Set(names)).toEqual(new Set(['video_narration']))
})

test('claims land on the slides that cite them: each content slide is offered its own claims, the Recap its restated ones', async () => {
  const { requests, runScript } = setup()
  const { script } = await runScript()
  const offeredTo = (title: string) => requests.filter(request => String(request.messages[0].content).includes(`"title":"${title}"`))
    .flatMap(request => (JSON.parse(String(request.messages[0].content).split('\n\nClaims:\n')[1]) as { claim: string }[]).map(claim => claim.claim))
  expect(new Set(offeredTo('Results'))).toEqual(new Set([rate, days]))
  expect(new Set(offeredTo('Method'))).toEqual(new Set([validation]))
  const sentences = (title: string) => script.narration[script.deck.slides.findIndex(slide => slide.title === title)].sentences
  expect(sentences('Results').map(sentence => sentence.text)).toEqual(expect.arrayContaining([spoken[rate], spoken[days]]))
  expect(sentences('Method').map(sentence => sentence.text)).toContain(spoken[validation])
  expect(sentences('Method').map(sentence => sentence.text)).not.toContain(spoken[rate])
  // Narration cites the Sources' own quotes.
  expect(sentences('Results').find(sentence => sentence.text === spoken[rate])!.citations).toEqual([
    { sourceId: 'selected', quote: rate, passage: { page: 2, text: `${rate} ${days}` } },
  ])
  expect(sentences('Method').find(sentence => sentence.text === spoken[validation])!.citations[0]).toMatchObject({ sourceId: 'second', quote: validation })
})

test('the saved script keeps the deck exactly: theme, Illustration, citations and span ids, with the Sources slide moved after Closing', async () => {
  const { runScript, slides, artifacts } = setup()
  const { script, job } = await runScript()
  const original = artifacts.getSlides(slides.id).deck
  expect(script.deck.theme).toEqual(original.theme)
  expect(script.deck.id).toBe(original.id)
  expect(script.deck.title).toBe(original.title)
  expect(script.deck.style).toEqual(original.style)
  const picture = script.deck.slides.find(slide => slide.title === 'Method')!.picture
  expect(picture).toEqual({ kind: 'illustration', src: illustrationUrl, alt: 'A paper boat' })
  const layouts = script.deck.slides.map(slide => slide.layout)
  expect(layouts).toEqual(['Title', 'Bullets', 'Text and picture', 'Recap', 'Closing', 'Sources'])
  // Span ids of the slides that kept their place are the deck's own.
  expect(script.deck.slides[1].bullets.map(item => item.spanId)).toEqual(['slide-1-span-1', 'slide-1-span-2'])
  expect(script.deck.slides[1].citations.map(citation => citation.spanId)).toEqual(['slide-1-span-1', 'slide-1-span-2'])
  expect(script.deck.slides[2].bullets[0].spanId).toBe('slide-2-span-1')
  expect(script.deck.slides[1].citations).toEqual(original.slides[1].citations)
  // The video's settings are the Slides Artifact's Sources, the Job's video choices and the Artifact's theme snapshot.
  expect(script.settings).toMatchObject({ sourceIds: ['selected', 'second'], focus: 'Training', lengthMinutes: 1, format: '16:9', teachingStyle: 'Standard', presenterVoiceId: 'presenter', showCitations: true, showLaser: false })
  expect('snapshot' in script.settings && script.settings.snapshot.theme.id).toBe('paper')
  expect(script.narration[0].sentences[0]).toMatchObject({ id: 'narration-welcome', kind: 'connective' })
  expect(script.chapters.map(chapter => chapter.title)).toEqual(script.deck.slides.map(slide => slide.title))
  expect(JSON.parse(readFileSync(join(job.stages.find(stage => stage.name === 'save')!.outputPath!.replace(/\.json$/, ''), 'video-script.json'), 'utf8'))).toEqual(script)
  // The Slides Artifact itself is not touched.
  expect(artifacts.getSlides(slides.id).deck).toEqual(original)
})

test('the whole Job saves a video Artifact with the Slides Artifact\'s Sources, theme and Illustration', async () => {
  const { jobs, notebook, input, artifacts, renders, directory } = setup({ full: true })
  const queued = jobs.enqueue({ notebookId: notebook.id, type: 'deck-video', title: 'Video', input })
  await jobs.idle()
  const job = jobs.list(notebook.id).find(job => job.id === queued.id)!
  expect(job.error).toBeNull()
  expect(job.state).toBe('done')
  expect(job.stages.map(stage => stage.name)).toEqual(['deck', 'narration', 'narration-grounding', 'save', 'narration-audio', 'render', 'save-video'])
  expect(renders).toHaveLength(1)
  expect(renders[0].theme).toEqual({ id: 'night', tokens: { 'at-bg': '#101820' } })
  expect(Object.keys(renders[0].figureFiles)).toEqual([illustrationUrl])
  const video = artifacts.listArtifacts(notebook.id).find(artifact => artifact.kind === 'video')!
  expect(video).toMatchObject({ title: 'Training study', sourceIds: ['selected', 'second'] })
  const saved = artifacts.getVideo(video.id)
  expect(saved.script.deck.theme).toEqual({ id: 'night', tokens: { 'at-bg': '#101820' } })
  const copy = saved.script.deck.slides.find(slide => slide.title === 'Method')!.picture!.src
  expect(copy.startsWith(join(directory, 'Artifacts', video.id))).toBe(true)
  expect(existsSync(copy)).toBe(true)
  expect(Object.keys(saved.formats)).toEqual(['landscape'])
})

test('a Slides Artifact of another Notebook, a missing one and a deck that cites nothing each stop the Job with a plain message', async () => {
  const { run, elsewhere, other } = setup()
  expect(other.id).toBeTruthy()
  const foreign = await run({ slidesArtifactId: elsewhere.id })
  expect(foreign.state).toBe('failed')
  expect(foreign.error).toContain('not in this Notebook')
  const missing = await run({ slidesArtifactId: 'no-such-artifact' })
  expect(missing.state).toBe('failed')
  expect(missing.error).toContain('Artifact not found')
  const empty = setup({ claims: false })
  const none = await empty.run()
  expect(none.state).toBe('failed')
  expect(none.error).toContain('cite no Sources')
})

test('video:dev --slides-artifact runs the Make video Job with a fake LLM, prints the usual summary and checks the Artifact first', async () => {
  const { directory, slides, elsewhere, notebook, engine, jobs } = setup()
  await jobs.stop()
  vi.stubEnv('CITADEX_DATABASE_PATH', join(directory, 'test.db'))
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(LlamaServer.prototype, 'start').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'stop').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'isRunning').mockReturnValue(true)
  vi.spyOn(LlamaServer.prototype, 'countChatTokens').mockResolvedValue(100)
  vi.spyOn(LlamaServer.prototype, 'chat').mockImplementation(engine.chat)
  try {
    const args = ['--notebook', notebook.id, '--slides-artifact', slides.id, '--minutes', '1', '--teaching-style', 'Simple', '--citations', 'on', '--laser', 'off', '--grounding', 'off', '--audio', 'off']
    const path = await runDevVideo(args)
    expect(path).toContain(join(directory, 'Jobs'))
    const script = JSON.parse(readFileSync(path!, 'utf8')) as VideoScript
    expect(script.settings).toMatchObject({ lengthMinutes: 1, teachingStyle: 'Simple', showCitations: true, showLaser: false, sourceIds: ['selected', 'second'] })
    expect(script.deck.theme).toEqual({ id: 'night', tokens: { 'at-bg': '#101820' } })
    const output = log.mock.calls.flat().join('\n')
    expect(output).toContain('deck: Reading the slides')
    expect(output).not.toContain('ledger:')
    expect(output).toMatch(/1\. Title.*narration words: \d+/)
    expect(output).toContain('Total estimated minutes:')
    expect(output).toContain('Verification report: Not checked')
    expect(output).toContain(`Video script: ${path}`)
    // The Artifact must be a Slides Artifact of that Notebook.
    await expect(runDevVideo(['--notebook', notebook.id, '--slides-artifact', elsewhere.id, '--audio', 'off'])).rejects.toThrow('is not a Slides Artifact in this Notebook')
    await expect(runDevVideo(['--notebook', notebook.id, '--slides-artifact', 'missing', '--audio', 'off'])).rejects.toThrow('is not a Slides Artifact in this Notebook')
  } finally { vi.restoreAllMocks(); vi.unstubAllEnvs() }
})

test('the Job refuses a bad length or Teaching style before writing anything', async () => {
  const { run, requests } = setup()
  expect((await run({ lengthMinutes: 0 })).error).toContain('Video length must be 1')
  expect((await run({ lengthMinutes: 61 })).state).toBe('failed')
  expect((await run({ teachingStyle: 'Hard' as never })).error).toContain('Invalid Teaching style')
  expect(requests).toEqual([])
})
