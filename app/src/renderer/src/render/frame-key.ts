import type { createTimeline } from '../scene/timeline'

type SceneState = ReturnType<ReturnType<typeof createTimeline>['stateAt']>

/**
 * Remembers the last drawn frame, so a frame the Scene draws identically (a slide at rest between cues) reuses it instead of being
 * drawn, captured and decoded again. The Scene is a pure function of the state apart from the clock, so two states that differ only in
 * `time` draw the same pixels. A slide is named by identity (it is one object for as long as it is on screen), so its content is not
 * measured every frame.
 */
export function createFrameMemory() {
  const slides = new WeakMap<object, number>()
  let named = 0
  let last: string | undefined
  return {
    /** True when this state draws differently from the one before it (always true for the first); it is remembered either way. */
    changed(state: SceneState): boolean {
      const key = JSON.stringify(state, (name, value) => {
        if (name === 'time') return undefined
        if (name === 'slide' || name === 'fromSlide') {
          if (!value) return null
          if (!slides.has(value)) slides.set(value, ++named)
          return `slide-${slides.get(value)}`
        }
        return value
      })
      const different = key !== last
      last = key
      return different
    },
  }
}
