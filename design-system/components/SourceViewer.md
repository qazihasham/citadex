# SourceViewer

Shows one Source in the Notebook's centre view, opened at a page with a passage marked, so people can check a citation against the original.

- Provide `title`, `kind` (`pdf` or `text`), `onBack`, and optionally `page` and `quote` to open at.
  - `pdf`: provide `file` (a URL from the app's own protocol). Pages render as the original PDF.
  - `text` (DOCX, PPTX, XLSX): provide `blocks`, each `{ location, text }`, where `location` is "Page 3", "Slide 3" or "Sheet Results". Blocks are grouped under their location as headings.
- With a `quote`, the viewer scrolls so the marked passage sits a third of the way down the view, and marks it with the `passage` highlight. Only one passage is marked at a time.
- Quote matching ignores differences in whitespace and line-break hyphens (pdfium writes U+FFFE at every line-break hyphen; see `fixtures/golden/README.md`). The match is found in the page's text, then mapped back to what's on screen.
- If the quote can't be found on that page, the viewer still opens at the page and shows an Alert above it: "Couldn't mark the passage on this page. The citation's quote is shown below." with the quote, so people can still check it.
- Header: Back (`arrow-left`, "Back to chat"), the title (one line, ellipsis), then the page control for PDFs ("Page 5 of 18" with `chevron-up` and `chevron-down` IconButtons) and zoom as a [ZoomField](ZoomField.md) (zoom-out, the fixed-width editable percentage with its presets Menu, zoom-in).
- PDFs get two Tabs under the header: "Pages" (the default, the page view above) and "Figures" (the Source's [FigureGrid](FigureGrid.md)). Clicking a figure switches to Pages and scrolls to its page. Text views (DOCX, PPTX, XLSX, Notes) have no tabs.
- Opens at fit width. 100% is the page at its real size (1 PDF point = 96/72 CSS px, as browsers' PDF viewers do); fit width shows the percentage it works out to. Typed zoom 25–400%; presets and steps: Fit width, 50, 75, 100, 125, 150, 200, 300%.

## Reference

- **Built on:** `pdfjs-dist@6.4.299` (Apache-2.0) for PDF pages and their text layer, with its worker bundled locally (no CDN); `app/src/renderer/src/components/SourceViewer.tsx`. Text view, header and states use the app's IconButton, Button, Alert and Skeleton.
- **Markup:** `section` with `aria-label="{title}"` and the named `source-viewer` inline-size container. Header: a Back + title row, followed by the PDF toolbar (`role="toolbar"`, `aria-label="Source viewer"`), with page navigation and zoom in separate groups. PDF body: a scrolling column of page `div`s, each with a `canvas` and a pdf.js text layer above it for selection and marking. Text body: `h3` per location, `p` per block. The marked passage is a `mark` element (text view) or one or more absolutely placed `mark` boxes over the text layer (PDF).
- **Styles (tokens only):**
  - The view fills the centre column on `bg`. Header uses `surface-1`, a `line` hairline below and horizontal inset `space-4`; it stays put while pages scroll and never shrinks. Below the `source-viewer-wide` container threshold (40rem, about 640px), Back + the truncating title occupy the first row and the PDF page navigation + zoom occupy the second. Each row is at least 56px (`panel-header`); the toolbar has `space-2` bottom inset and its groups may wrap on very narrow views to avoid sideways scroll. At or above the threshold, the header is one row, the title takes the remaining space and the toolbar does not shrink. Text views retain one Back + title row. Use `@container/source-viewer` and the token-backed `@source-viewer-wide/source-viewer` variants, not viewport breakpoints.
  - PDF pages: centred, `space-4` apart, white as rendered by pdf.js (the paper is the Source's own), `radius-sm`, 1px `line` border. Page width follows zoom; at fit-width it's the column minus `space-6` on each side.
  - Text view: the column stops at `measure`; location headings use `panel-title` in `ink`, `space-8` above, `space-3` below; blocks `body-lg` in `ink`, `space-4` apart.
  - Marked passage: `passage` background. PDF: `mix-blend-mode: multiply` so the page's text stays crisp, plus a 2px `accent` bar in the left margin beside the marked lines. Text view: `radius-xs`, padding `0 space-1`, with a 2px `accent` underline.
  - Loading: Skeleton pages at A4 ratio; never a full-view spinner.
- **States:**
  - Focus: the solid 2px `accent` ring on every toolbar control; the page scroller is focusable (`tabindex="0"`) with the same ring.
  - Page buttons are disabled at the first and last page (`surface-3`, no press).
  - Missing file: the viewer doesn't open; the screen shows the "Can't find…" Toast (Notebook-only Sources). Unreadable file: an Alert in place of the pages saying the file couldn't be read.
- **Motion:** opening at a passage jumps straight there (no smooth scroll on open). The page buttons scroll smoothly between pages unless reduced motion is on. The `passage` mark appears with a single 400ms fade from 0 to full; nothing pulses.
- **Keyboard and ARIA:** Tab order: Back, page controls, zoom, the page scroller. In the scroller, PageUp and PageDown move one page, Home and End go to the first and last, Ctrl + and Ctrl − zoom. Esc goes Back. The page control's text is a polite live region. The PDF text layer keeps the text selectable and readable by screen readers; the `mark` gets `aria-label="Cited passage"`.
- **Offline:** pdf.js loads no fonts, CMaps or workers from the network. Any CMaps or standard fonts it needs ship with the app.
