# Select

A dropdown for one value from a list (a language, a Voice, a Role). Built on shadcn's Select (Radix), so the open list matches the theme on every platform (ADR 0006).

- Provide `label`, `options` (`{value, label, disabled?}`) and `value`/`onChange` or `defaultValue`. An optional `placeholder` is shown when the controlled value is empty, leaving an unset value unset until the owner chooses an option.
- An unavailable option stays in the list, disabled, with its reason in its own text ("Jess · used by Host 3"). Never hide it.
- Show each language in its own name ("Español", "اردو (Urdu)").
- Fewer than five short options: use a SegmentedControl.

## Reference

- **Built on:** shadcn Select (`app/src/renderer/src/components/ui/select.tsx`).

- **Markup:** a visible `<label>` above the Radix trigger (8px gap). The trigger shows the chosen option's text or the placeholder when no option is selected, and a `chevron-down` Icon on the right. The list opens in a portal under the trigger, at least as wide as it.
- **Styles (tokens only):** trigger: `min-height: control-xl`, padding `0 space-4`, `radius-md`, `bg-well` fill, 1px `line-strong` border, `ink` text at 1rem, no shadow. List: `surface-3`, 1px `line-strong` border, `radius-lg`, `shadow-pop`, padding `space-2`, max height to fit the viewport, scrolls. Items: `min-height: control-md`, padding `0 space-3`, `radius-sm`, `ink` text; highlighted item `hover` fill; the chosen item shows a `check` Icon on the right; disabled items `ink-subtle`, not selectable.
- **States:** focus: `accent` border plus the solid 2px `accent` ring 2px outside (no halo). Open: `accent` border. Disabled trigger: `surface-3` fill, `ink-muted` text.
- **Motion:** the list fades and scales from 0.97 at its trigger edge, 150ms `cx-ease-out`; it closes with no animation. Reduced motion: fade only.
- **Keyboard and ARIA:** Radix's: Enter/Space/↓ open, arrows move, typing jumps to a match, Enter selects, Esc closes and returns focus to the trigger. The trigger is labelled by the visible label.
