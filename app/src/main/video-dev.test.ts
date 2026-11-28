import { expect, test, vi } from 'vitest'
import { devRendering, parseVideoDevArgs } from './video-dev'
import { createVideoJobType } from './video-job'
import { createSlidesVideoJobType } from './slides-video-job'
import { createDeckVideoJobType } from './deck-video-job'

vi.mock('./video-render-dev', () => ({ devRenderDeps: () => ({ renderer: { render: vi.fn() }, figureFiles: () => ({}) }) }))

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

test('Video dev makes a video from a Slides Artifact with --slides-artifact, and the defaults match the Video sheet', () => {
  expect(parseVideoDevArgs(['--notebook', 'n', '--slides-artifact', 'a'])).toEqual({
    list: false, notebookId: 'n', slidesArtifactId: 'a', lengthMinutes: 10, format: '16:9', teachingStyle: 'Standard', showCitations: false, showLaser: true, audio: true, render: true, save: false, voice: undefined,
  })
  expect(parseVideoDevArgs(['--notebook', ' n ', '--slides-artifact', ' a ', '--minutes', '12', '--format', '9:16', '--teaching-style', 'Simple',
    '--grounding', 'off', '--voice', 'lauren', '--citations', 'on', '--laser', 'off', '--audio', 'off'])).toEqual({
    list: false, notebookId: 'n', slidesArtifactId: 'a', lengthMinutes: 12, format: '9:16', teachingStyle: 'Simple', grounding: false,
    voice: 'lauren', showCitations: true, showLaser: false, audio: false, render: false, save: false,
  })
  expect(parseVideoDevArgs(['--notebook', 'n', '--slides-artifact', 'a', '--render', 'off'])).toMatchObject({ audio: true, render: false })
  expect(parseVideoDevArgs(['--notebook', 'n', '--slides-artifact', 'a', '--citations', 'off'])).toMatchObject({ showCitations: false })
})

test('Video dev takes --laser on|off in every mode, on by default, and rejects other values', () => {
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a'])).toMatchObject({ showLaser: true })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--laser', 'off'])).toMatchObject({ showLaser: false })
  expect(parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--laser', 'on'])).toMatchObject({ showLaser: true })
  expect(parseVideoDevArgs(['--notebook', 'n', '--deck', 'd'])).toMatchObject({ showLaser: true })
  expect(parseVideoDevArgs(['--notebook', 'n', '--deck', 'd', '--laser', 'off'])).toMatchObject({ showLaser: false })
  expect(parseVideoDevArgs(['--notebook', 'n', '--slides-artifact', 'a', '--laser', 'off'])).toMatchObject({ showLaser: false })
  for (const mode of [['--sources', 'a'], ['--deck', 'd'], ['--slides-artifact', 'a']]) {
    expect(() => parseVideoDevArgs(['--notebook', 'n', ...mode, '--laser', 'maybe'])).toThrow('Usage: npm run video:dev')
  }
})

test('Video dev rejects bad Make video arguments, and options that belong to the other modes', () => {
  const usage = 'Usage: npm run video:dev'
  const slides = ['--notebook', 'n', '--slides-artifact', 'a']
  for (const flags of [['--format', '4:3'], ['--minutes', '0'], ['--minutes', '61'], ['--minutes', '2.5'], ['--teaching-style', 'Beginner'], ['--citations', 'maybe'], ['--grounding', 'maybe'],
    ['--audio', 'off', '--render', 'on'], ['--audio', 'maybe'], ['--render', 'maybe'],
    // The deck's Sources, Focus, theme and Illustrations are the Slides Artifact's own.
    ['--sources', 'a'], ['--focus', 'x'], ['--theme', 'paper'], ['--illustrations', 'off'], ['--instructions', 'x'], ['--deck', 'd'], ['--list']]) {
    expect(() => parseVideoDevArgs([...slides, ...flags])).toThrow(usage)
  }
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--slides-artifact', ''])).toThrow(usage)
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--slides-artifact', '  '])).toThrow(usage)
  expect(() => parseVideoDevArgs(['--slides-artifact', 'a'])).toThrow(usage)
  expect(() => parseVideoDevArgs(['--notebook', '', '--slides-artifact', 'a'])).toThrow(usage)
  // --slides-artifact is not an option of the Sources mode.
  expect(() => parseVideoDevArgs(['--notebook', 'n', '--sources', 'a', '--slides-artifact', 'a'])).toThrow(usage)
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

const modes: [string, string[]][] = [['Sources', ['--sources', 'a']], ['--deck', ['--deck', 'd']], ['--slides-artifact', ['--slides-artifact', 'x']]]

test.each(modes)('Video dev %s mode saves the video Artifact only with --save on, which needs the render', (_name, mode) => {
  const base = ['--notebook', 'n', ...mode]
  const usage = 'Usage: npm run video:dev'
  expect(parseVideoDevArgs(base)).toMatchObject({ save: false })
  expect(parseVideoDevArgs([...base, '--save', 'off'])).toMatchObject({ save: false })
  expect(parseVideoDevArgs([...base, '--save', 'on'])).toMatchObject({ save: true, audio: true, render: true })
  expect(parseVideoDevArgs([...base, '--save', 'on', '--render', 'on'])).toMatchObject({ save: true })
  expect(() => parseVideoDevArgs([...base, '--save', 'maybe'])).toThrow(usage)
  expect(() => parseVideoDevArgs([...base, '--save', 'on', '--render', 'off'])).toThrow(usage)
  expect(() => parseVideoDevArgs([...base, '--save', 'on', '--audio', 'off'])).toThrow(usage)
  expect(() => parseVideoDevArgs([...base, '--save'])).toThrow(usage)
})

test('a dev run gives the render the Artifact store, and so the save-video stage, only with --save on', () => {
  const saveVideo = vi.fn()
  const artifacts = () => ({ saveVideo }) as never
  const audioEngine = { id: 'audio', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {}, run: async () => ({ code: 0 }) }
  const audio = { audioEngine, voicesDirectory: 'voices' }
  const base = { database: {} as never, engine: {} as never, appDataDirectory: 'app', artifacts: {} as never, audio }
  const stagesOf = (rendering: ReturnType<typeof devRendering>) => [createVideoJobType({ ...base, ...rendering }), createSlidesVideoJobType({ ...base, ...rendering }),
    createDeckVideoJobType({ ...base, ...rendering })].map(type => type.stages.map(stage => stage.name))
  expect(devRendering({ render: false, save: false }, artifacts)).toEqual({})
  expect(devRendering({ render: true, save: false }, artifacts).render).not.toHaveProperty('artifacts')
  expect(devRendering({ render: true, save: true }, artifacts).render).toHaveProperty('artifacts')
  for (const names of stagesOf(devRendering({ render: true, save: false }, artifacts))) expect(names.at(-1)).toBe('render')
  for (const names of stagesOf(devRendering({ render: true, save: true }, artifacts))) expect(names.at(-1)).toBe('save-video')
})
