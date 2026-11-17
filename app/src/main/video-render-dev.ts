import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import type { ThemeValues } from '../shared/deck'
import type { VideoInput, VideoScript } from '../shared/video'
import type { VideoRenderManifest } from '../shared/video-render'
import { jobStageDirectoryName } from './job-stage-paths'
import { resolveStillsFigureFiles } from './scene-stills-media'
import type { NarrationTiming } from './video-audio'
import type { VideoRenderer } from './video-render'
import { renderVideoFormat, type VideoRenderDeps } from './video-render-job'

const usage = 'Usage: npm run video:render -- --job <Job dir> [--format 16:9|9:16] [--theme <id>]'
const appRoot = fileURLToPath(new URL('../..', import.meta.url))

export function parseRenderDevArgs(arguments_: string[]): { job: string; format?: VideoInput['format']; themeId?: string } {
  try {
    const { values } = parseArgs({ args: arguments_, options: { job: { type: 'string' }, format: { type: 'string' }, theme: { type: 'string' } } })
    if (!values.job?.trim() || (values.format !== undefined && values.format !== '16:9' && values.format !== '9:16') || (values.theme !== undefined && !values.theme.trim())) throw new Error(usage)
    return { job: resolve(values.job), format: values.format, themeId: values.theme }
  } catch { throw new Error(usage) }
}

/** Where a Job directory keeps what the render needs: the saved script, the recorded narration, and the render stage's folder. */
export function findRenderJobFolders(job: string): { scriptPath: string; audioDirectory: string; workDirectory: string } {
  const names = readdirSync(job)
  const script = names.find(name => /^\d+-save\.json$/.test(name))
  const audio = names.find(name => /^\d+-narration-audio$/.test(name))
  if (!script) throw new Error(`No saved video script (NN-save.json) in ${job}`)
  if (!audio) throw new Error(`No recorded narration (NN-narration-audio) in ${job}`)
  // The render stage follows the recording stage, so its folder number is the recording's plus one.
  return { scriptPath: join(job, script), audioDirectory: join(job, audio), workDirectory: join(job, jobStageDirectoryName(Number(audio.split('-')[0]), 'render')) }
}

export function databasePath(): string {
  if (process.env.CITADEX_DATABASE_PATH) return process.env.CITADEX_DATABASE_PATH
  if (!process.env.APPDATA) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  return join(process.env.APPDATA, 'citadex-notebook', 'citadex.db')
}

/** An Artifact theme by id, read without changing the app database. */
function readTheme(themeId: string): ThemeValues {
  const database = new DatabaseSync(databasePath(), { readOnly: true })
  try {
    const row = database.prepare('SELECT data FROM artifact_themes WHERE id = ?').get(themeId)
    if (!row) throw new Error(`Unknown Artifact theme: ${themeId}`)
    const data = JSON.parse(String(row.data)) as { id: string; tokens: ThemeValues['tokens']; illustrationPalette?: string }
    return { id: data.id, tokens: data.tokens, illustrationPalette: data.illustrationPalette }
  } finally { database.close() }
}

/** The dev command's renderer deps: the real renderer in a child Electron process, and pictures from the app database. */
export function devRenderDeps(): VideoRenderDeps {
  return { renderer: createElectronRenderer(), figureFiles: deck => resolveStillsFigureFiles(databasePath(), deck) }
}

const builtPlayers = new Map<string, Promise<void>>()

/** Build the render page, its preload and the main-side renderer into `player`, as the app's build does. */
function buildPlayer(player: string): Promise<void> {
  const built = builtPlayers.get(player) ?? (async () => {
    const { build } = await import('vite')
    mkdirSync(player, { recursive: true })
    const quiet = { root: appRoot, configFile: false as const, logLevel: 'error' as const }
    await build({ ...quiet, root: join(appRoot, 'src/renderer'), base: './', build: { outDir: player, emptyOutDir: true, minify: false,
      rolldownOptions: { input: join(appRoot, 'src/renderer/render.html') } } })
    await build({ ...quiet, build: { ssr: join(appRoot, 'src/preload/render.ts'), target: 'node24', outDir: player, emptyOutDir: false, minify: false,
      rolldownOptions: { external: ['electron'], output: { format: 'cjs', entryFileNames: 'render.cjs' } } } })
    await build({ ...quiet, build: { ssr: join(appRoot, 'src/main/video-render.ts'), target: 'node24', outDir: player, emptyOutDir: false, minify: false,
      rolldownOptions: { external: ['electron'], output: { format: 'es', entryFileNames: 'video-render.mjs' } } } })
  })()
  builtPlayers.set(player, built)
  return built
}

