import { afterEach, expect, test } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readMonoPcmWav, writeMonoPcmWav, type HiggsRunner } from './higgs'
import type { StageContext } from './jobs'
import { createNarrationAudioStage, narrationLineFile, type NarrationAudio, type NarrationTiming } from './video-audio'
import type { VideoInput, VideoNarration } from '../shared/video'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })
const rate = 24_000
// Synthetic speech at 2.5 words a second, so durations follow the text.
const samplesFor = (text: string) => Math.round(rate * text.split(/\s+/).length / 2.5)

const sentence = (slideIndex: number, index: number, text: string) =>
  ({ id: `narration-${slideIndex}-${index}`, kind: 'factual' as const, text, citations: [], cues: [], revealSpanIds: [] })
const narration: VideoNarration[] = [
  { slideIndex: 0, sentences: [{ ...sentence(0, 0, 'Welcome to this video on practice.'), id: 'narration-welcome' }] },
  { slideIndex: 1, sentences: [sentence(1, 0, 'Practice improved recall in the trial.'), sentence(1, 1, 'Spaced sessions kept memories longer.')] },
  { slideIndex: 2, sentences: [] },
  { slideIndex: 3, sentences: [sentence(3, 0, 'Thanks for exploring practice with me.')] },
]

/** A fake audio.cpp batch run: one merged WAV plus its manifest; a listed text runs away once (a minute of audio). */
function fakeHiggs(runaways: Set<string>) {
  const calls: string[][] = []
  const run: HiggsRunner = async (_command, args) => {
    const textDir = args[args.indexOf('--batch-text-dir') + 1]!
    const texts = await Promise.all((await readdir(textDir)).sort().map(name => readFile(join(textDir, name), 'utf8')))
    calls.push(texts)
    const counts = texts.map(text => runaways.delete(text) ? rate * 60 : samplesFor(text))
    await writeFile(args[args.indexOf('--batch-manifest-out') + 1]!, JSON.stringify({ requests: counts.map((samples, index) => ({ id: String(index), samples })) }))
    await writeFile(args[args.indexOf('--out') + 1]!, writeMonoPcmWav({ sampleRate: rate,
      samples: Int16Array.from({ length: counts.reduce((a, b) => a + b, 0) }, (_, i) => Math.round(8000 * Math.sin(i / 9))) }))
    return { code: 0 }
  }
  return { run, calls }
}

function setup(options: { script?: VideoNarration[]; batchSize?: number; runaways?: string[] } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-audio-'))
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }))
  const voices = join(directory, 'voices'), work = join(directory, 'narration-audio'), scriptPath = join(directory, 'script.json')
  mkdirSync(voices); mkdirSync(work)
  writeFileSync(join(voices, 'catalogue.json'), JSON.stringify({ voices: [{ id: 'presenter', name: 'Presenter', reference: 'presenter.wav', referenceText: 'Reference words.' }] }))
  const writeScript = (script: VideoNarration[]) => writeFileSync(scriptPath, JSON.stringify({ deck: { title: 'Practice', slides: [] }, narration: script }))
  writeScript(options.script ?? narration)
  const higgs = fakeHiggs(new Set(options.runaways))
  const progress: string[] = []
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    run: (args: string[], signal: AbortSignal) => higgs.run('audio.cpp', args, signal) }
  const stage = createNarrationAudioStage({ audioEngine, voicesDirectory: voices, batchSize: options.batchSize ?? 2 }, 0)
  const ctx: StageContext = {
    jobId: 'job', notebookId: 'notebook', input: { presenterVoiceId: 'presenter' } as VideoInput,
    outputPaths: [scriptPath], workDirectory: work, signal: new AbortController().signal,
    reportProgress: (_fraction, step) => { if (step) progress.push(step) }, runEngine: work => work.execute(work.engine, () => {}),
    piece: async (name, make) => {
      const path = join(work, name)
      if (!existsSync(path)) writeFileSync(path, await make())
      return path
    },
  }
  const run = async () => {
    const output = await stage.run(ctx)
    if (!('json' in output)) throw new Error('Expected JSON')
    const audio = output.json as NarrationAudio
    return { audio, timings: JSON.parse(await readFile(audio.timingsPath, 'utf8')) as NarrationTiming[] }
  }
  return { work, higgs, progress, run, writeScript }
}

