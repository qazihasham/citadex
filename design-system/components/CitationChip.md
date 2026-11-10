# CitationChip

A small numbered marker after a factual unit that says where it comes from. Hovering or focusing it shows the quote; clicking it opens the Source at the passage.

- Provide `n` (the number shown), `quote`, `sourceTitle`, `page` (page, slide or sheet label, such as "p. 5", "Slide 3", "Sheet Results") and `onOpen`.
- An optional `figureId` identifies a cited figure; its preview image is served from `citadex-media://figures/<figureId>`.
- Numbers restart at 1 in each answer or transcript and follow first use: the same passage cited twice keeps its first number.
- `stale`: the Source has changed or been deleted since the answer was written. The card shows the stored quote with the line "This Source has changed since. Showing the saved quote." and clicking still opens what can be opened (GROUNDING.md, point 10).
- `yourNote`: the cited Source is one of the owner's own Notes, turned into a Source. The hover card starts with the `note` Icon and "Your note · {title}" in place of the plain Source title, and the chip's accessible name ends with ", your note". The chip itself looks the same (no colour), so a note never reads as stronger or weaker evidence by colour alone.
- Several chips after one unit sit in a row with a 4px gap and wrap with the text.

## Reference

- **Built on:** shadcn Hover Card (`hover-card`, Radix HoverCard) for the preview; the chip itself is a `button`.
- **Markup:** `button` with `aria-label="Citation {n}: {sourceTitle}, {page}"` and `aria-describedby` pointing at the card when open. Card: Source title (one line, ellipsis) · page label in `ink-subtle` · the quote in a `blockquote` · a hint "Click to open the Source" in `caption`.
- **Styles (tokens only):**
  - Chip: inline, `min-width: 20px`, height 20px, padding `0 space-1`, `radius-sm`, `surface-3` fill, `ink-muted` text at `badge` size (0.6875rem, 600), tabular numerals, `vertical-align: 0.125em` so it sits on the text line. Its hit area grows to 24px with a transparent outline so it stays clickable.
  - Card: `surface-3`, 1px `line-strong` border, `radius-lg`, `shadow-pop`, padding `space-4`, width 320px (max `calc(100vw - space-8)`). Title `label` size in `ink`; quote `body` size (0.9375rem, 1.5) in `ink`, with a 2px `accent` bar on its left and `space-3` padding; at most 8 lines, then fades out under the hint.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): chip fill `surface-4`, text `ink`.
  - Open (card showing): chip `selected` fill with `selected-line` border, text `ink-on-selected`.
  - Focus: the solid 2px `accent` ring 2px outside the chip.
  - Stale: chip text keeps its number; the card adds the stale line in `ink-muted` with an `alert-triangle` Icon above the quote.
- Figure: when `figureId` is set, show the figure above the quote at full card width on `surface-2`, capped at `figure-preview-max-h`, with `object-fit: contain`, `radius-md`, and empty alt text. The card description also includes "Figure on page N". Reserve the preview height with a Skeleton while loading. If loading fails, hide the image area and keep the quote.
- **Motion:** the card opens after 300ms hover (instantly after another card has just closed, within 300ms), fades and scales from 0.97 at its trigger edge in 150ms `cx-ease-out`, and closes with no animation. Keyboard focus opens it at once. Reduced motion: fade only.
- **Keyboard and ARIA:** Tab reaches each chip in reading order. Focus shows the card; Enter or Space calls `onOpen`; Esc closes the card and keeps focus on the chip.
