# LibraryRow

One Library Source in the Library view: what it is, who wrote it, how it's labelled and where it's used, with a tickbox for multi-select and a ⋯ menu.

- Provide `title`, `icon` (as SourceRow: `doc`, `slides`, `spreadsheet`), `authors` (already shortened by the caller: "Ng, Patel et al."), `year`, `tags: string[]`, `notebookCount`, `added` (a date), `checked` and `onCheckedChange`, `actions` (a ⋯ Menu: Open, Rename, Bibliographic details, Tags, Copy to Notebook…, Delete from Library) and `onOpen`.
- Optional `yourNote` marks a Source made from a Note: the `note` Icon right after the title, with the Tooltip and accessible label "Your note".
- Optional `badge`: "Possible duplicate" (`warning`) or "Enriching" (`neutral`). There is at most one, and it starts the meta line.
- Optional `onCompareDuplicate`: when `badge="Possible duplicate"`, wrap the Badge in a button labelled "Compare possible duplicate". Enter, Space or a click invokes this callback without opening or ticking the Source. The button uses the existing `rounded-pill` and `focus-visible:focus-ring` token classes; it follows the title in the Tab order.
- **Line 1:** the title (truncates), then the Your-note mark.
- **Line 2 (meta):** the Badge, then the parts that are known, joined with " · ": authors, year, "Used in 3 Notebooks" ("In no Notebook" when 0, "Used in 1 Notebook"), and "Added Mar 18, 2026".
- **Tags:** as Tag components in the row's end slot, before the ⋯. At most two show, then "+3" as a Tag. Rows narrower than 480px hide the tags, as the Tag spec says.
- Without `onCheckedChange`, the row has no tickbox and its grid starts at the icon. The Library view adds the tickbox with multi-select.
- `onCheckedChange(checked, shiftKey)` includes whether Shift was held, so the Library view can apply range selection in its current filtered order.
- Clicking the row (outside the tickbox and the ⋯) calls `onOpen`. The tickbox only ticks.
- A ticked row has the `selected` fill, so the selection is visible beyond the tickbox alone.

## Reference

- **Built on:** `app/src/renderer/src/components/LibraryRow.tsx` (new), laid out like ListRow's default variant. It uses the app's Checkbox, Icon, Tag, Badge, Tooltip and Menu.
- **Markup:** `div[role=row]` inside the Library list's `div[role=grid]` (the Library view owns the grid). Its cells, as a grid `check · icon · body · end`:
  * the tickbox, with accessible name "Select {title}"
  * the file-type Icon in `ink-muted`
  * the body: the title as a `button` that opens the Source, then the meta `p`
  * the end: the Tags, then the ⋯ IconButton labelled "Options for {title}"
- **Styles (tokens only):**
  * The row is `min-height: control-xl` (52px) when it has no meta, otherwise the ListRow 72px rhythm, with padding `space-2 space-3`, gap `space-3`, and `hairline` `line` dividers between rows.
  * The title is `text-label` in `ink`; the meta is `text-meta` in `ink-muted`.
  * Ticked: a `selected` fill. Hover (inside `@media (hover:hover) and (pointer:fine)`): a `hover` fill.
- **States:**
  * default, hover, ticked, focus-within (the row shows `focus-ring` on the focused control only)
  * long title
  * no authors or year (meta skips them)
  * many tags
  * Badge
  * Your note
- **Motion:** fill changes `--dur-press` `--ease-standard`. No row enter or exit animation; the list is high-frequency.
- **Keyboard:** Tab moves through each row's tickbox, title button and ⋯. Space on the tickbox ticks; Enter on the title opens. Shift-click range selection belongs to the Library view (CIT-101), not the row.
