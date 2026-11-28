import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { parseSlidesDevArgs, createSlidesIllustrationEngine, runDevSlides } from './slides-dev'
import type { DeckVideoInput, SlidesVideoSettings, VideoInput, VideoScript } from '../shared/video'
import { openDatabase, type AppDatabase } from './database'
import { createSettings } from './settings'
import { createArtifactThemes } from './artifact-themes'
import { EngineScheduler } from './engine-scheduler'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { drawIllustration } from './illustration-engine'
import type { StageContext } from './jobs'
import { jobStageDirectoryName } from './job-stage-paths'
import { createVideoJobType } from './video-job'
import { createSlidesVideoJobType } from './slides-video-job'
import { createDeckVideoJobType } from './deck-video-job'
import { createArtifacts } from './artifacts'
import { createWorkspace } from './workspace'
import { AudioCppEngine } from './higgs'
import { defaultHiggsPaths, defaultSetupPaths } from './setup'
import type { NarrationAudio } from './video-audio'
import type { VideoRenderManifest } from '../shared/video-render'
import { devRenderDeps } from './video-render-dev'
import type { VideoRenderDeps } from './video-render-job'

const usage = 'Usage: npm run video:dev -- --list | --notebook <id> --sources <id,id> [--minutes 10] [--teaching-style Simple|Standard|Expert] [--grounding on|off] [--focus "..."] [--instructions "..."] [--theme paper] [--illustrations on|off] [--laser on|off] [--audio on|off] [--render on|off] [--save on|off] [--voice <id>] | --notebook <id> --deck <sourceId> [--sources <id,id>] [--minutes 10] [--format 16:9|9:16] [--teaching-style Simple|Standard|Expert] [--grounding on|off] [--focus "..."] [--citations on|off] [--laser on|off] [--audio on|off] [--render on|off] [--save on|off] [--voice <id>] | --notebook <id> --slides-artifact <id> [--minutes 10] [--format 16:9|9:16] [--teaching-style Simple|Standard|Expert] [--grounding on|off] [--citations on|off] [--laser on|off] [--audio on|off] [--render on|off] [--save on|off] [--voice <id>]'
export type SlidesVideoDevArgs = { list: false; notebookId: string; deckSourceId: string; sourceIds: string[]; focus: string; grounding?: boolean; lengthMinutes: number;
  format: VideoInput['format']; teachingStyle: VideoInput['teachingStyle']; showCitations: boolean; showLaser: boolean; audio: boolean; render: boolean; save: boolean; voice?: string }
export type DeckVideoDevArgs = { list: false; notebookId: string; slidesArtifactId: string; grounding?: boolean; lengthMinutes: number;
  format: VideoInput['format']; teachingStyle: VideoInput['teachingStyle']; showCitations: boolean; showLaser: boolean; audio: boolean; render: boolean; save: boolean; voice?: string }
