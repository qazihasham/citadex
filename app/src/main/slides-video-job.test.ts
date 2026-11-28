import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createArtifactThemes } from './artifact-themes'
import { EngineScheduler } from './engine-scheduler'
import { createJobs } from './jobs'
import { createSlidesVideoJobType } from './slides-video-job'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'
import type { SlidesVideoSettings, VideoScript } from '../shared/video'
import type { SourceDeck } from '../shared/deck'
import type { VideoRenderer } from './video-render'
import type { readSourceDeck } from './source-deck'
import { createArtifacts } from './artifacts'
import { writeMonoPcmWav } from './higgs'
import { resolveStillsFigureFiles } from './scene-stills-media'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const reply = (json: unknown): LlamaChatResponse => ({ json, responseText: '', reasoningChars: 0,
  promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null })

// Page 3 is only a picture with nothing to say; page 4 is a picture the deck Source has a (figure) passage about; page 5 is a one-word
// heading with no claim; page 6 has 25 words of text the ledger finds no claim in, so its own lines are its claims, and the writer says little about it.
const pageTexts = ['Gradient descent\nOptimizes network weights\nUses momentum and small steps', 'Learning rate\nWarmup steps matter', '', '', 'Questions?', 'Pilot stations\nTwo regional stations will host the pilot programme during the first year of the project\nand report back on trainee scores every quarter.']
const deckPassages: [number, string][] = [[1, 'Gradient descent optimizes network weights.'], [2, 'Warmup steps raise the learning rate.'], [4, 'The chart shows accuracy rising.']]
const paperPassage = 'Momentum and small steps stabilise descent in practice.'

function fakeDeck(calls: Parameters<typeof readSourceDeck>[0][], titleHeight = 40): typeof readSourceDeck {
  return async options => {
    calls.push(options)
    mkdirSync(options.workDir, { recursive: true })
    const deck: SourceDeck = { kind: 'source', id: options.id, title: options.title, pages: pageTexts.map((text, index) => {
      const image = join(options.workDir, `page-${String(index + 1).padStart(3, '0')}.png`)
      writeFileSync(image, 'PNG')
      const spans = text.split('\n').filter(Boolean).map((line, spanIndex) => ({ id: `page-${index + 1}-span-${spanIndex + 1}`, text: line,
        box: { x: 100, y: 100 + spanIndex * 60, width: 600, height: index === 0 && spanIndex === 0 ? titleHeight : 40 } }))
      return { image, width: 1920, height: 1080, text, spans, imageOnly: spans.length === 0 }
    }) }
    return deck
  }
}

