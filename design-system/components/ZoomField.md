# ZoomField

Shows and sets a zoom level in a fixed-width slot, between zoom-out and zoom-in IconButtons. The owner can type a percentage or pick a preset. Because its width never changes, the buttons beside it stay still.

- Provide `value` (a percentage number, or `'fit'` for fit width), `fitPercent` (the percentage fit width currently works out to), `onChange(value)`, `min` (25) and `max` (400), and `presets` (default `['fit', 50, 75, 100, 125, 150, 200, 300]`).
- **Layout:** `[zoom-out] [ 75%  ▾ ] [zoom-in]`. The field is one box, `zoom-field-w` wide. It holds the percentage text and a `chevron-down` button at its end.
- **Showing:** a number shows as "75%". Fit width shows its computed percentage ("88%"), and the preset list marks "Fit width" as checked.
- **Typing:** clicking the text selects it all for editing.
  * Enter strips everything except digits and one decimal point, rounds to a whole number and clamps it to `min`–`max`. "45", "45%" and " 45 %" all give 45%.
  * If nothing usable is left, the old value comes back.
  * Esc, or leaving the field without Enter, restores the old value.
- **Presets:** the chevron opens a Menu (Menu list style), aligned to the field's end, with checkable items: "Fit width", then "50%" … "300%". The current value is checked. A value typed off the list checks nothing.
- **Stepping:** zoom-out and zoom-in (and Ctrl − / Ctrl +) move to the next numeric preset below or above the current percentage. From fit width they step from its computed percentage. From 45% they go to 50%. Each IconButton is disabled at `min` / `max`.

## Reference

- **Built on:** the app's `IconButton`, a native `input` and `Menu` (dropdown-menu). There's no shadcn combobox: the list holds actions, not search results.
- **Markup:** a `div role="group" aria-label="Zoom"` holds the zoom-out IconButton ("Zoom out"), the field, and the zoom-in IconButton ("Zoom in"). The field is a `div` holding:
  * `input type="text" inputmode="decimal" aria-label="Zoom level"`, with `aria-valuetext` such as "75 percent";
  * the Menu trigger, an IconButton `chevron-down` labelled "Zoom presets", in the `control-xs` size.
- **Styles (tokens only):**
  * Field: width `zoom-field-w`, `min-height: control-sm`, `radius-md`, a `hairline` border that is transparent at rest.
  * Text: `text-label` `ink`, `tabular-nums`, centred in the space left of the chevron. Padding `0 space-1 0 space-2`.
  * Hover (inside `@media (hover:hover) and (pointer:fine)`): a `hover` fill.
  * Editing (input focused): `bg-well` fill, `line-strong` border, plus the solid 2px `accent` focus ring. The chevron keeps its place.
  * No shadow.
- **States:** rest, hover, editing, menu open (chevron `ink`, field `hover` fill), and disabled (`ink-subtle`, no hover).
- **Motion:** none on the field. The Menu uses its own motion. Zoom changes re-render instantly.
- **Keyboard:**
  * Tab order: zoom-out, the input, the chevron, zoom-in.
  * In the input: Enter applies, Esc restores; ↑ and ↓ step like the buttons.
  * Alt+↓ opens the presets.
