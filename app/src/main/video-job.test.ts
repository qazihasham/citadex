import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createArtifactThemes } from './artifact-themes'
import { EngineScheduler } from './engine-scheduler'
import { createJobs } from './jobs'
import { createVideoJobType } from './video-job'
import type { LlamaChatRequest, LlamaChatResponse } from './llama-server'
import type { VideoInput, VideoScript } from '../shared/video'
import { runDevVideo } from './video-dev'
import { LlamaServer } from './llama-server'
import type { DeckSlide } from '../shared/deck'
import type { LedgerClaim } from './source-ledger'

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })
const facts = ['Training helped.', 'The rate was 15%.', 'The trial lasted 7 days.', 'Validation used held data.']
const spokenFacts = ['Participants benefited from practice.', 'The measured rate was fifteen percent.', 'The trial ran for seven days.', 'Validation relied on held data.']
// Length fixtures need distinct content, rather than the same sentence with a changed number.
const syntheticSentences = (words: number, section: number, claimId = 'c1') => Array.from({ length: Math.ceil(words / 9) }, (_, index) => ({
  kind: 'factual', text: `${Array.from({ length: 9 }, (_, word) => `synthetic${section}x${index}word${word}`).join(' ')}.`, claimIds: [claimId], cues: [],
}))
const isEnding = (request: LlamaChatRequest) => /"layout":"(?:Recap|Closing)"/.test(String(request.messages[0].content))
// Requests that write a slide, as opposed to the length stage's expansions of an already written slide.
const isWrite = (request: LlamaChatRequest) => !String(request.messages[0].content).includes('Already said on this slide')
const reply = (json: unknown): LlamaChatResponse => ({ json, responseText: '', reasoningChars: 0,
  promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null })

function setup(code = false) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-'))
  const database = openDatabase(join(directory, 'test.db'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }), () => database.close())
  const notebook = createWorkspace(database).create('Research')
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('selected', 'selected', 'study.pdf', 'study.pdf', 'pdf', 'Trial', 'ready', 'now')")
  database.run("INSERT INTO passages (id, source_id, location_type, location_number, text) VALUES ('passage', 'selected', 'page', 2, ?)", facts.join(' '))
  database.run("INSERT INTO notebook_sources (notebook_id, source_id) VALUES (?, 'selected')", notebook.id)
  if (code) database.run("INSERT INTO passages (id, source_id, location_type, location_number, text, kind, code_language, line_numbers) VALUES ('listing', 'selected', 'page', 2, 'read()\ntrain()\nreturn result', 'code', 'python', '[3,4,5]')")
  const input: VideoInput = { sourceIds: ['selected'], lengthMinutes: 3, presenterVoiceId: 'presenter', format: '16:9',
    teachingStyle: 'Standard', showCitations: false, focus: 'Trial methods', slideInstructions: '', snapshot: createArtifactThemes(database).snapshot('paper') }
  const requests: LlamaChatRequest[] = []
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async (request: LlamaChatRequest) => request.messages.length * 100,
    chat: async (request: LlamaChatRequest) => {
      requests.push(request)
      const name = request.response_format?.json_schema.name
      const prompt = String(request.messages[0].content)
      const points = facts.map((text, i) => ({ kind: 'factual', text, claimIds: [`c${i + 1}`] }))
      if (name === 'claim_ledger') return reply({ claims: facts.map(claim => ({ passageId: 'p1', claim, quote: claim })) })
      if (name === 'slides_layout_plan') {
        const count = Number(prompt.match(/Choose (\d+) content/)![1])
        return reply({ sections: 1, layouts: Array.from({ length: count }, (_, i) => ({ layout: code && !i ? 'Code' : i % 2 ? 'Definition' : 'Bullets', claimIds: ['c1', 'c2', 'c3', 'c4'] })) })
      }
      if (name === 'slides_script') return reply({ title: { kind: 'heading', text: 'Trial overview', claimIds: [] },
        fields: prompt.includes('Slide layout: Code.') ? { passageId: 'listing', ranges: [], explanations: [{ start: 4, end: 5, explanation: points[0] }, { start: 3, end: 3, explanation: points[1] }] }
          : prompt.includes('Slide layout: Definition.') ? { term: { kind: 'heading', text: 'Training', claimIds: [] }, definition: points[0] } : {},
        bullets: prompt.includes('Slide kind: title') ? [] : points.slice(0, 3).map(point => ({ ...point, subBullets: [] })), talkingPoints: points.slice(0, 2) })
      if (name === 'video_narration') {
        const offered = JSON.parse(prompt.split('\n\nClaims:\n')[1]) as { id: string }[]
        if (isEnding(request)) return reply({ sentences: offered.slice(0, 3).map(({ id }) => ({ text: spokenFacts[Number(id.slice(1)) - 1], claimIds: [id] })) })
        const id = offered[0]?.id ?? 'c1'
        const text = prompt.includes('"layout":"Closing"') ? 'Keep in mind that the trial found training helpful.'
          : isEnding(request) ? spokenFacts[Number(id.slice(1)) - 1] : [
            'Instruction improved participant outcomes.', 'One outcome appeared in fifteen of every hundred observations.',
            'The investigation spanned a single week.', 'Held samples served validation.',
          ][Number(id.slice(1)) - 1]
        return reply({ sentences: [{ kind: 'factual', text, claimIds: [id], cues: [] }] })
      }
      if (name === 'heading_verdict') return reply({ unsupportedFacts: [], reason: 'Topic label.' })
      if (name === 'slides_restatement_verdict') return reply({ supported: true, reason: 'Restates the trial.' })
      return reply({ claims: prompt.includes('Unit kind: connective') ? [] : [{ claim: 'Supported.', status: 'stated' }], reason: 'Quoted.' })
    },
  }
  const scheduler = new EngineScheduler()
  const jobs = createJobs(database, { storageRoot: directory, scheduler, types: [createVideoJobType({ database, engine })] })
  cleanups.push(() => jobs.stop())
  async function run() {
    const queued = jobs.enqueue({ notebookId: notebook.id, type: 'video', title: 'Video', input })
    await jobs.idle()
    const job = jobs.list(notebook.id).find(job => job.id === queued.id)!
    expect(job.error).toBeNull()
    expect(job.state).toBe('done')
    return { job, script: JSON.parse(readFileSync(job.stages.at(-1)!.outputPath!, 'utf8')) as VideoScript }
  }
  return { directory, database, notebook, input, requests, engine, jobs, run }
}

