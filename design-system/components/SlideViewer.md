# SlideViewer

Shows a slide deck Artifact page by page inside the app: the current page as large as fits, a strip of thumbnails, page navigation, clickable citation markers and "Why this figure?". It fills the centre of the deck view (`docs/GLOSSARY.md` › Artifact).

- Provide `pages` (each drawn by the Artifact scene renderer, with its citation markers and figure reason), `format` (`landscape` or `portrait`), `page` and `onPageChange`, and `onOpenCitation(citation)`.
- **The page** is drawn at the canvas size (1920×1080 or 1080×1920) and scaled to fit the area, never re-laid out, so it looks exactly like the export.
- **Citation markers** on the page are CitationChips placed over the rendered markers: hover or focus shows the passage card; click opens the Source at the passage, as in Chat.
- **"Why this figure?"**: a page with a Source figure shows a small ghost Button under the page, "Why this figure?", which opens a Popover with the one-line reason and the figure's credit. Pages without a figure show nothing in that slot, but the slot keeps its height so the controls don't jump.
- **Controls under the page**, centred: previous IconButton, the page readout "3 / 12" in a fixed-width slot, next IconButton. At the first and last page the button is disabled.
- **Thumbnail strip:** one thumbnail per page, the current one marked. Landscape decks show the strip as a column on the left of the page above `bp-panel-stack`, and as a row under the controls below it. Portrait decks always show it as a row under the controls.
- The viewer remembers the page per Artifact while the app is open.

## Reference

- **Built on:** the Artifact scene renderer (CIT-216) for pages and thumbnails; CitationChip, IconButton, Button, Popover (`ui/popover.tsx`) from the app's components. Previous and next use the `chevron-left` and `chevron-right` Icons.
- **Markup:** a `section` labelled "Slides: {title}". The page is a `figure` with `role="group"` and `aria-roledescription="slide"`, `aria-label="Slide 3 of 12: {slide title}"`; its text stays real text in the DOM so it can be read and selected. The strip is a `listbox` (`aria-label="Pages"`, `aria-orientation` matching its layout) of `option`s, each "Slide 3: {slide title}", `aria-selected` on the current one.
- **Styles (tokens only):**
  - Area: `bg` page, the page centred with `space-6` around it (`space-4` below `bp-compact`).
  - Page: `radius-lg`, clipped, a `hairline` `line` outline, `shadow-pop` off (pages are content, not floating). Scaled with `transform: scale()` from the canvas, `transform-origin: top left`, inside a box sized by the fitted aspect.
  - Thumbnails: `slide-thumb-w` wide, height from the aspect, `radius-sm`, `hairline` `line` outline; gap `space-2`; the vertical strip is `slide-strip-w` wide (thumbnail, `space-1` padding, scrollbar gutter) and scrolls only on its main axis; it scrolls on its own with the shared thin scrollbar and an edge fade. Current: a `ring-width` `accent` outline at `ring-offset`, plus `aria-selected`, so it reads without colour too (the outline is a shape). Hover (pointer devices only): outline `line-strong`.
  - Controls: IconButtons at `control-sm`; the readout in `meta`, `ink-muted`, `tabular-nums`, in a `zoom-field-w` slot; `space-2` gaps; `space-3` above the controls.
  - "Why this figure?": ghost Button at `control-sm`, `label` size. Popover: the Tooltip-family floating surface (`menu-surface`, `menu-line`, `shadow-pop`, `radius-lg`), width `popover-w`, padding `space-3`, reason in `body`, credit in `caption` `ink-subtle`, `float-edge` from the window.
- **States:** focus: the solid 2px `accent` ring on controls and on the focused thumbnail. Loading a page: a Skeleton at the page's fitted size until its fonts and images are ready. A page that fails to draw: "This slide couldn't be shown." in `caption` `ink-muted` centred in the page box.
- **Motion:** changing page swaps instantly. It is frequent and often keyboard-driven, so it has no slide or fade. The current thumbnail scrolls into view with `scroll-behavior: smooth` for pointer clicks and instantly for keys. The Popover opens like a Tooltip (fade and scale from 0.97 at its trigger, `dur-tooltip`, `ease-out`). Reduced motion: no smooth scrolling.
- **Keyboard and ARIA:** with focus anywhere in the viewer (not in a text field): ← / → or PageUp / PageDown move a page; Home and End go to the first and last. In the strip, arrow keys move focus and Enter or Space shows that page. Page changes update a polite live region: "Slide 4 of 12: {slide title}". CitationChips keep their own keyboard behaviour.
