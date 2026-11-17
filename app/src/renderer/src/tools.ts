import type { IconName, StudioToolHue } from './components'
import type { DeepDiveInput } from '../../shared/deep-dive'

type ToolIdentity = { label: string; color: StudioToolHue; icon: IconName }

const deepDive: ToolIdentity = { label: 'Deep Dive Audio', color: 'cobalt', icon: 'play' }
const slides: ToolIdentity = { label: 'Slides', color: 'teal', icon: 'slides' }
const video: ToolIdentity = { label: 'Video', color: 'berry', icon: 'video' }

export function toolForJobType(type: string): ToolIdentity {
  return type === 'deep-dive' ? deepDive : type === 'slides' ? slides : type === 'video' || type === 'slides-video' || type === 'deck-video' || type === 'video-format' ? video : { label: type, color: 'slate', icon: 'doc' }
}

function displayId(value: string): string {
  const words = value.replace(/_/g, ' ').split(/\s+/)
  return words.map((part, index) => index === 0 ? part[0].toUpperCase() + part.slice(1) : part.toLowerCase()).join(' ')
}

export function summarize(type: string, input: unknown): string[] {
  if (type !== 'deep-dive' || !input || typeof input !== 'object') return []
  const settings = input as Partial<DeepDiveInput>
  const summary = []
  if (typeof settings.minutes === 'number') summary.push(`Length: ${settings.minutes} minutes`)
  if (settings.lineUp && Array.isArray(settings.lineUp.hosts)) {
    const roleNames: Record<string, string> = { 'curious-co-host': 'Curious co-host' }
    const hosts = settings.lineUp.hosts.map(host => `Host ${host.slot} (${displayId(host.voiceId)}, ${roleNames[host.roleId] ?? displayId(host.roleId)})`)
    if (hosts.length) summary.push(`Line-up: ${hosts.join(', ')}`)
  }
  if (settings.focus?.trim()) summary.push(`Focus: ${settings.focus.trim()}`)
  return summary
}