function setupNarration(slide: DeckSlide | DeckSlide[], claims: LedgerClaim[]) {
  const fixture = setup()
  const ledgerPath = join(fixture.directory, 'ledger.json')
  const deckPath = join(fixture.directory, 'deck.json')
  writeFileSync(ledgerPath, JSON.stringify({ claims, groundingEnabled: false }))
  writeFileSync(deckPath, JSON.stringify({ deck: { title: 'Trial', slides: Array.isArray(slide) ? slide : [slide] }, report: { units: [], cuts: [], passedAfterRepair: [] } }))
  const stages = createVideoJobType(fixture).stages
  const stage = stages.find(stage => stage.name === 'narration')!
  const context = {
    jobId: '00000000-0000-4000-8000-000000000000', notebookId: fixture.notebook.id, input: fixture.input,
    outputPaths: [ledgerPath, '', '', '', deckPath], workDirectory: fixture.directory,
    signal: new AbortController().signal, reportProgress: () => {}, runEngine: work => work.execute(work.engine, () => {}),
    piece: async (name, make) => {
      const path = join(fixture.directory, name)
      writeFileSync(path, await make())
      return path
    },
  } satisfies Parameters<typeof stage.run>[0]
  return { ...fixture, runNarration: () => stage.run(context), runScript: async () => {
    const paths = [...context.outputPaths]
    let result: Awaited<ReturnType<typeof stage.run>>
    for (const step of stages.slice(5)) {
      result = await step.run({ ...context, outputPaths: [...paths] })
      if (!('json' in result)) throw new Error('Expected narration')
      const path = join(fixture.directory, `${step.name}.json`)
      writeFileSync(path, JSON.stringify(result.json))
      paths.push(path)
    }
    return { script: JSON.parse(readFileSync(paths.at(-1)!, 'utf8')) as VideoScript }
  } }
}

function setupLengthNarration(minutes: number) {
  const count = Math.max(5, Math.min(30, Math.round(2 * minutes) + 2))
  const claims: LedgerClaim[] = Array.from({ length: count }, (_, i) => ({ id: `c${i + 1}`, claim: facts[i % facts.length],
    quote: `Synthetic evidence ${i}.`, sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Synthetic evidence.' }))
  const citation = (i: number) => ({ marker: String(i + 1), label: 'Trial', sourceId: 'selected',
    citation: { sourceId: 'selected', quote: claims[i].quote, passage: { page: 2, text: 'Synthetic evidence.' } } })
  const fixture = setupNarration([
    ...claims.map((_claim, i) => ({ layout: i === 0 ? 'Title' as const : 'Bullets' as const, title: `Subject ${i}`, notes: '',
      bullets: [{ id: `point-${i}`, text: `Subject ${i}`, subBullets: [] }], citations: [citation(i)] })),
    { layout: 'Recap', title: 'Key points', notes: '', bullets: claims.slice(0, 3).map((claim, i) => ({
      id: `recap-${i}`, text: claim.claim, subBullets: [], citationMarkers: [String(i + 1)],
    })), citations: claims.slice(0, 3).map((_claim, i) => citation(i)) },
    { layout: 'Sources', title: 'Sources', notes: '', bullets: [], citations: [] },
    { layout: 'Closing', title: 'End', takeaway: 'Trial', notes: '', bullets: [], citations: [] },
  ], claims)
  fixture.input.lengthMinutes = minutes
  return { ...fixture, run: fixture.runScript }
}

test('the regular Video Job keeps its stage order and steps, reading the deck from the Illustrations stage and the claims from the ledger', () => {
  const { engine, database } = setup()
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
  const render = { renderer: { render: vi.fn() }, figureFiles: () => ({}), artifacts: { saveVideo: vi.fn() } as never }
  const type = createVideoJobType({ database, engine, audio: { audioEngine, voicesDirectory: 'voices' }, render })
  expect(type.type).toBe('video')
  expect(type.stages.map(stage => stage.name)).toEqual(['ledger', 'figures', 'script', 'grounding', 'illustrations', 'narration', 'narration-grounding', 'save', 'narration-audio', 'render', 'save-video'])
  expect(type.stages.slice(5, 8).map(stage => stage.step)).toEqual(['Writing the narration', 'Checking claims', 'Saving the narration'])
})

test('writes a whole Code slide in one short request with continuity limited to two sentences', async () => {
  const claim: LedgerClaim = { id: 'c1', claim: 'The program reads input and trains a classifier.', quote: 'Read input and train.',
    sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Read input and train.' }
  const { runNarration, engine, requests } = setupNarration({ layout: 'Code', title: 'Program', code: 'read()\ntrain()', language: 'python', lineNumbers: [1, 2], credit: 'Trial',
    notes: 'Lines 1-2: Read and train.', bullets: [], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected', citation: {
      sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText },
    } }],
  }, [claim])
  engine.chat = async request => {
    requests.push(request)
    return reply({ sentences: [{ text: claim.claim, claimIds: ['c1'] }] })
  }
  const result = await runNarration()
  expect(requests.filter(isWrite)).toHaveLength(1)
  expect(String(requests[0].messages[0].content)).not.toContain('Never repeat')
  expect(result).toMatchObject({ json: { narration: [{ sentences: [{ citations: [{ quote: claim.quote }],
    revealSpanIds: ['slide-0-code', 'slide-0-code-1-2'], cues: [{ type: 'highlight', spanId: 'slide-0-code-1-2', lineRange: { start: 1, end: 2 } }],
  }] }] } })
})

