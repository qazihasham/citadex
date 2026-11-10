# SegmentedControl

Picks one of two to four mutually exclusive values that sit side by side: length, difficulty, orientation.

- Its `label` shows above the segments in `field-label`, like every field label. Pass `labelHidden` when a nearby heading already names it (the Home view toggle, Hosts under the Deep Dive "Line-up" legend); the group keeps the label as its accessible name.
- Provide `options` (`{value, label, badge?}`), `label` for screen readers, and `value`/`onChange` or `defaultValue`.
- The selected segment fills with `surface-3` and shows a check, so the choice reads without colour.
- Mark the default in its label ("Medium (Default)") only when people need to know it.
- More than four options or long labels: use OptionCards or a Select.
- **Disabled options:** an option may carry `disabled: true` and a `disabledReason` sentence ("Needs about 10.9 GB of GPU memory; this GPU has 10.5 GB usable"). A disabled segment stays visible and focusable so its reason can be read, but can't be chosen by click, Enter or Space. Its reason shows in a Tooltip on hover and on keyboard focus, and is its accessible description. Never pass a disabled option as the `value`. When a screen depends on the reason (Host counts), also say it in a hint below the control, since a Tooltip must never be the only place for information people need.

## Reference: disabled options

- **Built on:** shadcn ToggleGroup (single) (`app/src/renderer/src/components/ui/toggle-group.tsx`).

- Markup: the segment stays a `button` with `aria-pressed="false"` and `aria-disabled="true"` (not the `disabled` attribute, which would remove it from the tab order), wrapped in the Tooltip anchor; `aria-describedby` points at a visually hidden element holding `disabledReason`.
- Styles (tokens only): `.cx-seg button[aria-disabled="true"]{color:var(--ink-subtle);cursor:not-allowed}`; no hover wash on it (exclude it from the hover rule) and no press scale. It keeps its border and width so the row doesn't shift.
- Keyboard: Tab and arrow keys move focus onto it like any segment; Enter, Space and click do nothing; the focus ring shows as usual and the Tooltip appears at once on focus.