test('records each narrated sentence in the Presenter Voice, in batches, skipping slides without narration', async () => {
  const { higgs, progress, run } = setup()
  const { audio, timings } = await run()
  expect(higgs.calls).toEqual([
    ['Welcome to this video on practice.', 'Practice improved recall in the trial.'],
    ['Spaced sessions kept memories longer.', 'Thanks for exploring practice with me.'],
  ])
  expect(timings.map(timing => [timing.slideIndex, timing.sentenceId])).toEqual([[0, 'narration-welcome'], [1, 'narration-1-0'], [1, 'narration-1-1'], [3, 'narration-3-0']])
  expect(audio.lines).toBe(4)
  expect(progress).toEqual(['Narration line 0 of 4', 'Narration line 2 of 4', 'Narration line 4 of 4'])
})

test('timings run back to back and match each saved WAV', async () => {
  const { work, run } = setup()
  const { audio, timings } = await run()
  let clock = 0
  for (const timing of timings) {
    const { samples, sampleRate } = readMonoPcmWav(await readFile(join(work, timing.file)))
    expect(timing.startSeconds).toBeCloseTo(clock, 9)
    expect(timing.endSeconds - timing.startSeconds).toBeCloseTo(samples.length / sampleRate, 9)
    clock = timing.endSeconds
  }
  expect(audio.totalSeconds).toBeCloseTo(clock, 9)
})

test('a resumed Job skips recorded lines and re-records only edited text', async () => {
  const { higgs, run, writeScript } = setup()
  await run()
  higgs.calls.length = 0
  await run()
  expect(higgs.calls).toEqual([])
  const edited = structuredClone(narration)
  edited[1].sentences[1].text = 'Spaced sessions kept memories for weeks.'
  writeScript(edited)
  const { timings } = await run()
  expect(higgs.calls).toEqual([['Spaced sessions kept memories for weeks.']])
  expect(timings[2].file).toBe(narrationLineFile('presenter', 'Spaced sessions kept memories for weeks.'))
})

test('a runaway line is retried by the length guard rather than saved', async () => {
  const runaway = 'Practice improved recall in the trial.'
  const { higgs, run } = setup({ batchSize: 8, runaways: [runaway] })
  const { timings } = await run()
  const line = timings.find(timing => timing.sentenceId === 'narration-1-0')!
  expect(line.endSeconds - line.startSeconds).toBeCloseTo(samplesFor(runaway) / rate, 6)
  expect(higgs.calls).toHaveLength(2)
  expect(higgs.calls[1]).toEqual([runaway])
})

test('fails clearly when the script has no narrated sentences', async () => {
  const { run } = setup({ script: [{ slideIndex: 0, sentences: [] }] })
  await expect(run()).rejects.toThrow('Video narration has no sentences to record')
})

test('the Video Job records narration as its last stage only when audio is configured', async () => {
  const { createVideoJobType } = await import('./video-job')
  const base = { database: {} as never, engine: {} as never }
  expect(createVideoJobType(base).stages.map(stage => stage.name).at(-1)).toBe('save')
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
  const stages = createVideoJobType({ ...base, audio: { audioEngine, voicesDirectory: 'voices' } }).stages
  expect(stages.map(stage => stage.name).slice(-2)).toEqual(['save', 'narration-audio'])
  expect(stages.at(-1)!.step).toBe('Recording narration')
  expect(stages.findIndex(stage => stage.name === 'save')).toBe(7)
})

test('refuses to record a sentence that still holds cue marks or tags, before voicing anything', async () => {
  const { higgs, run } = setup({ script: [{ slideIndex: 0, sentences: [
    sentence(0, 0, 'A clean sentence comes first.'),
    sentence(0, 1, 'Benchmarking <span style="color:red">[laser: page-19-span-5] using the pilot results.'),
  ] }] })
  await expect(run()).rejects.toThrow('narration-0-1 still holds markup')
  expect(higgs.calls).toEqual([])
})