test('the Title introduces the topic without narrating claims reserved for content slides', async () => {
  const claim: LedgerClaim = { id: 'c1', claim: facts[0], quote: facts[0], sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: facts[0] }
  const base = { title: 'Training', notes: '', bullets: [], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected',
    citation: { sourceId: 'selected', quote: facts[0], passage: { page: 2, text: facts[0] } } }] }
  const { runScript } = setupNarration([{ ...base, layout: 'Title' }, { ...base, layout: 'Bullets',
    bullets: [{ id: 'training', text: facts[0], subBullets: [] }] }], [claim])
  const { script } = await runScript()
  expect(script.narration[0].sentences).toMatchObject([{ id: 'narration-welcome', kind: 'connective', citations: [] }])
  expect(script.narration[0].sentences).toHaveLength(1)
  expect(script.narration[1].sentences.flatMap(sentence => sentence.citations.map(citation => citation.quote))).toEqual([facts[0]])
})

test.each(['states', 'notes', 'indicates', 'reports', 'suggests', 'shows', 'explains'])('removes a spoken Claim id prefix using %s while retaining its citation', async verb => {
  const claim: LedgerClaim = { id: 'c18', claim: 'Training helped participants.', quote: 'Training helped participants.',
    sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Training helped participants.' }
  const { runNarration, engine } = setupNarration({ layout: 'Bullets', title: 'Training', notes: '',
    bullets: [{ id: 'training', text: claim.claim, subBullets: [] }], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected',
      citation: { sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText } } }] }, [claim])
  engine.chat = async () => reply({ sentences: [{ kind: 'factual', text: `Claim c18 ${verb} that training helped participants.`, claimIds: ['c18'], cues: [] }] })
  const result = await runNarration()
  expect(result).toMatchObject({ json: { narration: [{ sentences: [{ text: 'Training helped participants.', citations: [{ quote: claim.quote }] }] }] } })
})

test.each(['Training helped, as c18 explains.', 'Claim c18: training helped.', 'Claim c18 states that c30 also found benefits.', 'Claim 18 reports training benefits.'])('strips claim-id tokens from spoken text: %s', async text => {
  const claim: LedgerClaim = { id: 'c18', claim: 'Training helped participants.', quote: 'Training helped participants.',
    sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Training helped participants.' }
  const { runNarration, engine, requests } = setupNarration({ layout: 'Bullets', title: 'Training', notes: '',
    bullets: [{ id: 'training', text: claim.claim, subBullets: [] }], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected',
      citation: { sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText } } }] }, [claim])
  engine.chat = async request => {
    requests.push(request)
    return reply({ sentences: [{ kind: 'factual', text: requests.length === 1 ? text : 'Participants benefited from training.', claimIds: ['c18'], cues: [] }] })
  }
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  expect((result.json as VideoScript).narration[0].sentences.every(sentence => !/\bc\d+\b|\bclaim\s+\d+/i.test(sentence.text))).toBe(true)
  expect(requests.filter(isWrite)).toHaveLength(1)
})

test('counts content-word overlap at the 70-percent boundary without discarding shared temporal words', async () => {
  const claim: LedgerClaim = { id: 'c1', claim: 'Calibration changed training.', quote: 'Calibration changed training.',
    sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Synthetic evidence.' }
  const { runNarration, engine } = setupNarration({ layout: 'Bullets', title: 'Calibration', notes: '',
    bullets: [{ id: 'calibration', text: 'Calibration', subBullets: [] }], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected',
      citation: { sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText } } }] }, [claim])
  engine.chat = async () => reply({ sentences: ['Calibration improved during training.', 'Calibration worsened during training.'].map(text => ({
    kind: 'factual', text, claimIds: ['c1'], cues: [],
  })) })
  const result = await runNarration()
  expect(result).toMatchObject({ json: { narration: [{ sentences: [{ text: 'Calibration improved during training.' }] }] } })
})

