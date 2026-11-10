# SelectionBar

What appears above a list once something is ticked: how many are selected, the actions that apply to all of them, and a way out. Used by the Library view's multi-select.

- Provide `count`, `actions` (Buttons), `onClear`, and optionally `onSelectAll` with `total` (the size of the current filtered list).
- **Reads:** "3 selected", then "Select all 24" (when `onSelectAll` is given and not everything is selected), then the actions, then "Clear" at the end.
- Hidden when `count` is 0. It takes the place of the list's filter row, so the list doesn't jump.
- Actions are Buttons (`tonal` `sm`, and `danger` for a destructive one such as Delete from Library). At most three show; the rest go in a ⋯ Menu. Under 600px the action labels stay, and the bar wraps to two lines rather than hiding labels.
- Esc while focus is inside the bar clears the selection.

## Reference

- **Built on:** `app/src/renderer/src/components/SelectionBar.tsx` (new); the app's Button and Menu. No shadcn primitive.
- **Markup:** `div[role=toolbar]` with `aria-label="Selection"`. The count is a polite live region ("3 selected").
- **Styles (tokens only):**
  * Layout: flex, wraps, `items-center`, `gap-2`.
  * Box: padding `space-2 space-3`, `surface-1` fill (so `tonal` Buttons, which are `surface-2`, stand out), `radius-lg`, `hairline` `line-strong` border.
  * Position: sticky at the top of the scrolling list (`z-sticky`).
  * Count: `text-label` `font-medium` `ink`.
  * Spacing: "Select all" is a ghost `sm` Button. "Clear" is pushed to the end with `ml-auto` and is a ghost `sm` Button.
- **Motion:** it appears and leaves with an opacity fade (`--dur-menu`, `--ease-out`) and no movement, because selection changes often. With reduced motion, no fade.
- **Keyboard:** Tab moves through the bar's buttons in order. Esc clears and returns focus to the list.
