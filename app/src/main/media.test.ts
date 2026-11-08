import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { resolveVoiceMediaPath } from './media'

let directory: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citadex-media-'))
  mkdirSync(join(directory, 'theo'))
  writeFileSync(join(directory, 'theo/preview.wav'), 'preview')
})

afterEach(() => { rmSync(directory, { recursive: true }) })

test('resolves a Voice preview inside the Voice library', () => {
  expect(resolveVoiceMediaPath(directory, 'citadex-media://voices/theo/preview.wav')).toBe(join(directory, 'theo/preview.wav'))
})

test.each([
  'citadex-media://voices/../secret.wav',
  'citadex-media://voices/theo/../../secret.wav',
  'citadex-media://voices/theo/../theo/preview.wav',
  'citadex-media://voices//C:/secret.wav',
  'citadex-media://voices/C:\\secret.wav',
  'citadex-media://voices//etc/secret.wav',
  'citadex-media://voices/%2e%2e/secret.wav',
  'citadex-media://voices/theo%2f..%2fsecret.wav',
  'citadex-media://voices/theo%5c..%5csecret.wav',
  'citadex-media://voices/%252e%252e/secret.wav',
  'citadex-media://voices/theo/preview.mp3',
  'citadex-media://voices/catalogue.json',
  'citadex-media://other/theo/preview.wav',
  'file:///theo/preview.wav',
])('rejects unsafe or non-WAV media URL %s', (url) => {
  expect(resolveVoiceMediaPath(directory, url)).toBeNull()
})
