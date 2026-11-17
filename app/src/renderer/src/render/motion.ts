import type { createTimeline } from '../scene/timeline'

type Motion = NonNullable<Parameters<typeof createTimeline>[4]>

/** The timeline's motion settings and the Artifact theme token that sets each; a theme without one keeps the default. */
const motionTokens: Record<keyof Motion, string> = {
  bulletSeconds: '--at-dur-bullet',
  bulletStaggerSeconds: '--at-stagger',
  crossfadeSeconds: '--at-dur-crossfade',
  pushSeconds: '--at-dur-push',
  wipeSeconds: '--at-dur-wipe',
  laserMoveSeconds: '--at-dur-laser-move',
  laserFadeSeconds: '--at-dur-laser-fade',
  emphasisSeconds: '--at-dur-emphasis',
  emphasisHoldSeconds: '--at-dur-emphasis-hold',
  emphasisOutSeconds: '--at-dur-emphasis-out',
  highlightSeconds: '--at-dur-highlight',
  revealSeconds: '--at-dur-reveal',
}

/** Read a duration token (`340ms` or `0.34s`) as seconds; anything else is not a duration. */
export function tokenSeconds(value: string): number | undefined {
  const match = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(ms|s)\s*$/.exec(value)
  if (!match) return undefined
  const amount = Number(match[1]) / (match[2] === 'ms' ? 1000 : 1)
  return amount >= 0 ? amount : undefined
}

export function motionFromTokens(read: (name: string) => string): Motion {
  const motion: Motion = {}
  for (const [key, name] of Object.entries(motionTokens) as Array<[keyof Motion, string]>) {
    const seconds = tokenSeconds(read(name))
    if (seconds !== undefined) motion[key] = seconds
  }
  return motion
}