const onOff =(value: string | undefined) => value === undefined || value === 'on' || value === 'off'
export function parseVideoDevArgs(arguments_: string[]) {
  try {
    const { values, tokens } = parseArgs({ args: arguments_, tokens: true, options: {
      list: { type: 'boolean' }, notebook: { type: 'string' }, sources: { type: 'string' },
      minutes: { type: 'string' }, 'teaching-style': { type: 'string' }, grounding: { type: 'string' },
      focus: { type: 'string' }, instructions: { type: 'string' }, theme: { type: 'string' }, illustrations: { type: 'string' },
      audio: { type: 'string' }, render: { type: 'string' }, save: { type: 'string' }, voice: { type: 'string' },
      deck: { type: 'string' }, format: { type: 'string' }, citations: { type: 'string' }, laser: { type: 'string' }, 'slides-artifact': { type: 'string' },
    } })
    if (values['slides-artifact'] !== undefined) return parseDeckVideoDevArgs(values)
    if (values.deck !== undefined) return parseSlidesVideoDevArgs(values)
    if (values.list && arguments_.length !== 1) throw new Error(usage)
    const forwarded = tokens.flatMap(token => token.kind === 'option' && !['minutes', 'teaching-style', 'laser', 'audio', 'render', 'save', 'voice'].includes(token.name)
      ? [token.rawName, ...(token.value === undefined ? [] : [token.value])] : [])
    const slides = parseSlidesDevArgs(forwarded)
    if (slides.list) return slides
    const lengthMinutes = Number(values.minutes ?? '10')
    const teachingStyle = values['teaching-style'] ?? 'Standard'
    if (!Number.isInteger(lengthMinutes) || lengthMinutes < 1 || lengthMinutes > 60 || !['Simple', 'Standard', 'Expert'].includes(teachingStyle)) throw new Error(usage)
    if (values.laser !== undefined && !['on', 'off'].includes(values.laser)) throw new Error(usage)
    if (values.audio !== undefined && !['on', 'off'].includes(values.audio)) throw new Error(usage)
    if (values.render !== undefined && !['on', 'off'].includes(values.render)) throw new Error(usage)
    if (values.audio === 'off' && values.render === 'on') throw new Error(usage)
    if (values.save !== undefined && !['on', 'off'].includes(values.save)) throw new Error(usage)
    // Recording narration is on unless switched off, since it is the Job's next stage; script-only runs pass --audio off.
    // Rendering the MP4 is on unless switched off, and needs the recorded narration, so it follows --audio off.
    const audio = values.audio !== 'off'
    const render = audio && values.render !== 'off'
    // Saving the video Artifact is the Job's last stage after the render, so it needs it.
    if (values.save === 'on' && !render) throw new Error(usage)
    return { ...slides, lengthMinutes, teachingStyle: teachingStyle as VideoInput['teachingStyle'], showLaser: values.laser !== 'off', audio, render, save: values.save === 'on', voice: values.voice }
  } catch { throw new Error(usage) }
}

/** Slides to video: the deck Source, optional other Sources and no theme or Illustration choice. */
function parseSlidesVideoDevArgs(values: Record<string, string | boolean | undefined>): SlidesVideoDevArgs {
  const text = (name: string) => typeof values[name] === 'string' ? values[name] as string : undefined
  const sourceIds = text('sources') === undefined ? [] : text('sources')!.split(',').map(id => id.trim())
  const lengthMinutes = Number(text('minutes') ?? '10')
  const teachingStyle = text('teaching-style') ?? 'Standard'
  const format = text('format') ?? '16:9'
  if (values.list || !text('notebook')?.trim() || !text('deck')?.trim() || sourceIds.some(id => !id)
    || text('theme') !== undefined || text('illustrations') !== undefined || text('instructions') !== undefined
    || !Number.isInteger(lengthMinutes) || lengthMinutes < 1 || lengthMinutes > 60 || !['Simple', 'Standard', 'Expert'].includes(teachingStyle)
    || (format !== '16:9' && format !== '9:16') || !onOff(text('grounding')) || !onOff(text('citations')) || !onOff(text('laser')) || !onOff(text('audio')) || !onOff(text('render')) || !onOff(text('save'))
    || (text('audio') === 'off' && text('render') === 'on')) throw new Error(usage)
  const audio = text('audio') !== 'off'
  if (text('save') === 'on' && (!audio || text('render') === 'off')) throw new Error(usage)
  return { list: false, notebookId: text('notebook')!.trim(), deckSourceId: text('deck')!.trim(), sourceIds, focus: text('focus') ?? '',
    ...(text('grounding') === undefined ? {} : { grounding: text('grounding') === 'on' }), lengthMinutes, format, showCitations: text('citations') === 'on', showLaser: text('laser') !== 'off',
    teachingStyle: teachingStyle as VideoInput['teachingStyle'], audio, render: audio && text('render') !== 'off', save: text('save') === 'on', voice: text('voice') }
}