test('later non-Recap slides use their other claims or a Target-only transition, including during length expansion', async () => {
  const claims: LedgerClaim[] = ['Training reduced stress.', 'Validation checked held data.'].map((claim, i) => ({ id: `c${i + 1}`, claim,
    quote: claim, sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Synthetic evidence.' }))
  const { runNarration, engine, input } = setupNarration(['Training', 'Validation', 'Limitations'].map((title, i) => ({
    layout: 'Bullets', title, notes: '', bullets: [{ id: `target-${i}`, text: `${title} overview`, subBullets: [] }],
    citations: claims.slice(0, i === 1 ? 2 : 1).map(claim => ({ marker: claim.id, label: 'Trial', sourceId: 'selected',
      citation: { sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText } } })),
  })), claims)
  input.lengthMinutes = 1
  engine.chat = async request => {
    const prompt = String(request.messages[0].content)
    const offered = JSON.parse(prompt.split('\n\nClaims:\n')[1]) as { id: string }[]
    return reply({ sentences: offered.map(({ id }) => ({ kind: 'factual', text: id === 'c1' ? 'Training lowered stress.' : 'Held data supported validation checks.', claimIds: [id], cues: [] })) })
  }
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  const { narration } = result.json as VideoScript
  expect(narration[0].sentences.flatMap(sentence => sentence.citations.map(citation => citation.quote))).toEqual([claims[0].quote])
  expect(narration[1].sentences.flatMap(sentence => sentence.citations.map(citation => citation.quote))).toEqual([claims[1].quote])
  expect(narration[2].sentences).toMatchObject([{ kind: 'connective', citations: [], revealSpanIds: ['target-2'] }])
})

test.each(['empty', 'truncated'])('retries %s content narration then narrates each Target with its own cited text', async response => {
  const claims: LedgerClaim[] = facts.slice(0, 3).map((claim, i) => ({ id: `c${i + 1}`, claim, quote: claim,
    sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: facts.join(' ') }))
  const { runNarration, engine, requests } = setupNarration({ layout: 'Bullets', title: 'Results', notes: '',
    bullets: claims.map((claim, i) => ({ id: `point-${i}`, text: claim.claim, subBullets: [], citationMarkers: [String(i + 1)] })),
    citations: claims.map((claim, i) => ({ marker: String(i + 1), label: 'Trial', sourceId: claim.sourceId, spanId: `point-${i}`,
      citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 2, text: claim.passageText } } })),
  }, claims)
  engine.chat = async request => {
    requests.push(request)
    return response === 'truncated' ? { ...reply(undefined), finishReason: 'length' } : reply({ sentences: [] })
  }
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  const sentences = (result.json as VideoScript).narration[0].sentences
  expect(sentences.map(sentence => sentence.text)).toEqual(facts.slice(0, 3))
  expect(sentences.map(sentence => sentence.citations.map(citation => citation.quote))).toEqual(facts.slice(0, 3).map(fact => [fact]))
  expect(sentences.flatMap(sentence => sentence.revealSpanIds)).toEqual(['point-0', 'point-1', 'point-2'])
  expect(String(requests[1].messages[0].content)).toContain('Missing Targets:')
})

test('keeps natural transitions using visible words once per video and rewrites repeated sentences', async () => {
  const claim: LedgerClaim = { id: 'c1', claim: facts[0], quote: facts[0], sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: facts[0] }
  const base = { title: 'Trial results', notes: '', bullets: [{ id: 'result', text: facts[0], subBullets: [], citationMarkers: ['1'] }],
    citations: [{ marker: '1', label: 'Trial', sourceId: 'selected', citation: { sourceId: 'selected', quote: facts[0], passage: { page: 2, text: facts[0] } } }] }
  const { runNarration, engine, requests } = setupNarration([
    { ...base, layout: 'Title' }, { ...base, layout: 'Bullets' }, { ...base, layout: 'Recap' },
  ], [claim])
  engine.chat = async request => {
    requests.push(request)
    return reply({ sentences: [
      { kind: 'connective', text: 'Next, the trial results.', claimIds: [], cues: [] },
      { kind: 'connective', text: 'Next, 7 trial results.', claimIds: [], cues: [] },
      { kind: 'connective', text: 'Next, the invented outcome.', claimIds: [], cues: [] },
      { kind: 'factual', text: isEnding(request) ? 'Participants benefited from practice.' : 'The trial showed that training helped.', claimIds: ['c1'], cues: [] },
      { kind: 'factual', text: 'THE TRIAL SHOWED THAT TRAINING HELPED!', claimIds: ['c1'], cues: [] },
    ] })
  }
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  const narration = (result.json as VideoScript).narration
  const sentences = narration.flatMap(chapter => chapter.sentences)
  const texts = sentences.map(sentence => sentence.text.toLowerCase().replace(/[^a-z0-9 ]/g, ''))
  expect(new Set(texts).size).toBe(texts.length)
  expect(sentences.filter(sentence => sentence.kind === 'connective').map(sentence => sentence.text)).toEqual(['Next, Trial results.'])
  // The save stage supplies the Title's welcome; content and Recap are already spoken.
  expect(narration.slice(1).every(chapter => chapter.sentences.length > 0)).toBe(true)
  expect(narration[2].sentences[0].text).not.toBe('The trial showed that training helped.')
  expect(requests.every(request => !String(request.messages[0].content).includes('such as "Let us'))).toBe(true)
})

test('Closing rejects Presenter authorship and changed measurements in favour of a short sign-off', async () => {
  const claim: LedgerClaim = { id: 'c1', claim: 'The classifier distinguished three stress classes.', quote: 'Three stress classes.',
    sourceId: 'selected', sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Three stress classes.' }
  const { runNarration, engine } = setupNarration({ layout: 'Closing', title: 'Stress classification',
    takeaway: 'Stress classification', notes: '', bullets: [], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected',
      citation: { sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText } } }] }, [claim])
  engine.chat = async request => reply({ sentences: [{ kind: 'factual',
    text: String(request.messages[0].content).includes('Rewrite') ? 'The classifier distinguished three emotion classes.' : 'Our model distinguished three stress classes.',
    claimIds: ['c1'], cues: [] }] })
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  expect((result.json as VideoScript).narration[0].sentences).toMatchObject([
    { kind: 'connective', text: expect.stringContaining('Trial'), citations: [] },
  ])
})

