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

test('Video dev runs Slides to video with --deck: the other Sources are optional and the defaults match the Video sheet', () => {
  expect(parseVideoDevArgs(['--notebook', 'n', '--deck', 'd'])).toMatchObject({
    notebookId: 'n', deckSourceId: 'd', sourceIds: [], lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard', audio: true, render: true, showCitations: false,
  })
  expect(parseVideoDevArgs(['--notebook', 'n', '--deck', 'd', '--sources', 'a, b', '--minutes', '12', '--format', '9:16', '--teaching-style', 'Simple',
    '--focus', 'Methods', '--grounding', 'off', '--voice', 'lauren', '--citations', 'on', '--audio', 'off'])).toMatchObject({
    deckSourceId: 'd', sourceIds: ['a', 'b'], lengthMinutes: 12, format: '9:16', teachingStyle: 'Simple', focus: 'Methods', grounding: false,
    voice: 'lauren', showCitations: true, audio: false, render: false,
  })
  expect(parseVideoDevArgs(['--notebook', 'n', '--deck', 'd', '--render', 'off'])).toMatchObject({ audio: true, render: false })
})

test('Video dev rejects bad Slides to video arguments, and options that only belong to the other mode', () => {
  const usage = 'Usage: npm run video:dev'
  const deck = ['--notebook', 'n', '--deck', 'd']
  for (const flags of [['--format', '4:3'], ['--minutes', '0'], ['--minutes', '61'], ['--teaching-style', 'Beginner'], ['--citations', 'maybe'], ['--grounding', 'maybe'],
    ['--audio', 'off', '--render', 'on'], ['--theme', 'paper'], ['--illustrations', 'off'], ['--instructions', 'x'], ['--sources', ''], ['--sources', 'a,,b']]) {
    expect(() => parseVideoDevArgs([...deck, ...flags])).toThrow(usage)
  }
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--deck', ''])).toThrow(usage)
  expect(() => parseVideoDevArgs(['--deck', 'd'])).toThrow(usage)
  expect(() => parseVideoDevArgs([...deck, '--list'])).toThrow(usage)
  // --format is only for Slides to video.
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--format', '9:16'])).toThrow(usage)
})
