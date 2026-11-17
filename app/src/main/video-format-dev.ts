import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import type { VideoFormatJobInput } from '../shared/video'
import type { VideoRenderManifest } from '../shared/video-render'
import { createArtifacts } from './artifacts'
import { openDatabase } from './database'
import { jobStageDirectoryName } from './job-stage-paths'
import type { StageContext } from './jobs'
import { createSettings } from './settings'
import type { VideoRenderer } from './video-render'
import { databasePath, devRenderDeps, renderSummary } from './video-render-dev'
import { createVideoFormatJobType } from './video-render-job'
import { createWorkspace } from './workspace'

const usage = 'Usage: npm run video:format -- --artifact <id> --format 16:9|9:16'

export function parseFormatDevArgs(arguments_: string[]): VideoFormatJobInput {
  try {
    const { values } = parseArgs({ args: arguments_, options: { artifact: { type: 'string' }, format: { type: 'string' } } })
    const artifactId = values.artifact?.trim()
    if (!artifactId || (values.format !== '16:9' && values.format !== '9:16')) throw new Error(usage)
    return { artifactId, format: values.format }
  } catch { throw new Error(usage) }
}

/**
 * `npm run video:format`: runs the real `video-format` Job stage on a saved video in the app database, with the hidden renderer
 * (tests give a fake one), and prints the one-line render summary. The scratch Job folder is removed afterwards.
 */
export async function runDevVideoFormat(arguments_: string[], options: { renderer?: Pick<VideoRenderer, 'render'> } = {}): Promise<VideoRenderManifest> {
  const input = parseFormatDevArgs(arguments_)
  const path = databasePath()
  const database = openDatabase(path)
  try {
    const storageRoot = createSettings(database).get('storage.root') ?? 'D:/Citadex'
    const artifacts = createArtifacts(database, { storageRoot, workspace: createWorkspace(database) })
    const rendering = devRenderDeps()
    const type = createVideoFormatJobType({ renderer: options.renderer ?? rendering.renderer, figureFiles: rendering.figureFiles, artifacts })
    const stage = type.stages[0]
    const jobId = randomUUID()
    const directory = join(storageRoot, 'Jobs', jobId)
    const workDirectory = join(directory, jobStageDirectoryName(0, stage.name))
    mkdirSync(workDirectory, { recursive: true })
    const signal = new AbortController().signal
    let announced = -1
    const ctx: StageContext = { jobId, notebookId: artifacts.getVideo(input.artifactId).notebookId, input, outputPaths: [], workDirectory, signal,
      reportProgress: (fraction, step) => {
        const quarter = Math.floor(fraction * 4)
        if (step && quarter !== announced && fraction < 1) { announced = quarter; process.stderr.write(`Rendering: ${step}\n`) }
      },
      runEngine: () => { throw new Error('Making another format uses no model') },
      piece: async (name, make) => {
        const piecePath = join(workDirectory, name)
        if (!existsSync(piecePath)) {
          const data = await make()
          signal.throwIfAborted()
          writeFileSync(`${piecePath}.tmp`, data)
          writeFileSync(piecePath, data)
          rmSync(`${piecePath}.tmp`)
        }
        return piecePath
      } }
    try {
      const { json } = await stage.run(ctx) as { json: VideoRenderManifest }
      console.log(`Video format: ${input.artifactId} · ${renderSummary(json)}`)
      return json
    } finally { rmSync(directory, { recursive: true, force: true }) }
  } finally { database.close() }
}