test('narrates a slide with large notes and citation passages within context while keeping every Target', async () => {
  const passage = 'Private-to-the-request citation passage. '.repeat(500)
  const notes = 'Speaker notes excluded from narration requests. '.repeat(1000)
  const claims: LedgerClaim[] = Array.from({ length: 12 }, (_, index) => ({
    id: `c${index + 1}`, claim: facts[index % facts.length], quote: `Evidence ${index}.`, sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: passage,
  }))
  const { runNarration, engine, requests } = setupNarration({
    layout: 'Text and picture', title: 'Trial results', kicker: 'Measured outcomes', notes,
    picture: { kind: 'illustration', src: 'data:image/png;base64,PICTURE_DATA', alt: 'Picture details' },
    bullets: [{ id: 'first', text: facts[0], subBullets: [{ id: 'detail', text: facts[1] }] },
      { id: 'second', text: facts[2], subBullets: [] }],
    citations: claims.map((claim, index) => ({ marker: String(index + 1), label: 'Trial', sourceId: claim.sourceId,
      citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 2, text: passage } } })),
    overflow: ['Overflow diagnostics'],
  }, claims)
  engine.countChatTokens = async request => Math.ceil(JSON.stringify(request).length / 4)
  await runNarration()
  expect(requests.length).toBeGreaterThan(0)
  for (const request of requests) {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    const prompt = String(request.messages[0].content)
    expect(JSON.parse(prompt.split('Slide: ')[1].split('\n\n')[0])).toEqual({
      layout: 'Text and picture', title: 'Trial results', kicker: 'Measured outcomes',
    })
    expect((JSON.parse(prompt.split('Targets:\n')[1].split('\n\n')[0]) as { spanId: string; kind: string; text: string }[]).map(({ spanId, kind, text }) => ({ spanId, kind, text }))).toEqual([
      { spanId: 'first', kind: 'bullets', text: facts[0] },
      { spanId: 'detail', kind: 'bullets.subBullets', text: facts[1] },
      { spanId: 'second', kind: 'bullets', text: facts[2] },
    ])
    expect((JSON.parse(prompt.split('Claims:\n')[1]) as { id: string }[]).every(claim => claims.some(known => known.id === claim.id))).toBe(true)
    // Expansions carry a bounded window of each claim's source text; first writes carry none.
    const sourceTexts = (JSON.parse(prompt.split('Claims:\n')[1]) as { sourceText?: string }[]).map(claim => claim.sourceText ?? '')
    expect(sourceTexts.every(text => text.length <= 530)).toBe(true)
    for (const excluded of ['Speaker notes', ...(isWrite(request) ? ['citation passage'] : []), 'Evidence 0.', 'PICTURE_DATA', 'Picture details', 'Overflow diagnostics']) {
      expect(prompt).not.toContain(excluded)
    }
  }
})

test('can remove the final offered claim to fit a minimal connective narration request', async () => {
  const { runNarration, engine, requests } = setupNarration({
    layout: 'Section divider', title: 'Trial', sectionNumber: 1, sectionTitle: 'Trial', notes: '', bullets: [],
    citations: [{ marker: '1', sourceId: 'selected', label: 'Trial', citation: { sourceId: 'selected', quote: 'Evidence.', passage: { page: 2, text: 'Evidence.' } } }],
  }, [{ id: 'c1', claim: 'Long evidence. '.repeat(2000), quote: 'Evidence.', sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: 'Evidence.' }])
  engine.countChatTokens = async request => Math.ceil(JSON.stringify(request).length / 4)
  engine.chat = async request => {
    requests.push(request)
    return reply({ sentences: [{ kind: 'connective', text: 'Let us consider this carefully.', claimIds: [], cues: [] }] })
  }
  await runNarration()
  expect(requests.length).toBeGreaterThan(0)
  for (const request of requests) {
    expect(await engine.countChatTokens(request) + request.max_tokens!).toBeLessThanOrEqual(8192)
    expect(JSON.parse(String(request.messages[0].content).split('Claims:\n')[1])).toEqual([])
  }
})

test('fails only when the narration request cannot fit without trimming a Target', async () => {
  const { runNarration, engine, requests } = setupNarration({
    layout: 'Statement', title: 'Trial', notes: '', bullets: [], citations: [], statement: 'Visible text. '.repeat(2000),
  }, [])
  engine.countChatTokens = async request => Math.ceil(JSON.stringify(request).length / 4)
  await expect(runNarration()).rejects.toThrow('Video narration exceeds the 8192-token context')
  expect(requests).toEqual([])
})

test('saves Presenter narration, a welcome, chapters for every slide and a Not checked report as Job pieces', async () => {
  const { run, directory } = setup()
  const { job, script } = await run()
  expect(job.stages.map(stage => stage.name)).toEqual(['ledger', 'figures', 'script', 'grounding', 'illustrations', 'narration', 'narration-grounding', 'save'])
  expect(script.narration[0].sentences[0].text).toMatch(/^(Today|Welcome|In this video)/)
  expect(script.narration[0].sentences[0].text).toContain(script.deck.title)
  expect(script.chapters).toHaveLength(script.deck.slides.length)
  const sourcesIndex = script.deck.slides.findIndex(slide => slide.layout === 'Sources')
  expect(script.narration[sourcesIndex].sentences).toEqual([])
  expect(script.chapters[sourcesIndex].sentenceIds).toEqual([])
  expect(script.report.checked).toBe(false)
  expect(script.settings).toMatchObject({ presenterVoiceId: 'presenter', format: '16:9', showCitations: false })
  const saved = JSON.parse(readFileSync(join(directory, 'Jobs', job.id, '08-save', 'video-script.json'), 'utf8'))
  expect(saved).toEqual(script)
})

test('the video ends on its Sources card: the Sources pages go after the Closing slide', async () => {
  const { run } = setup()
  const { script } = await run()
  const layouts = script.deck.slides.map(slide => slide.layout)
  expect(layouts.at(-1)).toBe('Sources')
  expect(layouts.at(-2)).toBe('Closing')
  expect(layouts.indexOf('Recap')).toBeLessThan(layouts.indexOf('Closing'))
  // Chapters and narration follow the reordered slides.
  expect(script.chapters.map(chapter => chapter.title)).toEqual(script.deck.slides.map(slide => slide.title))
  expect(script.narration.map(chapter => chapter.slideIndex)).toEqual(script.deck.slides.map((_slide, index) => index))
  expect(script.narration[layouts.indexOf('Closing')].sentences.length).toBeGreaterThan(0)
  expect(script.narration.at(-1)!.sentences).toEqual([])
})

