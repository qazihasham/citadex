import { expect, test } from 'vitest'
import { summarize, toolForJobType } from './tools'

test('Deep Dive Jobs use the Studio tool label, hue and icon', () => {
  expect(toolForJobType('deep-dive')).toEqual({ label: 'Deep Dive Audio', color: 'cobalt', icon: 'play' })
})

test('Video Jobs use the Video label, berry hue and video icon', () => {
  expect(toolForJobType('video')).toEqual({ label: 'Video', color: 'berry', icon: 'video' })
})

test('Slides to video Jobs use the same Video tool identity', () => {
  expect(toolForJobType('slides-video')).toEqual(toolForJobType('video'))
})

test('Make video Jobs use the same Video tool identity', () => {
  expect(toolForJobType('deck-video')).toEqual({ label: 'Video', color: 'berry', icon: 'video' })
})

test('Video format Jobs use the same Video tool identity', () => {
  expect(toolForJobType('video-format')).toEqual({ label: 'Video', color: 'berry', icon: 'video' })
})

test.each(['demo', 'another-tool'])('unknown Job type %s uses its name and the neutral fallback', type => {
  expect(toolForJobType(type)).toEqual({ label: type, color: 'slate', icon: 'doc' })
})

test('Deep Dive Job settings summarize length, Line-up and Focus', () => {
  expect(summarize('deep-dive', {
    minutes: 10,
    lineUp: { hosts: [
      { slot: 1, voiceId: 'david', roleId: 'lead' },
      { slot: 2, voiceId: 'siren', roleId: 'curious-co-host' },
    ] },
    focus: 'Compare the methods',
  })).toEqual(['Length: 10 minutes', 'Line-up: Host 1 (David, Lead), Host 2 (Siren, Curious co-host)', 'Focus: Compare the methods'])
})

test('unknown Job types have no settings summary', () => {
  expect(summarize('future-tool', { length: 8 })).toEqual([])
})
