# Tag

A neutral label for a person's own categories (Research, Coursework, Reading list). Tags are words people choose, so they never carry colour or a dot; colour is reserved for projects and tools.

- Provide the tag name as children. Pass `onRemove` for a tag the person can take off; it adds a 20px remove button labelled "Remove tag Research".
- `surface-3` pill, 24px tall, `caption` text in `ink-muted`. Keep names to two words; long names truncate.
- Use on list rows and in a notebook's header. Rows narrower than 480px hide their tags.

## TagSummary

The tags on a list row: the first two Tags, then a "+N" Tag for the rest. It's used by LibraryRow and by the Search your Library rows, so the pattern lives in one place.

- Props: `tags: string[]`. Renders nothing for an empty list.
- `flex min-w-0 max-w-(--popover-w) items-center gap-2`, hidden by `library-narrow:hidden`. The row puts it inside an `@container/library-row`, so it hides below 480px.
- Exported from `components/Tag.tsx` beside `Tag`.