/**
 * Renders in a child Electron process (plain Node cannot open a window) running `scripts/video-render-electron.mjs`.
 * The window is hidden, and the child is stopped when the signal aborts.
 */
export function createElectronRenderer(): Pick<VideoRenderer, 'render'> {
  return {
    async render(input, hooks = {}) {
      const { signal } = hooks
      signal?.throwIfAborted()
      const output = dirname(input.outputPath)
      const player = join(output, '.player')
      await buildPlayer(player)
      const inputPath = join(output, '.render-input.json')
      const resultPath = join(output, '.render-result.json')
      writeFileSync(inputPath, JSON.stringify(input))
      rmSync(resultPath, { force: true })
      const { default: electron } = await import('electron') as unknown as { default: string }
      const environment = { ...process.env }
      // A Node-style shell would make Electron start as plain Node, with no windows.
      delete environment.ELECTRON_RUN_AS_NODE
      return await new Promise((resolveRender, rejectRender) => {
        const child = spawn(electron, [join(appRoot, 'scripts/video-render-electron.mjs'), inputPath, resultPath, player], { env: environment, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
        let errors = ''
        let pending = ''
        child.stdout.on('data', (chunk: Buffer) => {
          pending += chunk.toString()
          const lines = pending.split('\n')
          pending = lines.pop() ?? ''
          for (const line of lines) {
            const match = /^FRAME (\d+) (\d+)$/.exec(line.trim())
            if (match) hooks.onFrame?.(Number(match[1]), Number(match[2]))
          }
        })
        child.stderr.on('data', (chunk: Buffer) => { errors = (errors + chunk.toString()).slice(-4000) })
        const onAbort = () => { child.kill(); rmSync(`${input.outputPath}.tmp`, { force: true }); rejectRender(signal!.reason ?? new DOMException('The video render was cancelled', 'AbortError')) }
        signal?.addEventListener('abort', onAbort, { once: true })
        child.once('error', rejectRender)
        child.once('exit', code => {
          signal?.removeEventListener('abort', onAbort)
          if (code === 0 && existsSync(resultPath)) resolveRender(JSON.parse(readFileSync(resultPath, 'utf8')))
          else rejectRender(new Error(`The video render failed (exit ${code}): ${errors.trim().split('\n').slice(-5).join(' | ')}`))
        })
      })
    },
  }
}

/** `npm run video:render`: plan, mix and render an existing Job directory into its render stage folder. */
export async function runDevRender(arguments_: string[]): Promise<VideoRenderManifest> {
  const args = parseRenderDevArgs(arguments_)
  const { scriptPath, audioDirectory, workDirectory } = findRenderJobFolders(args.job)
  const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as VideoScript
  const timings = JSON.parse(readFileSync(join(audioDirectory, 'timings.json'), 'utf8')) as NarrationTiming[]
  mkdirSync(workDirectory, { recursive: true })
  const format = args.format ?? script.settings.format
  let announced = -1
  const manifest = await renderVideoFormat(devRenderDeps(), { script, timings, audioDirectory, workDirectory, format,
    theme: args.themeId ? readTheme(args.themeId) : undefined, signal: new AbortController().signal,
    onFrame: (frame, total) => {
      const quarter = Math.floor(frame * 4 / total)
      if (quarter !== announced && frame !== total) { announced = quarter; process.stderr.write(`Rendering: frame ${frame} of ${total}\n`) }
    } })
  const manifestPath = join(workDirectory, 'render.json')
  writeFileSync(`${manifestPath}.tmp`, JSON.stringify(manifest, null, 2))
  renameSync(`${manifestPath}.tmp`, manifestPath)
  console.log(`Video render: ${join(workDirectory, manifest.file)} · ${renderSummary(manifest)}`)
  return manifest
}

/** The part of the dev commands' summary line that describes a finished render and how long it took. */
export function renderSummary(manifest: VideoRenderManifest): string {
  const minutes = manifest.durationSeconds / 60
  return `${manifest.format} ${manifest.width}x${manifest.height} · ${manifest.frames} frames · ${manifest.durationSeconds.toFixed(1)} s · rendered in ${manifest.renderSeconds.toFixed(0)} s (${(manifest.renderSeconds / minutes).toFixed(0)} s per video minute)`
}