test('cuts runaway factual drafts to each slide budget even with grounding off', async () => {
  const { input, engine, run, requests } = setupLengthNarration(5)
  input.lengthMinutes = 5
  const chat = engine.chat
  engine.chat = async request => {
    if (request.response_format?.json_schema.name !== 'video_narration' || isEnding(request)) return chat(request)
    requests.push(request)
    const offered = JSON.parse(String(request.messages[0].content).split('\n\nClaims:\n')[1]) as { id: string }[]
    return reply({ sentences: syntheticSentences(2250, requests.length, offered[0].id) })
  }
  const { script } = await run()
  const prompt = String(requests.find(request => request.response_format?.json_schema.name === 'video_narration')!.messages[0].content)
  const target = Number(prompt.match(/Target words: (\d+)/)![1])
  const content = script.narration.filter(chapter => !['Title', 'Recap', 'Sources', 'Closing'].includes(script.deck.slides[chapter.slideIndex].layout!))
  for (const chapter of content) {
    const words = chapter.sentences.reduce((sum, sentence) => sum + sentence.text.split(/\s+/).length, 0)
    expect(words).toBeLessThanOrEqual(Math.ceil(target * 1.5))
    expect(words).toBeGreaterThanOrEqual(target)
  }
  expect(script.wordCount).toBeLessThan(1125)
})

test('keeps at most one short transition and drops factual or excessive connective filler', async () => {
  const claim: LedgerClaim = { id: 'c1', claim: facts[0], quote: facts[0], sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: facts[0] }
  const { engine, runNarration } = setupNarration({ layout: 'Bullets', title: 'Trial results', notes: '',
    bullets: [{ id: 'trial', text: facts[0], subBullets: [] }], citations: [{ marker: '1', label: 'Trial', sourceId: 'selected',
      citation: { sourceId: 'selected', quote: facts[0], passage: { page: 2, text: facts[0] } } }] }, [claim])
  engine.chat = async request => {
    void request
    return reply({ sentences: [
      { kind: 'factual', text: facts[0], claimIds: ['c1'], cues: [] },
      ...[
        'Next, the trial results.',
        'Pooling layers reduce dimensionality.',
        'Backpropagation updates the weights.',
        'The trial lasted 7 days.',
        'Training helped.',
        'Let us consider this carefully. '.repeat(6),
        "Let's look at training.",
        'Finally, the results.',
      ].map(text => ({ kind: 'connective', text, claimIds: [], cues: [] })),
    ] })
  }
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  const sentences = (result.json as VideoScript).narration[0].sentences
  expect(sentences.map(sentence => sentence.text)).toEqual([facts[0], 'Next, Trial results.'])
  expect(sentences.flatMap(sentence => sentence.revealSpanIds)).toEqual(['trial'])
})

test('fills omitted reveals for picture captions, bullets and continuation Targets in reading order', async () => {
  const claims: LedgerClaim[] = [...facts, 'Sensors recorded pulse.', 'Participants completed questionnaires.'].map((claim, i) => ({ id: `c${i + 1}`, claim, quote: claim, sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: facts.join(' ') }))
  const base = { title: 'Trial', notes: '', citations: claims.map(claim => ({ marker: claim.id, label: 'Trial', sourceId: claim.sourceId,
    citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 2, text: claim.passageText } } })) }
  const { engine, runNarration } = setupNarration([
    { ...base, layout: 'Picture with caption', caption: 'Trial methods', bullets: [],
      picture: { kind: 'illustration', src: '', alt: 'Concept' } },
    { ...base, layout: 'Bullets', bullets: [
      { id: 'first', text: claims[2].claim, subBullets: [] }, { id: 'second', text: claims[3].claim, subBullets: [] },
    ] },
    { ...base, layout: 'Bullets', continuationOf: 'original', bullets: [
      { id: 'continued-first', text: claims[4].claim, subBullets: [] }, { id: 'continued-second', text: claims[5].claim, subBullets: [] },
    ] },
  ], claims)
  engine.chat = async request => {
    const offered = JSON.parse(String(request.messages[0].content).split('\n\nClaims:\n')[1]) as { id: string; claim: string }[]
    return reply({ sentences: offered.slice(0, 2).map(claim => ({ kind: 'factual', text: claim.claim, claimIds: [claim.id], cues: [], revealSpanIds: [] })) })
  }
  const result = await runNarration()
  expect(result).toMatchObject({ json: { narration: [
    { sentences: [{ revealSpanIds: ['slide-0-title', 'slide-0-caption'] }] },
    // The rate claim matches no Target, so it goes to the slide owning fewest claims and is explained before the bullets.
    { sentences: [{ revealSpanIds: [] }, { revealSpanIds: ['first'] }, { revealSpanIds: ['second'] }] },
    { sentences: [{ revealSpanIds: ['continued-first'] }, { revealSpanIds: ['continued-second'] }] },
  ] } })
})