/** Make video: a Slides Artifact of the Notebook, kept exactly, so there are no Sources, Focus, theme or Illustration options. */
function parseDeckVideoDevArgs(values: Record<string, string | boolean | undefined>): DeckVideoDevArgs {
  const text = (name: string) => typeof values[name] === 'string' ? values[name] as string : undefined
  const lengthMinutes = Number(text('minutes') ?? '10')
  const teachingStyle = text('teaching-style') ?? 'Standard'
  const format = text('format') ?? '16:9'
  if (values.list || !text('notebook')?.trim() || !text('slides-artifact')?.trim()
    || ['deck', 'sources', 'focus', 'theme', 'illustrations', 'instructions'].some(name => values[name] !== undefined)
    || !Number.isInteger(lengthMinutes) || lengthMinutes < 1 || lengthMinutes > 60 || !['Simple', 'Standard', 'Expert'].includes(teachingStyle)
    || (format !== '16:9' && format !== '9:16') || !onOff(text('grounding')) || !onOff(text('citations')) || !onOff(text('laser')) || !onOff(text('audio')) || !onOff(text('render')) || !onOff(text('save'))
    || (text('audio') === 'off' && text('render') === 'on')) throw new Error(usage)
  const audio = text('audio') !== 'off'
  if (text('save') === 'on' && (!audio || text('render') === 'off')) throw new Error(usage)
  return { list: false, notebookId: text('notebook')!.trim(), slidesArtifactId: text('slides-artifact')!.trim(),
    ...(text('grounding') === undefined ? {} : { grounding: text('grounding') === 'on' }), lengthMinutes, format, showCitations: text('citations') === 'on', showLaser: text('laser') !== 'off',
    teachingStyle: teachingStyle as VideoInput['teachingStyle'], audio, render: audio && text('render') !== 'off', save: text('save') === 'on', voice: text('voice') }
}

/**
 * The render deps of a dev run. `--save on` adds the Artifact store, so the Job ends with its real save-video stage and the video
 * appears in the Notebook; without it the run leaves only the MP4 in the Job folder.
 */
export function devRendering(args: { render: boolean; save: boolean }, artifacts: () => NonNullable<VideoRenderDeps['artifacts']>): { render?: VideoRenderDeps } {
  return args.render ? { render: { ...devRenderDeps(), ...(args.save ? { artifacts: artifacts() } : {}) } } : {}
}

export type DevVideoArgs = Exclude<ReturnType<typeof parseVideoDevArgs>, { list: true }>
export type DevVideoJob = { type: ReturnType<typeof createVideoJobType>; input: VideoInput | SlidesVideoSettings | DeckVideoInput; storageRoot: string }

/**
 * Builds the Video Job type of a dev run on the real engines (chat model, narration voice, Illustration engine, render), and its input.
 * Shared by video:dev, which runs the stages in a plain loop, and queue:dev, which puts the Job through the real Queue.
 */
