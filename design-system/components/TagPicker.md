# TagPicker

A small popover for applying the person's own tags to a Source or a Notebook. Type to filter, tick existing tags, press Enter to create a new one.

- Provide `tags: string[]` (all existing tags), `value: string[]` (ticked), `onChange(next)`, `onCreate(name)` and the trigger (`children`, usually a Button "Tags" or an IconButton).
- Optional `mixed: string[]` contains tags applied to some of the selected Sources. These options expose `aria-checked="mixed"` and show a dash; ticking one adds it to `value`, applying it to all selected Sources. Fully ticked and unticked options expose `aria-checked="true"` and `"false"` respectively.
- **Top:** a text field, "Find or create a tag". **Below:** the matching tags, each with a tickbox, sorted A–Z with ticked ones first.
- When the typed text matches no tag exactly, the last option reads "Create “{text}”". Enter on it, or Enter while it's the only match, calls `onCreate` and ticks the new tag.
- Ticking calls `onChange` at once. There is no Save button, and the popover stays open for more ticks.
- Tags are the person's words: no colours or dots. Names are trimmed, matching ignores case, and duplicates aren't created.
- An empty list reads "No tags yet. Type to create one."

## Reference

- **Built on:** shadcn Popover (Radix), like VoicePicker, with the app's TextField (in its compact size) and Checkbox inside a custom listbox. Copy the list's look from [VoicePicker](VoicePicker.md) and [Select](Select.md).
- **Markup:**
  * The input is `role=combobox`, with `aria-controls` pointing to the `div[role=listbox][aria-multiselectable=true]` and `aria-activedescendant`.
  * Options are `div[role=option]` with `aria-selected`, each a grid `tickbox · name`. The tickbox is presentational (`aria-hidden`), because the option carries the state.
  * The create option has a `plus` Icon in place of the tickbox.
- **Styles (tokens only):**
  * The popover is `surface-3`, `hairline` `line-strong`, `radius-lg`, `shadow-pop`, padding `space-2`, width `popover-w`.
  * The list caps its height to the viewport and uses the thin scrollbar.
  * Options are `min-height: control-sm`, padding `0 space-3`, `radius-sm`, gap `space-2`, with the name in `text-label` `ink`. The active option gets a `hover` fill.
- **Motion:** opens like Select (fade and scale from 0.97 at the trigger edge, 150ms `--ease-out`); closes instantly; only fades under reduced motion.
- **Keyboard:**
  * Focus starts in the input. ↑ and ↓ move the active option, and Home and End jump to the ends.
  * Space ticks the active option (when the input is empty or the caret is at the end of the text). Enter ticks it, or creates when the create option is active.
  * Esc closes and returns focus to the trigger. Tab closes.
  * A polite live region says "Tagged Research" or "Removed Research".
