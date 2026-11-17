import { createHash } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Engine } from './engine-scheduler'
import type { JobType } from './jobs'
import { readMonoPcmWav, voiceHostTurns, type AudioCppEngine, type VoiceRef } from './higgs'
import { getVoiceReference } from './line-up'
import type { VideoInput, VideoScript } from '../shared/video'
import { hasMarkup } from './narration-text'

/** One narrated sentence on the video timeline; lines play back to back (pauses belong to the render). */
export type NarrationTiming = { slideIndex: number; sentenceId: string; file: string; startSeconds: number; endSeconds: number }
export type NarrationAudio = { timingsPath: string; totalSeconds: number; lines: number }

export interface NarrationAudioDeps {
  audioEngine: Engine & Pick<AudioCppEngine, 'run'>
  voicesDirectory: string
  /** Injected in tests; defaults to the Higgs batch voicing with its length guard, seed retry and split. */
  voiceLines?: typeof voiceHostTurns
  /** Sentences voiced per Higgs run; each finished batch is saved, so a paused Job loses at most one batch. */
  batchSize?: number
}

/** A line's audio is named by its voice and text, so an edited sentence or another Presenter is recorded again. */
export function narrationLineFile(voiceId: string, text: string): string {
  return `line-${createHash('sha256').update(JSON.stringify({ voiceId, text })).digest('hex').slice(0, 16)}.wav`
}

export function narrationTimings(lines: { slideIndex: number; sentenceId: string; file: string; seconds: number }[]): NarrationTiming[] {
  let clock = 0
  return lines.map(line => {
    const timing = { slideIndex: line.slideIndex, sentenceId: line.sentenceId, file: line.file, startSeconds: clock, endSeconds: clock + line.seconds }
    clock = timing.endSeconds
    return timing
  })
}

export function createNarrationAudioStage(deps: NarrationAudioDeps, scriptOutput: number): JobType['stages'][number] {
  return {
    name: 'narration-audio', step: 'Recording narration',
    run: async ctx => {
      const script = JSON.parse(await readFile(ctx.outputPaths[scriptOutput], 'utf8')) as VideoScript
      const voiceId = (ctx.input as VideoInput).presenterVoiceId
      // A sentence with cue marks or tags in it must never be voiced (the voice would try to read them): stop before recording anything.
      for (const sentence of script.narration.flatMap(chapter => chapter.sentences)) {
        if (hasMarkup(sentence.text)) throw new Error(`Narration sentence ${sentence.id} still holds markup and cannot be voiced`)
      }
      const lines = script.narration.flatMap(chapter => chapter.sentences.map(sentence => ({
        slideIndex: chapter.slideIndex, sentenceId: sentence.id, text: sentence.text, file: narrationLineFile(voiceId, sentence.text),
      })))
      if (!lines.length) throw new Error('Video narration has no sentences to record')
      let voiceRef: VoiceRef | undefined
      const done = () => lines.filter(line => existsSync(join(ctx.workDirectory, line.file))).length
      const report = () => ctx.reportProgress(done() / lines.length, `Narration line ${done()} of ${lines.length}`)
      report()
      const pending = [...new Map(lines.filter(line => !existsSync(join(ctx.workDirectory, line.file))).map(line => [line.file, line])).values()]
      const size = deps.batchSize ?? 8
      for (let start = 0; start < pending.length; start += size) {
        ctx.signal.throwIfAborted()
        const batch = pending.slice(start, start + size)
        voiceRef ??= getVoiceReference(deps.voicesDirectory, voiceId)
        const workDir = join(ctx.workDirectory, 'higgs')
        mkdirSync(workDir, { recursive: true })
        const clips = await ctx.runEngine({ engine: deps.audioEngine, execute: engine => (deps.voiceLines ?? voiceHostTurns)({
          texts: batch.map(line => line.text), voiceRef: voiceRef!, workDir, signal: ctx.signal,
          run: (_command, args, signal) => engine.run(args, signal),
        }) })
        ctx.signal.throwIfAborted()
        if (clips.length !== batch.length) throw new Error('Narration clip count does not match the sentences sent')
        for (const [index, line] of batch.entries()) await ctx.piece(line.file, async () => clips[index])
        report()
      }
      const recorded = await Promise.all(lines.map(async line => {
        const { sampleRate, samples } = readMonoPcmWav(await readFile(join(ctx.workDirectory, line.file)))
        return { ...line, sampleRate, seconds: samples.length / sampleRate }
      }))
      if (new Set(recorded.map(line => line.sampleRate)).size > 1) throw new Error('Narration lines have different sample rates')
      const timings = narrationTimings(recorded)
      // Rewritten on every run (not a reusable piece), so it always matches the current script and recordings.
      const timingsPath = join(ctx.workDirectory, 'timings.json')
      await writeFile(`${timingsPath}.tmp`, JSON.stringify(timings, null, 2))
      await rename(`${timingsPath}.tmp`, timingsPath)
      const audio: NarrationAudio = { timingsPath, totalSeconds: timings.at(-1)!.endSeconds, lines: timings.length }
      return { json: audio }
    },
  }
}
