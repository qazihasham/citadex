# Select

A dropdown for one value from a list (a language, a Voice, a Role). Built on shadcn's Select (Radix), so the open list matches the theme on every platform (ADR 0006).

- Provide `label`, `options` (`{value, label, disabled?}`) and `value`/`onChange` or `defaultValue`. An optional `placeholder` is shown when the controlled value is empty, leaving an unset value unset until the owner chooses an option.
- An unavailable option stays in the list, disabled, with its reason in its own text ("Jess · used by Host 3"). Never hide it.
- Show each language in its own name ("Español", "اردو (Urdu)").
- Fewer than five short options: use a SegmentedControl.
- Optional `hint` (under the trigger, `caption` in `ink-muted`, as TextField) for live status such as "Reading · 3 of 20 pages" (owner, 2026-11-18). Optional `disabled` with `disabledReason`: the trigger stays focusable, does not open, and shows the reason in a Tooltip (as Button).

## Reference

- **Built on:** shadcn Select (`app/src/renderer/src/components/ui/select.tsx`).

- **Markup:** a visible `<label>` above the Radix trigger (8px gap). The trigger shows the chosen option's text or the placeholder when no option is selected, and a `chevron-down` Icon on the right. The list opens in a portal under the trigger, at least as wide as it.
- **Styles (tokens only):** trigger: `min-height: field-h`, padding `0 field-x`, `field-radius`, `bg-well` fill, 1px `line-strong` border, `ink` text in the `field` style, label in `field-label`, no shadow. List and items: the Menu list style (`Menu.md` › List style), at least as wide as the trigger; the chosen item shows a `check` Icon (`menu-icon`) on the right.
- **States:** focus: a 1px `accent` border only, no outer ring (BRAND › Calm focus). Open: `accent` border. Disabled trigger: `surface-3` fill, `ink-muted` text.
- **Motion:** the list fades and scales from 0.97 at its trigger edge, 150ms `cx-ease-out`; it closes with no animation. Reduced motion: fade only.
- **Keyboard and ARIA:** Radix's: Enter/Space/↓ open, arrows move, typing jumps to a match, Enter selects, Esc closes and returns focus to the trigger. The trigger is labelled by the visible label.
