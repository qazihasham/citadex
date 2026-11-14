import type { IconName, StudioToolHue } from './components'

type ToolIdentity = { label: string; color: StudioToolHue; icon: IconName }

const deepDive: ToolIdentity = { label: 'Deep Dive Audio', color: 'cobalt', icon: 'play' }

export function toolForJobType(type: string): ToolIdentity {
  return type === 'deep-dive' ? deepDive : { label: type, color: 'slate', icon: 'doc' }
}
