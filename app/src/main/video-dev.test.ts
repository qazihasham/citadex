import { expect, test } from 'vitest'
import { parseVideoDevArgs } from './video-dev'

test('Video dev accepts Notebook and Sources, custom minutes, Teaching style and grounding overrides', () => {
  expect(parseVideoDevArgs(['--list'])).toEqual({ list: true })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a,b'])).toMatchObject({ notebookId: 'n', sourceIds: ['a', 'b'], lengthMinutes: 10, teachingStyle: 'Standard' })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a,b', '--minutes', '60', '--teaching-style', 'Expert', '--grounding', 'off'])).toMatchObject({
    lengthMinutes: 60, teachingStyle: 'Expert', grounding: false,
  })
  for (const flags of [['--minutes', '0'], ['--minutes', '61'], ['--minutes', '2.5'], ['--teaching-style', 'Beginner'], ['--grounding', 'maybe']]) {
    expect(() => parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', ...flags])).toThrow('Usage: npm run video:dev')
  }
})

test('Video dev records narration unless switched off and accepts a Presenter Voice', () => {
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a'])).toMatchObject({ audio: true, voice: undefined })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--audio', 'off', '--voice', 'lauren'])).toMatchObject({ audio: false, voice: 'lauren' })
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--audio', 'maybe'])).toThrow('Usage: npm run video:dev')
})

test('Video dev renders the video unless switched off, and rendering needs the narration', () => {
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a'])).toMatchObject({ audio: true, render: true })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--render', 'off'])).toMatchObject({ audio: true, render: false })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--audio', 'off'])).toMatchObject({ audio: false, render: false })
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--audio', 'off', '--render', 'on'])).toThrow('Usage: npm run video:dev')
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--render', 'maybe'])).toThrow('Usage: npm run video:dev')
})
