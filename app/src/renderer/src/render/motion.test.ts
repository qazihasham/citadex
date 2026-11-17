import { expect, it } from 'vitest'
import { motionFromTokens, tokenSeconds } from './motion'

it('reads duration tokens in milliseconds or seconds and ignores anything else', () => {
  expect(tokenSeconds('340ms')).toBeCloseTo(0.34)
  expect(tokenSeconds(' 0.5s ')).toBe(0.5)
  expect(tokenSeconds('60ms')).toBeCloseTo(0.06)
  expect(tokenSeconds('')).toBeUndefined()
  expect(tokenSeconds('ease')).toBeUndefined()
  expect(tokenSeconds('-3ms')).toBeUndefined()
})

it('sets each motion duration from its theme token and leaves a missing token to the timeline default', () => {
  const tokens: Record<string, string> = { '--at-dur-push': '400ms', '--at-stagger': '80ms', '--at-dur-laser-move': '0.5s' }
  const motion = motionFromTokens(name => tokens[name] ?? '')
  expect(motion).toEqual({ pushSeconds: 0.4, bulletStaggerSeconds: 0.08, laserMoveSeconds: 0.5 })
})
