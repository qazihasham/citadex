import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase, type AppDatabase } from './database'
import { createSettings } from './settings'

let directory: string
let database: AppDatabase
let settings: ReturnType<typeof createSettings>

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-settings-'))
  database = openDatabase(join(directory, 'citadex.db'))
  settings = createSettings(database)
})

afterEach(() => {
  database.close()
  rmSync(directory, { recursive: true })
})

test('getting a missing setting returns null', () => {
  expect(settings.get('missing')).toBeNull()
})

test('a setting can be set and read', () => {
  settings.set('example', 'Citadex Notebook')

  expect(settings.get('example')).toBe('Citadex Notebook')
})

test('setting an existing key overwrites its value', () => {
  settings.set('example', 'before')
  settings.set('example', 'after')

  expect(settings.get('example')).toBe('after')
})

test('asking about orphaned Library Sources defaults to true and can be turned off persistently', () => {
  expect(settings.get('library.askAboutOrphans')).toBe('true')
  settings.set('library.askAboutOrphans', 'false')
  expect(createSettings(database).get('library.askAboutOrphans')).toBe('false')
})

test('video and Slides defaults start at the product defaults and persist together', () => {
  expect(settings.videoDefaults()).toEqual({ presenterVoiceId: 'ryan', lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard' })
  expect(settings.slidesDefaults()).toEqual({ instructions: '', slideCount: 12 })

  settings.set('video.presenterVoiceId', 'lauren')
  settings.set('video.lengthMinutes', '15')
  settings.set('video.format', '9:16')
  settings.set('video.teachingStyle', 'Expert')
  settings.set('slides.instructions', 'Use concise bullets')
  settings.set('slides.slideCount', '20')

  expect(settings.videoDefaults()).toEqual({ presenterVoiceId: 'lauren', lengthMinutes: 15, format: '9:16', teachingStyle: 'Expert' })
  expect(settings.slidesDefaults()).toEqual({ instructions: 'Use concise bullets', slideCount: 20 })
})