function setup(options: { minutes?: number; full?: boolean; titled?: boolean } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-video-'))
  const database = openDatabase(join(directory, 'test.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const notebook = createWorkspace(database).create('Research')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('deck', 'deck', 'lecture.pdf', ?, 'pdf', 'Optimisation lecture', 'ready', 'now')", join(directory, 'lecture.pdf'))
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('paper', 'paper', 'paper.pdf', 'paper.pdf', 'pdf', 'Training paper', 'ready', 'now')")
  for (const [number, text] of deckPassages) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES (?, 'deck', 'page', ?, ?)", `deck-${number}`, number, text)
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('paper-1', 'paper', 'page', 9, ?)", paperPassage)
  database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, 'deck'), (?, 'paper')", notebook.id, notebook.id)
  const themes = createArtifactThemes(database)
  const input: SlidesVideoSettings = { deckSourceId: 'deck', sourceIds: ['paper'], lengthMinutes: options.minutes ?? 3, presenterVoiceId: 'presenter', format: '16:9',
    teachingStyle: 'Standard', showCitations: true, showLaser: false, focus: 'Training', snapshot: themes.snapshot(themes.getDefaultTheme().id) }
  const requests: LlamaChatRequest[] = []
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async (request: LlamaChatRequest) => request.messages.length * 100,
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      const prompt = String(request.messages[0].content)
      const name = request.response_format?.json_schema.name
      if (name === 'claim_ledger') return reply({ claims: [...prompt.matchAll(/\[p(\d+)\] ([^\n]*)/g)].map(([, id, text]) => ({ passageId: `p${id}`, claim: text, quote: text })) })
      if (name === 'video_narration') {
        const offered = JSON.parse(prompt.split('\n\nClaims:\n')[1]) as { id: string; claim: string }[]
        // The writer names the line each sentence is about, and the kind of mark, as the page prompt asks.
        const marks = (claim: string) => claim.startsWith('Momentum') ? [{ type: 'emphasis', spanId: 'page-1-span-3' }]
          : claim.startsWith('Gradient descent optimizes') ? [{ type: 'highlight', spanId: 'page-1-span-2' }] : []
        return reply({ sentences: offered.map(claim => ({ kind: 'factual', text: claim.claim.startsWith('Pilot') ? 'The pilot is described briefly.' : claim.claim.startsWith('and report') ? 'Quarterly reports are mentioned.' : `The Source explains that ${claim.claim.charAt(0).toLowerCase()}${claim.claim.slice(1)}`, claimIds: [claim.id],
          ...(prompt.includes('cues: the marks') ? { cues: marks(claim.claim) } : {}) })) })
      }
      throw new Error(`Unexpected request ${name}`)
    },
  }
  const deckCalls: Parameters<typeof readSourceDeck>[0][] = []
  const workspace = createWorkspace(database)
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace })
  const voices = join(directory, 'voices')
  const renders: Parameters<VideoRenderer['render']>[0][] = []
  const full = options.full ? (() => {
    mkdirSync(voices)
    writeFileSync(join(voices, 'catalogue.json'), JSON.stringify({ voices: [{ id: 'presenter', name: 'Presenter', reference: 'presenter.wav', referenceText: 'Reference words.' }] }))
    const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
    const render = async (input: Parameters<VideoRenderer['render']>[0]) => { renders.push(input); writeFileSync(input.outputPath, 'MP4'); return { renderSeconds: 1, videoEncoderPath: 'hardware', audioEncoderPath: 'native' } }
    return {
      audio: { audioEngine, voicesDirectory: voices, voiceLines: (async ({ texts }: { texts: string[] }) => texts.map(() => writeMonoPcmWav({ sampleRate: 24_000, samples: new Int16Array(24_000).fill(1000) }))) as never },
      render: { renderer: { render }, figureFiles: (deck: Parameters<typeof resolveStillsFigureFiles>[1]) => resolveStillsFigureFiles(join(directory, 'test.db'), deck), artifacts },
    }
  })() : {}
  const deps = { database, engine, groundingEnabled: false, appDataDirectory: join(directory, 'app-data'), readDeck: fakeDeck(deckCalls, options.titled ? 100 : 40), ...full }
  const scheduler = new EngineScheduler()
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [createSlidesVideoJobType(deps)] })
  cleanups.push(() => jobs.stop())
  async function run(settings: SlidesVideoSettings = input) {
    const queued = jobs.enqueue({ notebookId: notebook.id, type: 'slides-video', title: 'Video', input: settings })
    await jobs.idle()
    const job = jobs.list(notebook.id).find(job => job.id === queued.id)!
    expect(job.error).toBeNull()
    expect(job.state).toBe('done')
    return { job, script: JSON.parse(readFileSync(job.stages.at(-1)!.outputPath!, 'utf8')) as VideoScript }
  }
  return { directory, database, notebook, input, requests, deckCalls, deps, jobs, run, artifacts, renders }
}

test('the Slides to video Job has its own stage order with a step for each, ending in the audio, render and save stages', () => {
  const base = { database: {} as never, engine: {} as never, appDataDirectory: 'app-data' }
  const names = (type: ReturnType<typeof createSlidesVideoJobType>) => type.stages.map(stage => [stage.name, stage.step])
  expect(createSlidesVideoJobType(base).type).toBe('slides-video')
  expect(names(createSlidesVideoJobType(base))).toEqual([
    ['deck', 'Reading the slides'], ['ledger', 'Reading the Sources'], ['narration', 'Writing the script'],
    ['narration-grounding', 'Checking claims'], ['save', 'Saving the script'],
  ])
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
  const render = { renderer: { render: vi.fn() }, figureFiles: () => ({}), artifacts: { saveVideo: vi.fn() } as never }
  expect(names(createSlidesVideoJobType({ ...base, audio: { audioEngine, voicesDirectory: 'voices' }, render })).slice(5)).toEqual([
    ['narration-audio', 'Recording narration'], ['render', 'Rendering'], ['save-video', 'Saving the video'],
  ])
  expect(() => createSlidesVideoJobType({ ...base, render })).toThrow('needs the narration audio stage')
})

