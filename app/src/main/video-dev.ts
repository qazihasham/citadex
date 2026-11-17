import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { parseSlidesDevArgs, createSlidesIllustrationEngine, runDevSlides } from './slides-dev'
import type { VideoInput, VideoScript } from '../shared/video'
import { openDatabase } from './database'
import { createSettings } from './settings'
import { createArtifactThemes } from './artifact-themes'
import { EngineScheduler } from './engine-scheduler'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { drawIllustration } from './illustration-engine'
import type { StageContext } from './jobs'
import { jobStageDirectoryName } from './job-stage-paths'
import { createVideoJobType } from './video-job'
import { AudioCppEngine } from './higgs'
import { defaultHiggsPaths } from './setup'
import type { NarrationAudio } from './video-audio'
import type { VideoRenderManifest } from '../shared/video-render'
import { devRenderDeps } from './video-render-dev'

const usage = 'Usage: npm run video:dev -- --list | --notebook <id> --sources <id,id> [--minutes 10] [--teaching-style Simple|Standard|Expert] [--grounding on|off] [--focus "..."] [--instructions "..."] [--theme paper] [--illustrations on|off] [--audio on|off] [--render on|off] [--voice <id>]'
export function parseVideoDevArgs(arguments_: string[]) {
  try {
    const { values, tokens } = parseArgs({ args: arguments_, tokens: true, options: {
      list: { type: 'boolean' }, notebook: { type: 'string' }, sources: { type: 'string' },
      minutes: { type: 'string' }, 'teaching-style': { type: 'string' }, grounding: { type: 'string' },
      focus: { type: 'string' }, instructions: { type: 'string' }, theme: { type: 'string' }, illustrations: { type: 'string' },
      audio: { type: 'string' }, render: { type: 'string' }, voice: { type: 'string' },
    } })
    if (values.list && arguments_.length !== 1) throw new Error(usage)
    const forwarded = tokens.flatMap(token => token.kind === 'option' && !['minutes', 'teaching-style', 'audio', 'render', 'voice'].includes(token.name)
      ? [token.rawName, ...(token.value === undefined ? [] : [token.value])] : [])
    const slides = parseSlidesDevArgs(forwarded)
    if (slides.list) return slides
    const lengthMinutes = Number(values.minutes ?? '10')
    const teachingStyle = values['teaching-style'] ?? 'Standard'
    if (!Number.isInteger(lengthMinutes) || lengthMinutes < 1 || lengthMinutes > 60 || !['Simple', 'Standard', 'Expert'].includes(teachingStyle)) throw new Error(usage)
    if (values.audio !== undefined && !['on', 'off'].includes(values.audio)) throw new Error(usage)
    if (values.render !== undefined && !['on', 'off'].includes(values.render)) throw new Error(usage)
    if (values.audio === 'off' && values.render === 'on') throw new Error(usage)
    // Recording narration is on unless switched off, since it is the Job's next stage; script-only runs pass --audio off.
    // Rendering the MP4 is on unless switched off, and needs the recorded narration, so it follows --audio off.
    const audio = values.audio !== 'off'
    return { ...slides, lengthMinutes, teachingStyle: teachingStyle as VideoInput['teachingStyle'], audio, render: audio && values.render !== 'off', voice: values.voice }
  } catch { throw new Error(usage) }
}

