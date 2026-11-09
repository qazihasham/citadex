# FigureGrid

The Figure catalogue of one Source: every figure the Enrichment found, with its caption and page, so people can jump to it in the Source viewer.

- Provide `figures: { id, src, caption, page }[]`, `onOpen(page)`, and `state`: `ready` (default), `finding` or `empty`.
- `finding` shows six Skeleton tiles in the same grid and the line "Finding figures…". `empty` shows "No figures found in this Source." as `meta` text in `ink-muted`, with no EmptyState icon or action (there is nothing to do).
- Each figure is one button: the image, then its caption (two lines, then an ellipsis), then "Page 4" as meta. Clicking it calls `onOpen(page)`. The full caption is in the button's accessible name ("Figure on page 4: {caption}").
- Captions are the Source's own words, never AI descriptions (those are for retrieval only).
- Lives in the Source viewer's Figures tab (CIT-105).

## Reference

- **Built on:** `app/src/renderer/src/components/FigureGrid.tsx` (new); the app's Skeleton. No shadcn primitive.
- **Layout:** CSS grid, `repeat(auto-fill, minmax(var(--tile-min), 1fr))`, gap `space-3`.
- **Figure button:**
  * Flex column, gap `space-2`, padding `space-2`, `radius-lg`, no border, transparent.
  * Hover (inside `@media (hover:hover) and (pointer:fine)`) fills `hover`, using `--dur-press` with `--ease-standard`.
  * Press scales to .97 (`--dur-press`, `--ease-out`).
  * Focus: the `focus-ring` utility.
- **Image:**
  * `aspect-ratio: var(--thumb-aspect)` (4 / 3), `object-fit: contain`, on `surface-2`, `radius-md`, hairline `line`.
  * Lazy-loaded (`loading="lazy"`, `decoding="async"`) with `alt=""`, since the button is labelled.
- **Text:** caption is `text-meta` in `ink`, clamped to two lines. Page is `text-caption` in `ink-muted`.
- **Motion:** only the hover and press above; none under reduced motion except the colour change.
