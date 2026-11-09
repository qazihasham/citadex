# SearchField

A pill-shaped search input with a leading glyph, for filtering what is on the page.

- Provide `label` (also the placeholder) and `value`/`onChange`.
- Native input props, including `autoFocus`, pass through to the search input.
- Filter as people type; show an EmptyState with a "Clear search" action when nothing matches.
- For searching the web for new sources, use ResearchBox instead.

- **Built on:** semantic `<label>` and `<input type="search">` elements with shared `Icon` (`app/src/renderer/src/components/SearchField.tsx`).