export async function runDevVideo(arguments_: string[]): Promise<string | undefined> {
  const args = parseVideoDevArgs(arguments_)
  if (args.list) { await runDevSlides(['--list']); return }
  if (!process.env.APPDATA && !process.env.CITADEX_DATABASE_PATH) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  const database = openDatabase(process.env.CITADEX_DATABASE_PATH ?? join(process.env.APPDATA!, 'citadex-notebook', 'citadex.db'))
  const scheduler = new EngineScheduler()
  try {
    if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', args.notebookId)) throw new Error('Notebook not found')
    for (const sourceId of args.sourceIds) if (!database.get('SELECT source_id FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', args.notebookId, sourceId)) throw new Error(`Source ${sourceId} is not in this Notebook`)
    const settings = createSettings(database)
    const paths = readLlamaPaths(settings)
    const engine = new LlamaServer({ id: 'chat', mode: 'chat', executablePath: paths.executablePath, modelPath: paths.chatModelPath, mmprojPath: paths.mmprojPath })
    const illustrationEngine = args.illustrations ? createSlidesIllustrationEngine(settings) : undefined
    const storageRoot = settings.get('storage.root') ?? 'D:/Citadex'
    const audioEngine = new AudioCppEngine(defaultHiggsPaths)
    const type = createVideoJobType({ database, engine, groundingEnabled: args.grounding,
      ...(args.audio ? { audio: { audioEngine, voicesDirectory: join(process.cwd(), 'resources/voices') } } : {}),
      ...(args.render ? { render: devRenderDeps() } : {}),
      ...(illustrationEngine?.isAvailable() ? { illustrate: (request, signal) => drawIllustration(request, scheduler, illustrationEngine, signal) } : {}),
    })
    const input: VideoInput = { ...settings.videoDefaults(), ...(args.voice ? { presenterVoiceId: args.voice } : {}), lengthMinutes: args.lengthMinutes, teachingStyle: args.teachingStyle,
      sourceIds: args.sourceIds, focus: args.focus, slideInstructions: args.slideInstructions, showCitations: false,
      snapshot: createArtifactThemes(database).snapshot(args.themeId) }
    const jobId = randomUUID()
    const signal = new AbortController().signal
    const directory = join(storageRoot, 'Jobs', jobId)
    const outputPaths: string[] = []
    // Match slides:dev: run only this Job, without opening or draining the app's Queue.
    for (const [stageIndex, stage] of type.stages.entries()) {
      const workDirectory = join(directory, jobStageDirectoryName(stageIndex, stage.name))
      mkdirSync(workDirectory, { recursive: true })
      const ctx: StageContext = { jobId, notebookId: args.notebookId, input, outputPaths: [...outputPaths], workDirectory, signal,
        reportProgress: () => {}, runEngine: work => scheduler.run(work),
        piece: async (name, make) => {
          const piecePath = join(workDirectory, name)
          if (!existsSync(piecePath)) {
            const data = await make()
            signal.throwIfAborted()
            writeFileSync(`${piecePath}.tmp`, data)
            renameSync(`${piecePath}.tmp`, piecePath)
          }
          return piecePath
        },
      }
      console.log(`${stage.name}: ${stage.step}`)
      const output = await stage.run(ctx)
      const outputPath = `${workDirectory}.${'json' in output ? 'json' : output.extension}`
      writeFileSync(`${outputPath}.tmp`, 'json' in output ? JSON.stringify(output.json) : output.data)
      renameSync(`${outputPath}.tmp`, outputPath)
      outputPaths.push(outputPath)
    }
    // The script is the save stage's output; the audio stage, when present, comes after it.
    const path = outputPaths[type.stages.findIndex(stage => stage.name === 'save')]!
    const script = JSON.parse(readFileSync(path, 'utf8')) as VideoScript
    for (const [index, slide] of script.deck.slides.entries()) {
      const sentences = script.narration[index].sentences
      const words = sentences.reduce((sum, sentence) => sum + (sentence.text.match(/\S+/g)?.length ?? 0), 0)
      console.log(`${index + 1}. ${slide.layout ?? slide.kind} · ${slide.title} · narration words: ${words}`)
      for (const sentence of sentences) console.log(`  ${sentence.id}: ${sentence.text}\n  Cues: ${JSON.stringify(sentence.cues)} · Reveal span ids: ${sentence.revealSpanIds.join(', ')}`)
    }
    console.log(`Total estimated minutes: ${script.estimatedMinutes.toFixed(2)} (${script.wordCount} words)`)
    console.log(script.report.checked === false ? 'Verification report: Not checked' : `Verification report: ${script.report.units.filter(unit => unit.outcome === 'shipped').length} kept / ${script.report.cuts.length} cut`)
    console.log(`Video script: ${path}`)
    if (args.audio) {
      const audio = JSON.parse(readFileSync(outputPaths[type.stages.findIndex(stage => stage.name === 'narration-audio')]!, 'utf8')) as NarrationAudio
      console.log(`Narration audio: ${audio.lines} lines, ${audio.totalSeconds.toFixed(1)} s (${(audio.totalSeconds / 60).toFixed(2)} min), voice ${input.presenterVoiceId}`)
      console.log(`Narration timings: ${audio.timingsPath}`)
    }
    if (args.render) {
      const rendered = JSON.parse(readFileSync(outputPaths[type.stages.findIndex(stage => stage.name === 'render')]!, 'utf8')) as VideoRenderManifest
      const folder = join(directory, jobStageDirectoryName(type.stages.findIndex(stage => stage.name === 'render'), 'render'))
      console.log(`Video render: ${join(folder, rendered.file)} · ${rendered.format} ${rendered.width}x${rendered.height} · ${rendered.durationSeconds.toFixed(1)} s · rendered in ${rendered.renderSeconds.toFixed(0)} s`)
    }
    return path
  } finally {
    try { await scheduler.stop() } finally { database.close() }
  }
}
