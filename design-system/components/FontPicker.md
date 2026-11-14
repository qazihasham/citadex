# FontPicker

A field for choosing one font for an Artifact theme, from the fonts bundled with Citadex and the fonts installed in Windows, with search. Used only in Settings › Artifact themes (display font and body font).

- Provide `label` ("Display font", "Body font"), `value` (a family name), `onChange(family)`, `bundled` (family names Citadex ships) and `system` (family names from Windows, or `null` while loading or when not allowed).
- The trigger looks like a Select and shows the chosen family's name **set in that font**, so the choice is visible before opening.
- The open list has a SearchField at the top ("Search fonts") and two groups: **Bundled with Citadex** first, then **On this computer**. Each option's name is set in its own font. Typing filters both groups by family name; matches at the start of a word come first.
- A system font in a theme says "On this computer" under the trigger in `caption` `ink-subtle`, because another computer may not have it.
- If the chosen family is no longer installed, the trigger shows the name with a field error: "{Family} isn't installed on this computer. Videos and decks use {theme's original font} instead."
- While system fonts load, the second group shows two Skeleton rows; if they can't be read, it shows one line, "Fonts on this computer aren't available", and the bundled group still works.
- Nothing matches: "No fonts match "{query}"" with a ghost "Clear search" Button.

## Reference

- **Built on:** shadcn Popover (`ui/popover.tsx`) + Command (`ui/command.tsx`, cmdk) for the filtered list; the trigger reuses Select's trigger styles; SearchField, Skeleton, Button. System families come from Chromium's `window.queryLocalFonts()`, grouped by `family` (the main process grants the `local-fonts` permission to the app's own pages only).
- **Markup:** a visible `<label>` above the trigger (`field-label-gap`). Trigger: `button` with `aria-haspopup="listbox"`, `aria-expanded`; its text has `style.fontFamily` set to the family plus the theme's original font as fallback (a data value, not a style literal). Popover content: the SearchField, then a `listbox` with two `group`s, each with a `presentation` heading in the `overline` style.
- **Styles (tokens only):**
  - Trigger: Select's (`field-h`, `field-x`, `field-radius`, `bg-well`, `line-strong` border, `field` text, `chevron-down` on the right).
  - List: the Menu list style (`Menu.md` › List style): `menu-surface`, `menu-line`, `menu-row` rows, `menu-inset`, `menu` text size. Width: at least the trigger, at most `menu-w`; height at most the space to the window edge minus `float-edge`, scrolling with the shared thin scrollbar. The SearchField sits `menu-inset` from the list's edges with `space-2` below it; it stays put while the list scrolls.
  - Group headings: `overline`, `ink-subtle`, padding `space-2 menu-row-x` with `space-1` below.
  - Options: name at `menu` size in its own font, one line, ellipsis; the chosen one has the `check` Icon (`menu-icon`) on the right; highlight `menu-highlight`.
  - Note under the trigger: `caption`, `ink-subtle`, `space-1` above.
- **States:** focus on the trigger: a 1px `accent` border only (BRAND › Calm focus). Open: `accent` border. Disabled: `surface-3`, `ink-muted`. Error: TextField's field-error style (icon plus sentence).
- **Motion:** the list opens like Select's (fade and scale from 0.97 at the trigger edge, `dur-menu`, `ease-out`) and closes with no animation. Filtering swaps rows instantly. Reduced motion: fade only.
- **Performance:** a Windows machine can have hundreds of families. Render the list virtualised (only visible rows mount), and load each option's font face lazily as it scrolls into view, so opening stays instant.
- **Keyboard and ARIA:** Enter, Space or ↓ on the trigger opens the list with focus in the search box. Typing filters; ↓ and ↑ move through the options across both groups; Enter picks and closes; Esc closes and returns focus to the trigger. The search box has `aria-controls` pointing at the listbox and `aria-activedescendant` for the highlighted option. The result count is announced politely after typing stops ("12 fonts").
