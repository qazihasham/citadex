import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { createRetriever } from './retrieval'
import { createSettings } from './settings'
import { createWorkspace } from './workspace'
import { createArtifacts } from './artifacts'
import { createArtifactThemes } from './artifact-themes'
import { createSlidesJobType } from './slides-job'
import { drawIllustration, IllustrationEngine, sdServerRelativePath } from './illustration-engine'
import { illustrationChoices } from './model-download-ipc'
import { defaultSetupPaths, modelManifest } from './setup'
import { jobStageDirectoryName } from './job-stage-paths'
import type { StageContext } from './jobs'
import type { SlidesInput } from '../shared/slides'

const usage = 'Usage: npm run slides:dev -- --list | --notebook <id> --sources <id,id> [--slides 12] [--focus "..."] [--instructions "..."] [--theme paper] [--grounding on|off] [--illustrations on|off]'
type SlidesDevArgs = { list: true } | ({ list: false; notebookId: string; themeId: string; grounding?: boolean; illustrations: boolean } & Omit<SlidesInput, 'snapshot'>)

export function parseSlidesDevArgs(arguments_: string[]): SlidesDevArgs {
  let values
  try {
    ;({ values } = parseArgs({ args: arguments_, options: {
      list: { type: 'boolean' }, notebook: { type: 'string' }, sources: { type: 'string' }, slides: { type: 'string' },
      focus: { type: 'string' }, instructions: { type: 'string' }, theme: { type: 'string' }, grounding: { type: 'string' }, illustrations: { type: 'string' },
    } }))
  } catch { throw new Error(usage) }
  if (values.list) {
    if (arguments_.length !== 1) throw new Error(usage)
    return { list: true }
  }
  const sourceIds = values.sources?.split(',').map(id => id.trim()) ?? []
  const slideCount = Number(values.slides ?? '12')
  if (!values.notebook?.trim() || !sourceIds.length || sourceIds.some(id => !id)
    || (slideCount !== 8 && slideCount !== 12 && slideCount !== 20) || (values.theme !== undefined && !values.theme.trim())
    || (values.grounding !== undefined && values.grounding !== 'on' && values.grounding !== 'off')
    || (values.illustrations !== undefined && values.illustrations !== 'on' && values.illustrations !== 'off')) throw new Error(usage)
  return { list: false, notebookId: values.notebook.trim(), sourceIds, slideCount,
    focus: values.focus ?? '', slideInstructions: values.instructions ?? '', themeId: values.theme?.trim() ?? 'paper',
    ...(values.grounding === undefined ? {} : { grounding: values.grounding === 'on' }), illustrations: values.illustrations !== 'off' }
}

export function createSlidesIllustrationEngine(settings: ReturnType<typeof createSettings>): IllustrationEngine {
  const appDataRoot = settings.get('app.dataRoot') || defaultSetupPaths.appDataRoot
  const modelsRoot = settings.get('models.folder') || `${appDataRoot.replace(/[\\/]+$/, '')}/models`
  const modelPath = (suffix: string) => join(modelsRoot, modelManifest.find(model => model.path.endsWith(suffix))!.path)
  const selected = settings.get('illustration.model') === 'z-image-turbo' ? 'z-image-turbo' : 'flux2-klein'
  const choice = illustrationChoices[selected](modelsRoot)
  return new IllustrationEngine({
    executablePath: join(appDataRoot, 'runtimes', sdServerRelativePath),
    ...choice,
    llm: modelPath('Qwen3-4B-Instruct-2507-Q4_K_M.gguf'),
  })
}