test('uses final slide indexes for Targets and rejects cross-slide reveal and cue ids', async () => {
  const claims: LedgerClaim[] = facts.slice(0, 2).map((claim, i) => ({ id: `c${i + 1}`, claim, quote: claim, sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: claim }))
  const base = { title: 'Trial', notes: '', citations: claims.map((claim, i) => ({ marker: String(i + 1), label: 'Trial', sourceId: 'selected',
    citation: { sourceId: 'selected', quote: claim.quote, passage: { page: 2, text: claim.passageText } } })) }
  const { engine, runNarration } = setupNarration([
    { ...base, layout: 'Title', bullets: [] },
    { ...base, layout: 'Bullets', bullets: [{ id: 'slide-1-span-1', spanId: 'slide-1-span-1', text: facts[0], subBullets: [] }] },
    { ...base, layout: 'Bullets', continuationOf: 'original',
      bullets: [{ id: 'slide-1-span-2', spanId: 'slide-1-span-2', text: facts[0], subBullets: [] }] },
    { ...base, layout: 'Recap', bullets: [{ id: 'slide-2-span-1', spanId: 'slide-2-span-1', text: facts[0], subBullets: [], citationMarkers: ['1'] }] },
  ], claims)
  engine.chat = async request => {
    const offered = JSON.parse(String(request.messages[0].content).split('\n\nClaims:\n')[1]) as { id: string; claim: string }[]
    return reply({ sentences: [{ kind: offered[0] ? 'factual' : 'connective', text: isEnding(request) ? spokenFacts[0] : offered[0]?.claim ?? 'Next, Trial.', claimIds: offered[0] ? [offered[0].id] : [],
      revealSpanIds: ['slide-1-span-2'], cues: [{ type: 'laser', spanId: 'slide-1-span-2' }] }] })
  }
  const result = await runNarration()
  expect(result).toMatchObject({ json: {
    deck: { slides: [{}, {}, { bullets: [{ spanId: 'slide-2-span-2' }] }, { bullets: [{ spanId: 'slide-3-span-1' }] }] },
    narration: [{}, {}, {},
      { sentences: [{ cues: [], revealSpanIds: ['slide-3-span-1'] }] }],
  } })
  if (!('json' in result)) throw new Error('Expected narration')
  const continuation = (result.json as VideoScript).narration[2].sentences
  expect(continuation.flatMap(sentence => sentence.revealSpanIds)).toEqual(['slide-2-span-2'])
  expect(continuation.flatMap(sentence => sentence.cues).every(cue => cue.spanId === 'slide-2-span-2')).toBe(true)
})

test('writes cited spoken Recap sentences from each point and a distinct short Closing', async () => {
  const { engine, run } = setup()
  const chat = engine.chat
  engine.chat = async request => {
    const response = await chat(request)
    if (request.response_format?.json_schema.name === 'slides_script' && String(request.messages[0].content).includes('Slide kind: recap')) {
      const draft = response.json as { bullets: { text: string }[] }
      draft.bullets.forEach((bullet, i) => { bullet.text = ['Training helped participants.', 'The measured rate was 15%.', 'The trial ran for seven days.'][i] })
    }
    return response
  }
  const { script } = await run()
  const recapIndex = script.deck.slides.findIndex(slide => slide.layout === 'Recap')
  const recap = script.narration[recapIndex].sentences
  expect(recap.map(sentence => sentence.text)).toEqual(spokenFacts.slice(0, 3))
  expect(recap.map(sentence => sentence.kind)).toEqual(['factual', 'factual', 'factual'])
  expect(recap.map(sentence => sentence.citations.map(citation => citation.quote))).toEqual(facts.slice(0, 3).map(fact => [fact]))
  expect(recap.map(sentence => sentence.revealSpanIds)).toEqual(script.deck.slides[recapIndex].bullets.map(bullet => [bullet.spanId]))
  const closing = script.narration[script.deck.slides.findIndex(slide => slide.layout === 'Closing')].sentences
  expect(closing).toHaveLength(1)
  expect(closing[0].text).toContain(script.deck.title)
  expect(closing[0].citations).toEqual([])
  expect(recap.some(sentence => sentence.text === closing[0].text)).toBe(false)
})

test('keeps Recap Targets distinct when points reuse the same Unit number from different slides', async () => {
  const claims: LedgerClaim[] = facts.slice(0, 3).map((claim, i) => ({ id: `c${i + 1}`, claim, quote: claim, sourceId: 'selected',
    sourceTitle: 'Trial', location: { type: 'page', number: 2 }, passageText: facts.join(' ') }))
  const { runNarration } = setupNarration({ layout: 'Recap', title: 'Key points', notes: '',
    bullets: claims.map((claim, i) => ({ id: `slide-${i + 1}-span-1-recap`, spanId: `slide-${i + 1}-span-1-recap`,
      text: claim.claim, subBullets: [], citationMarkers: ['1'] })),
    citations: claims.map((claim, i) => ({ marker: '1', label: 'Trial', sourceId: claim.sourceId, spanId: `slide-${i + 1}-span-1-recap`,
      citation: { sourceId: claim.sourceId, quote: claim.quote, passage: { page: 2, text: claim.passageText } } })),
  }, claims)
  const result = await runNarration()
  if (!('json' in result)) throw new Error('Expected narration')
  const { narration } = result.json as VideoScript
  const sentences = narration[0].sentences
  expect(new Set(sentences.flatMap(sentence => sentence.revealSpanIds)).size).toBe(3)
  expect(sentences.map(sentence => sentence.text)).toEqual(spokenFacts.slice(0, 3))
  expect(sentences.every(sentence => sentence.revealSpanIds.length === 1)).toBe(true)
})

test.each([[1, 5], [2, 6], [3, 8], [5, 12], [10, 22], [15, 30], [25, 30], [60, 30]])(
  'uses a deck target of %i minutes → %i slides', async (minutes, slideCount) => {
    const { input, requests, run } = setup()
    input.lengthMinutes = minutes
    await run()
    const plan = requests.find(request => request.response_format?.json_schema.name === 'slides_layout_plan')!
    expect(String(plan.messages[0].content)).toContain(`for a target of ${slideCount}.`)
  },
)

