import { afterEach, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { findRenderJobFolders, parseRenderDevArgs } from './video-render-dev'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

test('the video:render command needs a Job directory and takes an optional format and theme', () => {
  expect(parseRenderDevArgs(['--job', 'C:/Citadex/scratch/job'])).toEqual({ job: resolve('C:/Citadex/scratch/job'), format: undefined, themeId: undefined })
  expect(parseRenderDevArgs(['--job', 'job', '--format', '9:16', '--theme', 'night'])).toMatchObject({ format: '9:16', themeId: 'night' })
  for (const flags of [[], ['--job', ''], ['--job', 'j', '--format', '4:3'], ['--job', 'j', '--theme', ''], ['--job', 'j', '--unknown', 'x']]) {
    expect(() => parseRenderDevArgs(flags)).toThrow('Usage: npm run video:render')
  }
})

test('finds the saved script, the recorded narration and the render stage folder in a Job directory', () => {
  const job = mkdtempSync(join(tmpdir(), 'citadex-render-dev-'))
  directories.push(job)
  writeFileSync(join(job, '08-save.json'), '{}')
  writeFileSync(join(job, '09-narration-audio.json'), '{}')
  mkdirSync(join(job, '09-narration-audio'))
  expect(findRenderJobFolders(job)).toEqual({ scriptPath: join(job, '08-save.json'), audioDirectory: join(job, '09-narration-audio'), workDirectory: join(job, '10-render') })
  rmSync(join(job, '09-narration-audio'), { recursive: true })
  expect(() => findRenderJobFolders(job)).toThrow('No recorded narration')
  rmSync(join(job, '08-save.json'))
  expect(() => findRenderJobFolders(job)).toThrow('No saved video script')
})
