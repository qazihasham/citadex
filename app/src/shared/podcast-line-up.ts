import type { DefaultLineUp, HostCount, HostSlot } from './citadex'

export type PodcastHost = { slot: HostSlot; voiceId: string; roleId: string }
export type PodcastLineUp = { hosts: PodcastHost[] }

export function lineUpFromDefault(def: DefaultLineUp): PodcastLineUp {
  return { hosts: def.hosts.slice(0, def.effectiveHostCount).map(host => ({ ...host })) }
}

export function withHostCount(lineUp: PodcastLineUp, count: HostCount, def: DefaultLineUp, voiceIds: string[]): PodcastLineUp {
  const hosts = lineUp.hosts.slice(0, count).map(host => ({ ...host }))
  while (hosts.length < count) {
    const slot = (hosts.length + 1) as HostSlot
    const defaultHost = def.hosts.find(host => host.slot === slot)!
    const voiceId = hosts.some(host => host.voiceId === defaultHost.voiceId)
      ? voiceIds.find(id => !hosts.some(host => host.voiceId === id))
      : defaultHost.voiceId
    if (!voiceId) throw new Error('No unused Voice is available')
    hosts.push({ slot, voiceId, roleId: defaultHost.roleId })
  }
  return { hosts }
}

export function withHostVoice(lineUp: PodcastLineUp, slot: HostSlot, voiceId: string): PodcastLineUp {
  const hosts = lineUp.hosts.map(host => ({ ...host }))
  const selected = hosts.find(host => host.slot === slot)!
  const other = hosts.find(host => host.voiceId === voiceId)
  const previousVoiceId = selected.voiceId
  selected.voiceId = voiceId
  if (other) other.voiceId = previousVoiceId
  return { hosts }
}

export function withHostRole(lineUp: PodcastLineUp, slot: HostSlot, roleId: string): PodcastLineUp {
  return { hosts: lineUp.hosts.map(host => host.slot === slot ? { ...host, roleId } : { ...host }) }
}

export function resetHost(lineUp: PodcastLineUp, slot: HostSlot, def: DefaultLineUp): PodcastLineUp {
  const defaultHost = def.hosts.find(host => host.slot === slot)!
  const hosts = lineUp.hosts.map(host => ({ ...host }))
  const selected = hosts.find(host => host.slot === slot)!
  const other = hosts.find(host => host.slot !== slot && host.voiceId === defaultHost.voiceId)
  const previousVoiceId = selected.voiceId
  selected.voiceId = defaultHost.voiceId
  selected.roleId = defaultHost.roleId
  if (other) other.voiceId = previousVoiceId
  return { hosts }
}
