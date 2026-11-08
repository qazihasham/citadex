# ListRow

One item in a dense list: a leading visual, a one-line title with meta, and trailing actions.

- Provide `title`, `meta`, `leading` (usually an AppIcon), `trailing` (IconButtons or Tags) and `href`. Wrap rows in `Citadex.List`.
- Use for the list view of notebooks and for search results. Rows are 72px tall and divided by `line` hairlines.
- A notebook's AppIcon carries its project colour; its Tags stay neutral.

## Reference

- **Built on:** Tailwind token classes; no shadcn primitive.
