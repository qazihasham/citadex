import { expect, test } from 'vitest'
import { lineUpFromDefault, resetHost, withHostCount, withHostRole, withHostVoice } from './podcast-line-up'
import type { DefaultLineUp } from './citadex'

const defaults: DefaultLineUp = {
  hostCount: 2, effectiveHostCount: 2,
  hosts: [
    { slot: 1, voiceId: 'v1', roleId: 'lead' },
    { slot: 2, voiceId: 'v2', roleId: 'curious' },
    { slot: 3, voiceId: 'v3', roleId: 'skeptic' },
    { slot: 4, voiceId: 'v4', roleId: 'practitioner' },
  ],
}

test('starts with the effective Default Hosts in slot order', () => {
  expect(lineUpFromDefault(defaults)).toEqual({ hosts: defaults.hosts.slice(0, 2) })
})

test('grows using each free Default Voice', () => {
  expect(withHostCount(lineUpFromDefault(defaults), 4, defaults, ['v1', 'v2', 'v3', 'v4', 'v5']).hosts).toEqual(defaults.hosts)
})

test('grows with the first unused Voice when a Default Voice is already used', () => {
  const changed = { hosts: [{ ...defaults.hosts[0], voiceId: 'v3' }, defaults.hosts[1]] }
  expect(withHostCount(changed, 3, defaults, ['v1', 'v2', 'v3', 'v4', 'v5']).hosts).toEqual([
    changed.hosts[0], defaults.hosts[1], { slot: 3, voiceId: 'v1', roleId: 'skeptic' },
  ])
})

test('shrinking drops the highest Host slots', () => {
  expect(withHostCount({ hosts: defaults.hosts }, 2, defaults, []).hosts).toEqual(defaults.hosts.slice(0, 2))
})

test('changing a Voice swaps it with the Host already using it', () => {
  expect(withHostVoice(lineUpFromDefault(defaults), 1, 'v2').hosts).toEqual([
    { ...defaults.hosts[0], voiceId: 'v2' }, { ...defaults.hosts[1], voiceId: 'v1' },
  ])
})

test('allows a Role to be repeated', () => {
  expect(withHostRole(lineUpFromDefault(defaults), 2, 'lead').hosts[1].roleId).toBe('lead')
})

test('resetting a Host restores its Default Voice and Role without a swap', () => {
  expect(resetHost({ hosts: [{ ...defaults.hosts[0], voiceId: 'v5', roleId: 'other' }, defaults.hosts[1]] }, 1, defaults).hosts[0]).toEqual(defaults.hosts[0])
})

test('resetting a Host swaps its Default Voice with the Host currently using it', () => {
  const lineUp = { hosts: [{ ...defaults.hosts[0], voiceId: 'v5' }, { ...defaults.hosts[1], voiceId: 'v1' }] }
  expect(resetHost(lineUp, 1, defaults).hosts).toEqual([
    defaults.hosts[0], { ...defaults.hosts[1], voiceId: 'v5' },
  ])
})