export function createDevVideoJob(args: DevVideoArgs, { database, scheduler }: { database: AppDatabase; scheduler: EngineScheduler }): DevVideoJob {
  if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', args.notebookId)) throw new Error('Notebook not found')
  const deckSourceId = 'deckSourceId' in args ? args.deckSourceId : undefined
  const slidesArtifactId = 'slidesArtifactId' in args ? args.slidesArtifactId : undefined
  if (slidesArtifactId && !database.get("SELECT id FROM artifacts WHERE id = ? AND notebook_id = ? AND kind = 'slides' AND deleted_at IS NULL", slidesArtifactId, args.notebookId)) throw new Error(`Artifact ${slidesArtifactId} is not a Slides Artifact in this Notebook`)
  for (const sourceId of [...(deckSourceId ? [deckSourceId] : []), ...('sourceIds' in args ? args.sourceIds : [])]) if (!database.get('SELECT source_id FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', args.notebookId, sourceId)) throw new Error(`Source ${sourceId} is not in this Notebook`)
  if (deckSourceId && !database.get("SELECT id FROM sources WHERE id = ? AND state = 'ready' AND type IN ('pdf', 'pptx')", deckSourceId)) throw new Error(`Source ${deckSourceId} is not a ready PDF or PPTX deck`)
  const settings = createSettings(database)
  const paths = readLlamaPaths(settings)
  const engine = new LlamaServer({ id: 'chat', mode: 'chat', executablePath: paths.executablePath, modelPath: paths.chatModelPath, mmprojPath: paths.mmprojPath })
  const illustrationEngine = 'illustrations' in args && args.illustrations ? createSlidesIllustrationEngine(settings) : undefined
  const storageRoot = settings.get('storage.root') ?? 'D:/Citadex'
  const audioEngine = new AudioCppEngine(defaultHiggsPaths)
  const recording = args.audio ? { audio: { audioEngine, voicesDirectory: join(process.cwd(), 'resources/voices') } } : {}
  const artifacts = createArtifacts(database, { storageRoot, workspace: createWorkspace(database) })
  const rendering = devRendering(args, () => artifacts)
  const themes = createArtifactThemes(database)
  const defaults = { ...settings.videoDefaults(), ...(args.voice ? { presenterVoiceId: args.voice } : {}), lengthMinutes: args.lengthMinutes, teachingStyle: args.teachingStyle }
  let type: ReturnType<typeof createVideoJobType>
  let input: VideoInput | SlidesVideoSettings | DeckVideoInput
  if ('slidesArtifactId' in args) {
    type = createDeckVideoJobType({ database, engine, artifacts, groundingEnabled: args.grounding, ...recording, ...rendering })
    input = { ...defaults, format: args.format, slidesArtifactId: args.slidesArtifactId, showCitations: args.showCitations, showLaser: args.showLaser }
  } else if ('deckSourceId' in args) {
    type = createSlidesVideoJobType({ database, engine, groundingEnabled: args.grounding, appDataDirectory: settings.get('app.dataRoot') || defaultSetupPaths.appDataRoot, ...recording, ...rendering })
    input = { ...defaults, format: args.format, deckSourceId: args.deckSourceId, sourceIds: args.sourceIds, ...(args.focus ? { focus: args.focus } : {}),
      showCitations: args.showCitations, showLaser: args.showLaser, snapshot: themes.snapshot(themes.getDefaultTheme().id) }
  } else {
    type = createVideoJobType({ database, engine, groundingEnabled: args.grounding, ...recording, ...rendering,
      ...(illustrationEngine?.isAvailable() ? { illustrate: (request, signal) => drawIllustration(request, scheduler, illustrationEngine, signal) } : {}),
    })
    input = { ...defaults, sourceIds: args.sourceIds, focus: args.focus, slideInstructions: args.slideInstructions, showCitations: false, showLaser: args.showLaser, snapshot: themes.snapshot(args.themeId) }
  }
  return { type, input, storageRoot }
}

export async function runDevVideo(arguments_: string[]): Promise<string | undefined> {
  const args = parseVideoDevArgs(arguments_)
  if (args.list) { await runDevSlides(['--list']); return }
  if (!process.env.APPDATA && !process.env.CITADEX_DATABASE_PATH) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  const database = openDatabase(process.env.CITADEX_DATABASE_PATH ?? join(process.env.APPDATA!, 'citadex-notebook', 'citadex.db'))
  const scheduler = new EngineScheduler()
  try {
    const { type, input, storageRoot } = createDevVideoJob(args, { database, scheduler })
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
    for (const warning of script.warnings ?? []) console.log(`Warning: ${warning}`)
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
    if (args.save) {
      const saved = JSON.parse(readFileSync(outputPaths[type.stages.findIndex(stage => stage.name === 'save-video')]!, 'utf8')) as { id: string }
      console.log(`Video Artifact: ${saved.id}`)
    }
    return path
  } finally {
    try { await scheduler.stop() } finally { database.close() }
  }
}
