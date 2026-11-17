# Menu

A small floating list of actions or toggles anchored to its trigger. Its list is the one list style every floating list in the app uses.

- Provide `label`, `items` (`{label, icon?, onSelect?, checked?, shortcut?, danger?, disabled?}`, `{type:'header', label}`, `{type:'separator'}`), and a trigger: `triggerIcon` (an IconButton) or `triggerLabel` (a tonal Button). With `triggerIcon: 'more'` the trigger is the standard ⋯ button: tooltip "More options", accessible name "More options for {triggerContext}", and the Menu's own `label` is the same accessible name. `align: 'end'` for triggers at the right edge. `triggerSize: 'xs'` makes an icon trigger `control-xs` for dense rows (OutputRow, JobRow).
- It grows out of its trigger and closes on outside click, Escape or picking an action. Checkable rows stay open.
- `selection: 'single'` makes the checkable rows a single choice (`menuitemradio`, like a speed picker): exactly one row is checked, and picking a row closes the Menu.
- `{type:'submenu', label, items}` opens a nested list of rows (one level only), single-choice like `selection: 'single'`; its row ends in a `chevron-right` Icon in `ink-muted`, and the nested list uses the same list and row styles. Used by a player's narrow ⋯ menu for "Speed · 1.5×" (PodcastPlayer.md).
- Put destructive items last, after a separator, with `danger`.
- Labels are short verbs or nouns in sentence case, with no trailing "…", even when the item opens a dialog (owner, 2026-11-11). "…" only ends a cut-off name (TruncatedText) or a status in progress ("Saving…").

## List style

The look of every floating list: Menu, Select's list, VoicePicker's list and TagPicker's suggestions. They all read the `menu-*` tokens through shared classes in the app (`menu-surface` for the list, `menu-row` for a row; see Reference), so changing a token restyles them all. A floating list never sets its own row height, padding, radius or text size.

- **List:** `menu-surface` (`surface-2`), `hairline` `menu-line` (`line-strong`) border, `menu-radius` (12px), `shadow-pop`, padding `menu-inset` (4px). Width fits the longest row, between `menu-min-w` (12rem) and `menu-w` (22rem); Select's list is at least as wide as its trigger. Height capped to the viewport; it scrolls with the thin scrollbar.
- **Row:** `min-height: menu-row` (36px; `touch-target` under `pointer: coarse`), padding `0 menu-row-x` (8px), gap `menu-row-gap` (8px), `menu-row-radius` (8px, so it nests in the list's 12px with the 4px inset), the `menu` text style (14px, 400) in `ink`. The label truncates with an ellipsis.
- **Row parts:** an optional leading Icon at `menu-icon` (16px) in `ink-muted`; a checkable row reserves a `menu-icon` slot for its `check` (in `accent`) so labels line up; a shortcut sits at the end in `caption` `ink-subtle`.
- **Header:** `caption` in `ink-subtle`, sentence case, padding `space-2 menu-row-x space-1`. Not focusable.
- **Separator:** a `hairline` in `line`, edge to edge of the list (cancelling the inset), with `space-1` above and below.
- **States:** highlighted (pointer hover or keyboard focus) gets the `menu-highlight` fill (`selected`, the navy selection colour) and `ink` text; danger rows are `danger` text and icon, and stay `danger` when highlighted; disabled rows are `ink-subtle`, not selectable.

## Reference

- **Built on:** shadcn dropdown-menu (`app/src/renderer/src/components/ui/dropdown-menu.tsx`). Select, VoicePicker and TagPicker keep their own primitives but use the same shared classes.
- **Shared classes** (defined once in `global.css` from the tokens): `menu-surface` (list), `menu-row` (row), `menu-header`, `menu-separator`, `menu-icon-slot`, `menu-shortcut`.
- **Layer:** `z-menu`, above `z-dialog`, so a Menu or list opened from inside a Dialog or Sheet shows on top.
- **Motion:** opens growing from its trigger edge (the Radix transform-origin variable), scale 0.97 to 1 with a fade, `dur-menu-open` `ease-out`; closes with no animation. Highlight changes are instant (no transition on a high-frequency hover). Reduced motion: fade only.
- **Keyboard and ARIA:** Radix's: arrows move, typeahead jumps, Enter or Space picks, Esc closes and returns focus to the trigger. The list is labelled by `label`. Opened by pointer, no row is highlighted (focus goes to the list itself); opened by keyboard (Enter, Space, arrow keys), the first row is highlighted.