export async function runDevSlides(arguments_: string[]): Promise<{ deckPath: string; stillsDirectory: string } | undefined> {
  const args = parseSlidesDevArgs(arguments_)
  const userData = process.env.APPDATA
  if (!userData && !process.env.CITADEX_DATABASE_PATH) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  const database = openDatabase(process.env.CITADEX_DATABASE_PATH ?? join(userData!, 'citadex-notebook', 'citadex.db'))
  const scheduler = new EngineScheduler()
  try {
    if (args.list) {
      for (const notebook of database.all('SELECT id, title FROM notebooks WHERE deleted_at IS NULL ORDER BY title, id')) {
        console.log(`Notebook ${notebook.id} · ${notebook.title}`)
        for (const source of database.all(`SELECT sources.id, sources.title FROM notebook_sources JOIN sources ON sources.id = notebook_sources.source_id
          WHERE notebook_sources.notebook_id = ? ORDER BY sources.title, sources.id`, String(notebook.id))) {
          console.log(`  Source ${source.id} · ${source.title}`)
        }
      }
      return
    }
    if (!database.get('SELECT id FROM notebooks WHERE id = ? AND deleted_at IS NULL', args.notebookId)) throw new Error('Notebook not found')
    for (const sourceId of args.sourceIds) {
      if (!database.get('SELECT source_id FROM notebook_sources WHERE notebook_id = ? AND source_id = ?', args.notebookId, sourceId)) {
        throw new Error(`Source ${sourceId} is not in this Notebook`)
      }
    }
    const settings = createSettings(database)
    const paths = readLlamaPaths(settings)
    const embeddingEngine = new LlamaServer({ id: 'embedding', mode: 'embedding', executablePath: paths.executablePath, modelPath: paths.embeddingModelPath })
    const engine = new LlamaServer({ id: 'chat', mode: 'chat', executablePath: paths.executablePath, modelPath: paths.chatModelPath, mmprojPath: paths.mmprojPath })
    const illustrationEngine = args.illustrations ? createSlidesIllustrationEngine(settings) : undefined
    const retriever = createRetriever(database, { embed: (texts, kind) => scheduler.run({ engine: embeddingEngine, execute: model => model.embed(texts, kind) }) })
    const workspace = createWorkspace(database)
    const storageRoot = settings.get('storage.root') ?? 'D:/Citadex'
    const artifacts = createArtifacts(database, { storageRoot, workspace })
    // Match chat:dev's runtime; Slides currently reads selected passages through its ledger.
    const deps = { database, engine, artifacts, retrieve: retriever.retrieve, groundingEnabled: args.grounding,
      ...(illustrationEngine?.isAvailable() ? { illustrate: (request: Parameters<typeof drawIllustration>[0], signal: AbortSignal) => drawIllustration(request, scheduler, illustrationEngine, signal) } : {}),
    }
    const type = createSlidesJobType(deps)
    const input: SlidesInput = { sourceIds: args.sourceIds, slideCount: args.slideCount, focus: args.focus,
      slideInstructions: args.slideInstructions, snapshot: createArtifactThemes(database).snapshot(args.themeId) }
    const jobId = randomUUID()
    const directory = join(storageRoot, 'Jobs', jobId)
    const signal = new AbortController().signal
    const outputPaths: string[] = []
    for (const [stageIndex, stage] of type.stages.entries()) {
      const workDirectory = join(directory, jobStageDirectoryName(stageIndex, stage.name))
      mkdirSync(workDirectory, { recursive: true })
      const ctx: StageContext = {
        jobId, notebookId: args.notebookId, input, outputPaths, workDirectory, signal,
        reportProgress: () => {}, runEngine: work => scheduler.run(work),
        piece: async (name, make) => {
          const path = join(workDirectory, name)
          if (!existsSync(path)) {
            const data = await make()
            signal.throwIfAborted()
            writeFileSync(`${path}.tmp`, data)
            renameSync(`${path}.tmp`, path)
          }
          return path
        },
      }
      console.log(`${stage.name}: ${stage.step}`)
      const started = performance.now()
      try {
        const output = await stage.run(ctx)
        const path = `${workDirectory}.${'json' in output ? 'json' : output.extension}`
        writeFileSync(path, 'json' in output ? JSON.stringify(output.json) : output.data)
        outputPaths.push(path)
      } finally { console.log(`${stage.name}: ${((performance.now() - started) / 1000).toFixed(2)}s`) }
    }
    const { id } = JSON.parse(readFileSync(outputPaths.at(-1)!, 'utf8')) as { id: string }
    const artifact = artifacts.getSlides(id)
    console.log(`Slides: ${artifact.deck.slides.length}`)
    for (const [index, slide] of artifact.deck.slides.entries()) {
      const markers = slide.bullets.reduce((count, bullet) => count + (bullet.citationMarkers?.length ?? 0)
        + bullet.subBullets.reduce((count, sub) => count + (sub.citationMarkers?.length ?? 0), 0), 0)
      console.log(`${index + 1}. ${slide.layout ?? slide.kind} · ${slide.title} · bullets: ${slide.bullets.length} · citation markers: ${markers}`)
    }
    console.log(artifact.report.checked === false ? 'Verification report: not checked'
      : `Verification report: ${artifact.report.units.filter(unit => unit.outcome === 'shipped').length} kept / ${artifact.report.cuts.length} cut`)
    const stillsDirectory = join(directory, 'stills')
    console.log(`Stills: ${stillsDirectory}`)
    return { deckPath: outputPaths[4]!, stillsDirectory }
  } finally {
    try { await scheduler.stop() } finally { database.close() }
  }
}
