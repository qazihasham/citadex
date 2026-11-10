# NotebookCard

One notebook in the Home grid: its AppIcon, title and meta, with an options menu.

- Provide `title`, `meta` ("Mar 18, 2026 · 1 source"), `icon`, `color`, `href` and `onMenu`.
- Optional `tags: string[]` displays neutral Tags below the meta, wrapping with `space-2` gaps and `space-3` above the row. Omit the row when empty; long names truncate within the card. Tags are display-only and leave the card link clickable.
- `color` is the notebook's project colour, passed straight through (`color: project.color`), so every notebook in a project shares one hue; choose an `icon` that says what the notebook is about. Notebooks outside a project use `project-none`. Never give a notebook a tool hue.
- The whole card is the link; the options button sits above it, centred on the icon. Titles wrap to two lines, then truncate.
- Place cards in `Citadex.CardGrid`: as many 240px-minimum columns as fit, 12px apart, one column on phones.

## Reference

Built on: semantic `<article>` and cover `<a>` elements, `AppIcon`, and `IconButton`.
