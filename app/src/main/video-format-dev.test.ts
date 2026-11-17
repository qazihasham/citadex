import { afterEach, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { VideoInput, VideoScript } from '../shared/video'
import { createArtifacts } from './artifacts'
import { openDatabase } from './database'
import { writeMonoPcmWav } from './higgs'
import { createWorkspace } from './workspace'
import { parseFormatDevArgs, runDevVideoFormat } from './video-format-dev'
import type { VideoRenderer } from './video-render'

const cleanups: (() => void)[] = []
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); vi.restoreAllMocks(); vi.unstubAllEnvs() })

test('the video:format command needs an Artifact id and a format', () => {
  expect(parseFormatDevArgs(['--artifact', 'abc', '--format', '9:16'])).toEqual({ artifactId: 'abc', format: '9:16' })
  expect(parseFormatDevArgs(['--artifact', ' abc ', '--format', '16:9'])).toEqual({ artifactId: 'abc', format: '16:9' })
  for (const flags of [[], ['--artifact', 'abc'], ['--format', '9:16'], ['--artifact', '', '--format', '9:16'], ['--artifact', 'abc', '--format', '4:3'],
    ['--artifact', 'abc', '--format', '9:16', '--theme', 'night'], ['--artifact', 'abc', '--format', '9:16', 'extra']]) {
    expect(() => parseFormatDevArgs(flags)).toThrow('Usage: npm run video:format')
  }
})

test('runs the video-format Job on the app database: renders with the given renderer, adds the format to the Artifact and prints one summary line', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-format-dev-'))
  const databasePath = join(directory, 'citadex.db')
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }))
  const database = openDatabase(databasePath)
  database.run('INSERT INTO settings (key, value) VALUES (?, ?)', 'storage.root', directory)
  const notebook = createWorkspace(database).create('Research')
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace: createWorkspace(database) })
  const audio = join(directory, 'audio')
  mkdirSync(audio)
  const rate = 24_000
  writeFileSync(join(audio, 'welcome.wav'), writeMonoPcmWav({ sampleRate: rate, samples: new Int16Array(rate).fill(1000) }))
  const sentence = { id: 'welcome', kind: 'connective' as const, text: 'Welcome.', citations: [], cues: [], revealSpanIds: [] }
  const script: VideoScript = { deck: { id: 'd', title: 'Deck', theme: { id: 'paper', tokens: {} }, style: {}, slides: [
    { layout: 'Title', title: 'Trial', bullets: [], citations: [], notes: '' }, { layout: 'Sources', title: 'Sources', bullets: [], citations: [], notes: '' }] },
  narration: [{ slideIndex: 0, sentences: [sentence] }, { slideIndex: 1, sentences: [] }], chapters: [], wordCount: 1, estimatedMinutes: 0.01,
  report: { units: [], cuts: [], passedAfterRepair: [] }, settings: { format: '16:9', showCitations: false, sourceIds: [] } as unknown as VideoInput }
  const landscape = join(directory, 'landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  const artifact = artifacts.saveVideo({ jobId: 'job', notebookId: notebook.id, script, timings: [{ slideIndex: 0, sentenceId: 'welcome', file: 'welcome.wav', startSeconds: 0, endSeconds: 1 }],
    audioDirectory: audio, formats: { landscape }, durationSeconds: 5 })
  database.close()
  vi.stubEnv('CITADEX_DATABASE_PATH', databasePath)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const render = vi.fn(async (input: Parameters<VideoRenderer['render']>[0], hooks: Parameters<VideoRenderer['render']>[1] = {}) => {
    hooks.onFrame?.(1, input.plan.frames)
    writeFileSync(input.outputPath, 'PORTRAIT')
    return { renderSeconds: 12, videoEncoderPath: 'hardware', audioEncoderPath: 'native' }
  })

  const manifest = await runDevVideoFormat(['--artifact', artifact.id, '--format', '9:16'], { renderer: { render } })

  expect(render.mock.calls[0][0].plan.aspect).toBe('portrait')
  expect(manifest).toMatchObject({ format: 'portrait', file: 'video-portrait.mp4', width: 1080, height: 1920, renderSeconds: 12 })
  const folder = join(directory, 'Artifacts', artifact.id)
  expect(readFileSync(join(folder, 'video-portrait.mp4'), 'utf8')).toBe('PORTRAIT')
  expect(JSON.parse(readFileSync(join(folder, 'formats.json'), 'utf8'))).toEqual({ landscape: 'video-landscape.mp4', portrait: 'video-portrait.mp4' })
  expect(log).toHaveBeenCalledOnce()
  expect(String(log.mock.calls[0][0])).toMatch(new RegExp(`^Video format: ${artifact.id} · portrait 1080x1920 · ${manifest.frames} frames · [\\d.]+ s · rendered in 12 s \\(\\d+ s per video minute\\)$`))
  // The scratch Job folder is not left behind, and asking for the same format again is refused.
  expect(existsSync(join(directory, 'Jobs')) ? readdirSync(join(directory, 'Jobs')) : []).toEqual([])
  await expect(runDevVideoFormat(['--artifact', artifact.id, '--format', '9:16'], { renderer: { render } })).rejects.toThrow('already has')
  await expect(runDevVideoFormat(['--artifact', 'unknown', '--format', '9:16'], { renderer: { render } })).rejects.toThrow('Artifact not found')
})