test('reads the deck Source into its stage folder, then the ledger covers each deck page and the other Sources', async () => {
  const { run, deckCalls, directory, requests } = setup()
  await run()
  expect(deckCalls).toHaveLength(1)
  expect(deckCalls[0]).toMatchObject({ id: 'deck', title: 'Optimisation lecture', path: join(directory, 'lecture.pdf'), appDataDirectory: join(directory, 'app-data') })
  expect(deckCalls[0].workDir.replaceAll('\\', '/')).toMatch(/Jobs\/[^/]+\/01-deck$/)
  const ledgerRequests = requests.filter(request => request.response_format?.json_schema.name === 'claim_ledger').map(request => String(request.messages[0].content))
  // The deck is asked about a page at a time (pages 1, 2 and 4 have text in the Source), then the other Source once.
  expect(ledgerRequests).toHaveLength(4)
  expect(ledgerRequests[0]).toContain('Gradient descent optimizes network weights.')
  expect(ledgerRequests[0]).not.toContain('Warmup steps')
  expect(ledgerRequests[1]).toContain('Warmup steps raise the learning rate.')
  expect(ledgerRequests[2]).toContain('The chart shows accuracy rising.')
  expect(ledgerRequests[3]).toContain('Momentum and small steps')
  expect(ledgerRequests[0]).toContain('Training')
})

test('a text page the ledger finds no claim in gets claims from its own lines, so every claim has a unique id and a quote from the page', async () => {
  const { run } = setup()
  const { job } = await run()
  const { claims } = JSON.parse(readFileSync(job.stages[1].outputPath!, 'utf8')) as { claims: { id: string; sourceId: string; quote: string; passageText: string; location: { number: number } }[] }
  expect(new Set(claims.map(claim => claim.id)).size).toBe(claims.length)
  expect(claims.map(claim => claim.id)).toEqual(claims.map((_claim, index) => `c${index + 1}`))
  const own = claims.filter(claim => claim.location.number === 6)
  expect(own.map(claim => claim.quote)).toEqual(['Pilot stations Two regional stations will host the pilot programme during the first year of the project', 'and report back on trainee scores every quarter.'])
  expect(own.every(claim => claim.sourceId === 'deck' && claim.passageText.includes(claim.quote))).toBe(true)
  // Pages the ledger did find claims in, the picture page with nothing to say, and the one-word heading get none of their own.
  expect(claims.filter(claim => claim.location.number === 3 || claim.location.number === 5)).toEqual([])
  expect(claims.filter(claim => claim.location.number === 1).every(claim => claim.sourceId === 'deck')).toBe(true)
})

test('saves a default-theme deck of Source pages and a Sources card, with the settings and the welcome on page 1', async () => {
  const { run, input } = setup()
  const { script } = await run()

  expect(script.deck.title).toBe('Optimisation lecture')
  expect(script.deck.theme).toEqual(input.snapshot.theme)
  expect(script.deck.slides.map(slide => slide.layout)).toEqual(['SourcePage', 'SourcePage', 'SourcePage', 'SourcePage', 'SourcePage', 'SourcePage', 'Sources'])
  expect(script.deck.slides.map(slide => slide.title)).toEqual(['Gradient descent', 'Learning rate', 'Page 3', 'Page 4', 'Questions?', 'Pilot stations', 'Sources'])
  const pages = script.deck.slides.filter(slide => slide.layout === 'SourcePage')
  expect(pages.map(page => page.pageNumber)).toEqual([1, 2, 3, 4, 5, 6])
  expect(pages.map(page => page.imageOnly)).toEqual([false, false, true, true, false, false])
  for (const page of pages) expect(existsSync(page.image)).toBe(true)
  const sources = script.deck.slides.at(-1)!
  expect(sources.bullets.map(bullet => bullet.text)).toEqual(['[1] Optimisation lecture', '[2] Training paper'])
  expect(script.settings).toEqual(input)
  expect(script.chapters.map(chapter => chapter.slideIndex)).toEqual([0, 1, 2, 3, 4, 5, 6])
  expect(script.narration.map(chapter => chapter.slideIndex)).toEqual([0, 1, 2, 3, 4, 5, 6])

  const first = script.narration[0].sentences
  expect(first[0]).toMatchObject({ id: 'narration-welcome', kind: 'connective', citations: [] })
  expect(first[0].text).toMatch(/Optimisation lecture/)
  expect(script.narration.slice(1).flatMap(chapter => chapter.sentences).some(sentence => sentence.id === 'narration-welcome')).toBe(false)
  expect(script.wordCount).toBeGreaterThan(0)
  expect(script.warnings).toBeUndefined()
})

