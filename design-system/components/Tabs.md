# Tabs

Top-level filters for a page: All, My notebooks, Discover, Collections.

- Provide `items` (`{value, label, icon?}`), `label`, and `value`/`onChange` or `defaultValue`.
- Name tabs for their contents. Keep the active one visible; never hide it in overflow.
- Switching tabs never animates the content; it swaps instantly.

## Reference

- **Built on:** `app/src/renderer/src/components/Tabs.tsx` (new). Plain buttons in a `nav`, as in `reference/citadex.js.md` `Tabs` (line 178), with styles from `.cx-tabs` and `.cx-tab` in `reference/citadex.css.md` (lines 203–207, 566 and 579). No Radix Tabs, because these switch views rather than panels in place.
- **Markup:** a `nav` with `aria-label={label}` holding one `button` per item, with `aria-pressed` on the active one and an optional 16px Icon before the label.
- **Styles (tokens only):**
  * Row: flex, `gap-1`, scrolls sideways with a hidden scrollbar. It fades out over the last `space-6` with a mask and has `space-6` right padding.
  * Tab: `min-height: control-md` (`touch-target` on coarse pointers), padding `0 space-4`, `radius-pill`, `text-label` weight 500, `ink-muted`, no wrap.
  * Active: `surface-3` fill, `ink`.
  * Hover, inside `@media (hover:hover) and (pointer:fine)`: `hover` fill and `ink`.
  * Focus: the `focus-ring` utility.
- **Motion:** colour and fill change over `--dur-press` `--ease-standard`. Press scales to .97. Content swaps instantly.
- **Keyboard:** Tab reaches each tab. Enter or Space activates it.
