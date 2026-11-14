import { expect, test } from 'vitest'
import { toolForJobType } from './tools'

test('Deep Dive Jobs use the Studio tool label, hue and icon', () => {
  expect(toolForJobType('deep-dive')).toEqual({ label: 'Deep Dive Audio', color: 'cobalt', icon: 'play' })
})

test.each(['demo', 'another-tool'])('unknown Job type %s uses its name and the neutral fallback', type => {
  expect(toolForJobType(type)).toEqual({ label: type, color: 'slate', icon: 'doc' })
})
