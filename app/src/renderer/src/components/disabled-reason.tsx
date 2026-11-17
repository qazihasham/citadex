import { useId, type ReactElement, type SyntheticEvent } from 'react'
import { Tooltip } from './Tooltip'

type ReasonInput = {
  reason: string | undefined
  disabled?: boolean
  /** True when the component was given the `disabledReason` prop at all (`'disabledReason' in props`). */
  enrolled: boolean
  /** Text shown in the same Tooltip while the control is enabled (StudioTile's description). */
  fallback?: string
  /** Id of an element that already shows the reason as visible text; it describes the control instead of a second sr-only copy. */
  visibleId?: string
}

/**
 * The one mechanism for a control that explains why it is disabled (owner, 2026-11-18).
 * With a reason the control stays focusable (`aria-disabled`, not the native `disabled`), ignores
 * presses, shows the reason in a Tooltip on hover and on focus, and links it with `aria-describedby`.
 * A control takes part when the `disabledReason` prop is passed at all (even as `undefined`), so its
 * element tree stays the same when the reason comes and goes.
 */
export function useDisabledReason({ reason: disabledReason, disabled, enrolled, fallback, visibleId }: ReasonInput) {
  const reasonId = useId()
  const supported = enrolled || fallback !== undefined
  const active = Boolean(disabledReason) && disabled !== false
  const text = active ? disabledReason : fallback
  const reasonNode = text && supported && !(active && visibleId) ? <span id={reasonId} className="sr-only">{text}</span> : null
  return {
    supported,
    active,
    text,
    reasonNode,
    describedBy: (existing?: string) => [existing, active && visibleId ? visibleId : reasonNode ? reasonId : undefined].filter(Boolean).join(' ') || undefined,
    guard: <E extends SyntheticEvent>(handler?: (event: E) => void) => (event: E) => {
      if (active) { event.preventDefault(); return }
      handler?.(event)
    },
    wrap: (control: ReactElement) => supported ? <><Tooltip label={text} disabled={!text}>{control}</Tooltip>{reasonNode}</> : control,
  }
}

/** Stops the keys that would open or change a control while it is explained as disabled; Tab and shortcuts still work. */
export function blocksKey(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }) {
  return ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key) || (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey)
}
