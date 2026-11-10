# ListRow

One item in a dense list: a leading visual, a one-line title with meta, and trailing actions.

- Provide `title`, `meta`, `leading` (usually an AppIcon), `trailing` (IconButtons or Tags) and `href`. Wrap rows in `Citadex.List`.
- Use for the list view of notebooks and for search results. Rows are 72px tall and divided by `line` hairlines.
- A notebook's AppIcon carries its project colour; its Tags stay neutral.
- **Compact variant** (`density="compact"`): a navigation list such as the Chats in a Notebook, where people scan many short titles. One line, no leading visual, no meta, no hairlines; the title truncates. Use it wherever a list may hold dozens of items that are picked by name.

## Reference

- **Built on:** Tailwind token classes; no shadcn primitive.
- **Default styles (tokens only):** title in `label` at weight 500 in `ink`; meta in `meta` in `ink-subtle`, `space-1` below the title (owner, 2026-11-11), so a title and its description read as two lines, not one block.
- **Compact styles (tokens only):** `min-height: control-sm` (36px); padding `0 space-1 0 space-3`; `radius-md`; gap `space-2` between title and trailing; rows flush, no dividers. Title `label` size at weight 400 in `ink-muted`; the current row is `ink` at weight 500 on a `surface-2` fill. Hover (inside `@media (hover:hover) and (pointer:fine)`): `hover` fill and `ink` text, `--dur-press` with `--ease-standard`. Inside a Panel the rows extend `space-3` past the content edge, like SourceRow, so the text stays on the 16px line.
- **Compact trailing:** the ⋯ IconButton is 28px with a 16px icon. On pointer devices it shows only on row hover, `:focus-within` and the current row (opacity, no layout shift: the slot is always reserved); on touch it always shows.
- **Compact ARIA:** the list is a `nav` landmark labelled by the section ("Chats"); the current row's button has `aria-current="page"`.