test('cues go only on text pages, and only on that page\'s own span ids; image-only pages have none', async () => {
  const { run } = setup()
  const { script } = await run()
  const spanIds = script.deck.slides.map(slide => slide.layout === 'SourcePage' ? slide.spans.map(span => span.id) : [])
  for (const chapter of script.narration) {
    for (const sentence of chapter.sentences) {
      for (const cue of sentence.cues) expect(spanIds[chapter.slideIndex]).toContain(cue.spanId)
      for (const id of sentence.revealSpanIds) expect(spanIds[chapter.slideIndex]).toContain(id)
    }
  }
  const cues = (index: number) => script.narration[index].sentences.flatMap(sentence => sentence.cues)
  expect(cues(0).length).toBeGreaterThan(0)
  expect(cues(1).length).toBeGreaterThan(0)
  expect(cues(2)).toEqual([])
  expect(cues(3)).toEqual([])
  expect(cues(4).map(cue => cue.spanId)).toEqual(['page-5-span-1'])
  expect(cues(5).length).toBeGreaterThan(0)
  // Page 4 is a picture with a claim: it is narrated, with nothing to point at.
  expect(script.narration[3].sentences.length).toBeGreaterThan(0)
})

test('each cue lands on the line its sentence is about, and the marks are a mix of laser, ring and highlighter, not all on the title', async () => {
  const { run } = setup()
  const { script } = await run()
  const first = script.narration[0].sentences.filter(sentence => sentence.id !== 'narration-welcome')
  // The fake writer says: a highlight on line 2 for the gradient sentence, a ring on line 3 for the momentum sentence.
  const byText = (text: string) => first.find(sentence => sentence.text.includes(text))!
  expect(byText('gradient descent optimizes').cues).toEqual([{ type: 'highlight', spanId: 'page-1-span-2' }])
  expect(byText('momentum and small steps').cues).toEqual([{ type: 'emphasis', spanId: 'page-1-span-3' }])
  // Where the writer named nothing, the cue still goes to the line the sentence shares its words with, never blindly to the first line.
  const second = script.narration[1].sentences
  expect(second.flatMap(sentence => sentence.cues).every(cue => cue.spanId.startsWith('page-2-span-'))).toBe(true)
  const all = script.narration.flatMap(chapter => chapter.sentences.flatMap(sentence => sentence.cues))
  expect(new Set(all.map(cue => cue.type)).size).toBeGreaterThanOrEqual(3)
  const onFirstLine = all.filter(cue => /-span-1$/.test(cue.spanId)).length
  expect(onFirstLine / all.length).toBeLessThanOrEqual(0.5)
  // The saved script keeps the marks as they are: whole-line highlights carry no phrase.
  expect(all.filter(cue => cue.type === 'highlight').every(cue => cue.phrase === undefined && cue.lineRange === undefined)).toBe(true)
})

