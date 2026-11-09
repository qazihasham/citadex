---
id: CIT-60
title: "DS · SourceViewer"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-76]
related: []
duplicate_of: null
created: 2026-11-08T22:16:16Z
started: 2026-11-09T00:59:10Z
completed: 2026-11-09T01:24:45Z
canceled: null
updated: 2026-11-09T01:24:45Z
---

# DS · SourceViewer

## What to build

* **For PDFs:** a viewer that renders pages with pdf.js (Apache-2.0), scrolls to a given page, and highlights a given quote.
* **For DOCX, PPTX and XLSX:** a text view of the extracted blocks, with page, slide or sheet headings, highlighting the quote.

Quote matching tolerates whitespace and line-break hyphens (pdfium writes U+FFFE; see `fixtures/golden/README.md`). Claude writes the spec first.

## Acceptance criteria

- [ ] Matches the spec. In the gallery, it opens `fixtures/golden/sensors-24-05045.pdf` at a page with a golden-set quote highlighted, and shows a text-view example.
- [ ] Tests cover quote matching across line-break hyphens and whitespace, plus the text view. `npm run check` passes.
- [ ] pdf.js is pinned and runs offline (no worker or CDN fetch), with the CSP updated only as needed.

## Comments

### 2026-11-09T01:24:44Z · Muhammad Hasham Qazi

Review: passed after one fix round (gpt-6-luna, effort high).

**Fix round 1:**
1. PDF page canvases were never sized, so pages rendered blank in the live app.
2. The production CSP placeholder had been hard-coded away. It is now dev `'self' citadex-media:` and prod `citadex-media:`, plus `worker-src 'self' blob:`.
3. The golden PDF had been copied into the app and shipped in the production build. Gallery now loads only in dev, and the build output contains 0 PDFs.

**Checks:**
- In the live app, sensors-24-05045 opens at page 1 with the golden quote highlighted, and the text view works.
- pdfjs-dist is pinned at 6.4.299 with the worker bundled, so it runs offline.
- Codex also added Alert and Skeleton from their existing specs for the viewer's states.
- `npm run check`: 33 files, 168 tests pass.
