import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { artifactThemeChannels } from '../shared/artifact-themes'
import { createArtifactThemes } from './artifact-themes'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { illustrationSampleSubject, registerIllustrationHandlers } from './ipc'
import type { IllustrationEngine, IllustrationRequest } from './illustration-engine'

const resources: Array<{ database: ReturnType<typeof openDatabase>; directory: string }> = []
afterEach(() => { for (const { database, directory } of resources.splice(0)) { database.close(); rmSync(directory, { recursive: true, force: true }) } })

test('Draw sample uses the selected theme Illustration style and palette through the scheduler', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-illustration-ipc-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  resources.push({ database, directory })
  const themes = createArtifactThemes(database)
  const request = vi.fn(async (input: IllustrationRequest) => { expect(input.subject).toBe(illustrationSampleSubject); return Buffer.from('png-bytes') })
  let started = false
  const engine = {
    id: 'illustration', device: 'gpu', isRunning: () => started,
    start: async () => { started = true }, stop: async () => { started = false }, generate: request,
  } as unknown as IllustrationEngine
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const scheduler = new EngineScheduler()
  registerIllustrationHandlers({ handle: (channel, handler) => handlers.set(channel, handler) }, themes, scheduler, engine)

  const image = await handlers.get(artifactThemeChannels.drawSample)!({}, 'paper')

  expect(image).toBe(`data:image/png;base64,${Buffer.from('png-bytes').toString('base64')}`)
  expect(request).toHaveBeenCalledWith(expect.objectContaining({
    subject: illustrationSampleSubject, seed: 220,
    styleSheet: themes.snapshot('paper').style.sheet,
    palette: themes.snapshot('paper').theme.illustrationPalette,
  }), undefined)
  expect(handlers.get(artifactThemeChannels.drawSample)).toBeDefined()
  await scheduler.stop()
})