test('deck claims go to their page, another Source adds detail to the page it overlaps, and pages without claims stay short or silent', async () => {
  const { run, requests } = setup()
  const { script } = await run()
  const cited = (index: number) => [...new Set(script.narration[index].sentences.flatMap(sentence => sentence.citations.map(citation => citation.sourceId)))].sort()
  expect(cited(0)).toEqual(['deck', 'paper'])
  expect(cited(1)).toEqual(['deck'])
  expect(cited(3)).toEqual(['deck'])
  expect(script.narration[2].sentences).toEqual([])
  expect(script.narration[4].sentences.map(sentence => sentence.text)).toEqual(['Next, Questions.'])
  // A text page the ledger found nothing in is narrated from its own lines, quoting its own page.
  expect(cited(5)).toEqual(['deck'])
  expect(script.narration[5].sentences.map(sentence => sentence.citations[0].quote)).toEqual([
    'Pilot stations Two regional stations will host the pilot programme during the first year of the project',
    'and report back on trainee scores every quarter.',
    'Two regional stations will host the pilot programme during the first year of the project and report back on trainee scores every quarter.'])
  expect(script.narration[6].sentences).toEqual([])
  // Pages with nothing grounded to say never reach the model.
  const written = requests.filter(request => request.response_format?.json_schema.name === 'video_narration').map(request => String(request.messages[0].content))
  expect(written.some(prompt => prompt.includes('Questions?'))).toBe(false)
  expect(written.some(prompt => prompt.includes('"title":"Page 3"'))).toBe(false)
  // The writer's Targets are the page's spans; an image-only page offers none.
  expect(written.find(prompt => prompt.includes('"title":"Page 4"'))).toContain('Targets:\n[]')
  expect(written.find(prompt => prompt.includes('"title":"Gradient descent"'))).toContain('page-1-span-3')
})

test('each page lists the Sources its narration cites, numbered as on the Sources card, for the small citation line', async () => {
  const { run } = setup()
  const { script } = await run()
  const citations = (index: number) => script.deck.slides[index].citations.map(citation => [citation.marker, citation.sourceId, citation.label])
  expect(citations(0)).toEqual([['1', 'deck', 'Optimisation lecture'], ['2', 'paper', 'Training paper']])
  expect(citations(1)).toEqual([['1', 'deck', 'Optimisation lecture']])
  expect(citations(2)).toEqual([])
  expect(citations(6)).toEqual([])
})

test('warns, without blocking, when the deck has more than 4 pages per minute', async () => {
  const { run } = setup({ minutes: 1 })
  const { script } = await run()
  expect(script.warnings).toHaveLength(1)
  expect(script.warnings![0]).toContain('6 pages in 1 minute')
  expect(script.warnings![0]).toContain('brief')
  expect(script.narration[0].sentences.length).toBeGreaterThan(1)
})

test('rejects a length or Teaching style the sheet should never send', async () => {
  const { jobs, notebook, input } = setup()
  for (const patch of [{ lengthMinutes: 0 }, { lengthMinutes: 61 }, { teachingStyle: 'Hard' }]) {
    const queued = jobs.enqueue({ notebookId: notebook.id, type: 'slides-video', title: 'Video', input: { ...input, ...patch } })
    await jobs.idle()
    expect(jobs.list(notebook.id).find(job => job.id === queued.id)!.state).toBe('failed')
  }
})

test('the whole Job records, renders and saves a video Artifact whose pages are copied into the Artifact folder', async () => {
  const { jobs, notebook, input, artifacts, renders, directory } = setup({ full: true })
  const queued = jobs.enqueue({ notebookId: notebook.id, type: 'slides-video', title: 'Video', input })
  await jobs.idle()
  const job = jobs.list(notebook.id).find(job => job.id === queued.id)!
  expect(job.error).toBeNull()
  expect(job.state).toBe('done')
  expect(job.stages.map(stage => stage.name)).toEqual(['deck', 'ledger', 'narration', 'narration-grounding', 'save', 'narration-audio', 'render', 'save-video'])

  // The render got each page image as a file URL, drawn from the Job folder.
  expect(renders).toHaveLength(1)
  const pageUrls = Object.values(renders[0].figureFiles)
  expect(pageUrls).toHaveLength(6)
  for (const url of pageUrls) expect(url).toMatch(/^file:\/\/\/.*page-00\d\.png$/)

  const [artifact] = artifacts.listArtifacts(notebook.id)
  expect(artifact).toMatchObject({ kind: 'video', title: 'Optimisation lecture', sourceIds: ['deck', 'paper'] })
  const saved = artifacts.getVideo(artifact.id)
  const images = saved.script.deck.slides.flatMap(slide => slide.layout === 'SourcePage' ? [slide.image] : [])
  expect(images).toHaveLength(6)
  for (const image of images) {
    expect(image.startsWith(join(directory, 'Artifacts', artifact.id))).toBe(true)
    expect(existsSync(image)).toBe(true)
  }
})

