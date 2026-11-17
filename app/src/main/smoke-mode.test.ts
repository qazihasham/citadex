import { describe, expect, it } from 'vitest'
import { readSmokeMode } from './smoke-mode'

describe('readSmokeMode', () => {
  it('is off unless CITADEX_SMOKE is 1', () => {
    expect(readSmokeMode({})).toBeNull()
    expect(readSmokeMode({ CITADEX_SMOKE: '0', CITADEX_SMOKE_USERDATA: 'x' })).toBeNull()
  })

  it('returns the temporary userData folder', () => {
    expect(readSmokeMode({ CITADEX_SMOKE: '1', CITADEX_SMOKE_USERDATA: 'C:/tmp/s' })).toEqual({ userDataDirectory: 'C:/tmp/s' })
  })

  it('refuses smoke mode without a temporary folder, so it cannot touch real data', () => {
    expect(() => readSmokeMode({ CITADEX_SMOKE: '1' })).toThrow('CITADEX_SMOKE_USERDATA')
  })
})