test('keeps valid span cues, limits highlight to one phrase and reveals in layout reading order', async () => {
  const { engine, run } = setup()
  const chat = engine.chat
  let cued = ''
  engine.chat = async request => {
    if (request.response_format?.json_schema.name !== 'video_narration' || isEnding(request) || !isWrite(request)) return chat(request)
    const targets = JSON.parse(String(request.messages[0].content).split('Targets:\n')[1].split('\n\n')[0]) as { spanId: string; text: string; claimIds: string[] }[]
    // Claims are spread across the fixture's identical slides, so cite the last Target that owns one.
    const target = [...targets].reverse().find(target => target.claimIds.length)
    if (!target) return reply({ sentences: [] })
    if (!cued && /"layout":"Bullets"/.test(String(request.messages[0].content))) cued = target.spanId
    return reply({ sentences: [{ kind: 'factual', text: `For ${target.spanId}, training helped.`, claimIds: target.claimIds, revealSpanIds: [target.spanId], cues: [
      { type: 'laser', spanId: target.spanId }, { type: 'emphasis', spanId: target.spanId },
      { type: 'highlight', spanId: target.spanId, phrase: target.text.split(' ')[0] },
      { type: 'highlight', spanId: target.spanId, phrase: target.text },
      { type: 'laser', spanId: 'missing-span' }, { type: 'emphasis', spanId: 'illustration' },
    ] }] })
  }
  const { script } = await run()
  const index = script.deck.slides.findIndex(slide => slide.layout === 'Bullets')
  const slide = script.deck.slides[index]
  const sentence = script.narration[index].sentences[0]
  expect(sentence.cues.map(cue => cue.type)).toEqual(['laser', 'emphasis', 'highlight'])
  const cuedIndex = slide.bullets.findIndex(bullet => bullet.spanId === cued)
  expect(cuedIndex).toBeGreaterThanOrEqual(0)
  expect(sentence.cues.every(cue => cue.spanId === cued)).toBe(true)
  expect(sentence.revealSpanIds).toEqual(slide.bullets.slice(0, cuedIndex + 1).map(bullet => bullet.spanId))
})

test('grounds narration with passages, removes unsupported sentences and their cues, and saves resumable checks', async () => {
  const { database, input, engine, run, directory, requests } = setup()
  database.run("UPDATE settings SET value = '1' WHERE key = 'grounding.enabled'")
  input.teachingStyle = 'Expert'
  const chat = engine.chat
  engine.chat = async request => {
    const name = request.response_format?.json_schema.name
    if (name === 'video_narration' && !isEnding(request)) {
      requests.push(request)
      const targets = JSON.parse(String(request.messages[0].content).split('Targets:\n')[1].split('\n\n')[0]) as { spanId: string }[]
      return reply({ sentences: [
        { kind: 'factual', text: 'Unicorns cured everyone overnight.', claimIds: ['c1'], cues: [{ type: 'laser', spanId: targets[0].spanId }], revealSpanIds: [targets[0].spanId] },
        { kind: 'factual', text: "For the trial, training helped.", claimIds: ['c1'], cues: [], revealSpanIds: [targets.at(-1)!.spanId] },
      ] })
    }
    if (name !== 'video_narration' && String(request.messages[0].content).includes('Unicorns')) {
      if (name === 'grounding_verdict') return reply({ claims: [{ claim: 'A cure.', status: 'not stated' }], reason: 'Absent.' })
      return { ...reply(undefined), responseText: 'Unicorns cured the trial.' }
    }
    return chat(request)
  }
  const { script, job } = await run()
  expect(script.report.checked).toBe(true)
  expect(script.report.cuts).toContain('narration-1-0')
  expect(script.report.units.some(unit => !unit.original.id.startsWith('narration-'))).toBe(true)
  expect(script.report.units.find(unit => unit.original.id === 'narration-1-1')?.original.citations[0]).toMatchObject({ sourceId: 'selected', quote: facts[0], passage: { page: 2, text: facts.join(' ') } })
  expect(script.narration.flatMap(chapter => chapter.sentences).some(sentence => sentence.text.includes('Unicorns'))).toBe(false)
  expect(script.chapters[1].sentenceIds).toContain('narration-1-1')
  expect(script.chapters[1].sentenceIds).not.toContain('narration-1-0')
  expect(script.narration[1].sentences[0].cues).toEqual([])
  const checked = JSON.parse(readFileSync(join(directory, 'Jobs', job.id, '07-narration-grounding', 'slide-1-sentence-0.json'), 'utf8'))
  expect(checked.report.cuts).toContain('narration-1-0')
  expect(requests.some(request => String(request.messages[0].content).includes("Assume the field's vocabulary"))).toBe(true)
})

test('video:dev runs with a fake LLM, prints word counts and span cues, and saves the Job under the storage root', async () => {
  const { directory, database, notebook, engine, jobs } = setup()
  const waiting = jobs.enqueue({ notebookId: notebook.id, type: 'video', title: 'Waiting video', input: {} })
  await jobs.stop()
  database.run("INSERT INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  vi.stubEnv('CITADEX_DATABASE_PATH', join(directory, 'test.db'))
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(LlamaServer.prototype, 'start').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'stop').mockResolvedValue()
  vi.spyOn(LlamaServer.prototype, 'isRunning').mockReturnValue(true)
  vi.spyOn(LlamaServer.prototype, 'countChatTokens').mockResolvedValue(100)
  vi.spyOn(LlamaServer.prototype, 'chat').mockImplementation(engine.chat)
  try {
    const path = await runDevVideo(['--notebook', notebook.id, '--sources', 'selected', '--minutes', '3', '--teaching-style', 'Simple', '--grounding', 'off', '--illustrations', 'off', '--audio', 'off'])
    expect(path).toContain(join(directory, 'Jobs'))
    const script = JSON.parse(readFileSync(path!, 'utf8')) as VideoScript
    expect(script.settings).toMatchObject({ lengthMinutes: 3, teachingStyle: 'Simple' })
    const output = log.mock.calls.flat().join('\n')
    expect(output).toMatch(/1\. Title.*narration words: \d+/)
    expect(output).toContain('Cues:')
    expect(output).toContain('Total estimated minutes:')
    expect(output).toContain('Verification report: Not checked')
    expect(jobs.list(notebook.id).find(job => job.id === waiting.id)?.state).toBe('queued')
  } finally { vi.restoreAllMocks(); vi.unstubAllEnvs() }
})
