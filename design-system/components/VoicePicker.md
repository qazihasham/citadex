# VoicePicker

Choose a Voice for a Host, hearing any Voice before choosing it. It looks like a Select when closed. When open, each Voice has its own preview button, so people can listen without choosing the Voice first. HostRow uses it for its Voice choice. (Added 2026-11-10, owner feedback on CIT-39. A Select can't be used here: its options can't hold a button.)

- Provide `label` ("Voice"), `voices` (`{id, name, description, usedBy?}`, where `usedBy` is the number of another Host using it), `value` + `onChange`, `previewingId` + `onTogglePreview(id)`, and `onClose`.
- **A Voice another Host uses stays choosable.** Its name is `ink-muted` (greyed) and its row ends in "used by Host 3". Choosing it calls `onChange` like any other Voice. The screen then swaps the two Hosts' Voices (the Line-up rule).
- **Each row's preview button** plays that Voice's preview in the screen's single audio player. The list stays open, and the chosen Voice doesn't change. Pressing it again stops the preview. Starting another row's preview switches to that one.
- **Closing the list stops any preview started from inside it.** This covers Esc, a click outside, choosing a Voice and Tab out. The screen does this in `onClose`.
- The trigger matches Select's exactly, so a HostRow's Voice and Role choices look the same.

## Reference

- **Built on:** shadcn Popover (Radix) holding a custom listbox. Copy the trigger's look from [Select](Select.md).
- **Markup:**
  - The trigger is a visible `<label>` above a `button` with `aria-haspopup="listbox"` and `aria-expanded`. It shows the chosen Voice's name and a `chevron-down` Icon.
  - The Popover content holds `div[role=listbox]`. It is labelled by the label, uses `aria-activedescendant`, and has one `div[role=option]` per Voice, with `aria-selected` on the chosen one.
  - Each option is a grid `body · end`:
    - The body has the name (`label` size, `ink`) and, on the same line after " · ", the description (`caption`, `ink-subtle`). Both are on one line, and the description truncates first.
    - The end has, in order: "used by Host N" (`caption`, `ink-subtle`) when `usedBy`, a `check` Icon when chosen, then the preview IconButton.
  - The preview IconButton is 28px with a 16px `play` or `stop` icon. Its `aria-label` is "Play preview of Theo" or "Stop preview of Theo".
- **Styles (tokens only):**
  - List: the same as Select's. That is `surface-3`, a `hairline` `line-strong` border, `radius-lg`, `shadow-pop` and padding `space-2`. It is at least as wide as the trigger and at most `menu-w`. Its height is capped to fit the viewport, and it scrolls with the standard thin scrollbar.
  - Option: `min-height: control-md` (40px), padding `0 space-1 0 space-3`, `radius-sm`, gap `space-2`.
  - Used Voice: the name is `ink-muted`. It is not disabled: no `aria-disabled`, and it keeps its pointer cursor.
- **States:**
  - The active option (keyboard or hover) gets a `hover` fill.
  - The chosen option shows the `check` Icon.
  - While a preview plays, its IconButton shows `stop` with `pressed` styling, and the description reads "Playing preview".
  - Hover styles go only inside `@media (hover:hover) and (pointer:fine)`.
  - Trigger focus and open states are as in Select.
- **Motion:**
  - The list opens like Select's: it fades in and scales from 0.97 at the trigger edge, 150ms `cx-ease-out`. It closes with no animation.
  - The play/stop swap is instant. The preview button keeps the 0.97 press scale.
  - With reduced motion, the list only fades.
- **Keyboard and ARIA:**
  - Enter, Space or ↓ on the trigger opens the list with the chosen Voice active.
  - ↑ and ↓ move the active option, and Home and End jump to the ends. Typing jumps to a name.
  - **Enter** chooses the active option and closes. **Space** toggles the active option's preview. **Esc** closes and returns focus to the trigger.
  - The row preview buttons are `tabindex="-1"`: the mouse uses them, and Space is the keyboard path. Tab closes the list.
  - A polite live region on the HostRow says "Swapped Voices with Host 2" after a swap.