test('a page the writer says too little about is read out to its minimum, quoting its own text with a highlighter on the line', async () => {
  const { run } = setup()
  const { script } = await run()
  const page = script.narration[5].sentences
  expect(page.map(sentence => sentence.text)).toEqual([
    'The pilot is described briefly.',
    'Quarterly reports are mentioned.',
    'The slide reads: Two regional stations will host the pilot programme during the first year of the project and report back on trainee scores every quarter.',
  ])
  expect(page.reduce((sum, sentence) => sum + sentence.text.split(/\s+/).length, 0)).toBeGreaterThanOrEqual(30)
  expect(page[2].cues).toEqual([{ type: 'highlight', spanId: 'page-6-span-2' }])
  expect(page[2].citations[0].passage.text).toContain(page[2].citations[0].quote)
  // The read-out always comes after what the writer said, never before it.
  for (const chapter of script.narration) {
    const index = chapter.sentences.findIndex(sentence => sentence.text.startsWith('The slide') || sentence.text.startsWith('In the slide'))
    if (index >= 0) expect(chapter.sentences.slice(index).every(sentence => /^(?:The slide|In the slide)/.test(sentence.text))).toBe(true)
  }
})

test('the deck is titled by its own first page, and the welcome never says the file name', async () => {
  const { run, database } = setup({ titled: true })
  database.run("UPDATE sources SET title = 'Copy of Optimisation lecture.pptx' WHERE id = 'deck'")
  const { script } = await run()
  expect(script.deck.title).toBe('Gradient descent')
  expect(script.narration[0].sentences[0].text).toMatch(/Gradient descent\.$/)
  expect(script.narration[0].sentences[0].text).not.toMatch(/copy of|\.pptx|\.pdf/i)
  // Without a larger title the Source title is used, cleaned of its extension and "Copy of".
  const plain = setup()
  plain.database.run("UPDATE sources SET title = 'Copy of Optimisation lecture.pptx' WHERE id = 'deck'")
  const { script: untitled } = await plain.run()
  expect(untitled.deck.title).toBe('Optimisation lecture')
  expect(untitled.narration[0].sentences[0].text).toMatch(/Optimisation lecture\.$/)
})

test('markup the writer puts in a page sentence never reaches the saved script, and its cues are kept on the page', async () => {
  const { run, deps } = setup()
  const chat = deps.engine.chat
  deps.engine.chat = async request => {
    if (request.response_format?.json_schema.name === 'video_narration') {
      const offered = JSON.parse(String(request.messages[0].content).split('\n\nClaims:\n')[1]) as { id: string; claim: string }[]
      return reply({ sentences: offered.map(claim => ({ kind: 'factual', text: `The Source says <span style="color:red">[laser: page-1-span-3] <span style="color:blue">[emphasis: page-1-span-2] that ${claim.claim.charAt(0).toLowerCase()}${claim.claim.slice(1)} {spanId: page-1-span-1}`, claimIds: [claim.id], cues: [] })) })
    }
    return chat(request)
  }
  const { script } = await run()
  const all = script.narration.flatMap(chapter => chapter.sentences)
  for (const sentence of all) expect(sentence.text).not.toMatch(/[<>{}]|\[laser|\[emphasis|page-\d+-span-\d+/)
  const first = script.narration[0].sentences.find(sentence => sentence.text.startsWith('The Source says that gradient'))!
  expect(first.cues.map(cue => `${cue.type}:${cue.spanId}`)).toEqual(expect.arrayContaining(['laser:page-1-span-3', 'emphasis:page-1-span-2']))
})
