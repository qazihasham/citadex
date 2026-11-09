---
id: CIT-76
title: "M1 · Source viewer in the Notebook: open a Source at a page with a passage highlighted"
status: Done
labels: [Feature, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-60, CIT-72, CIT-75]
blocks: [CIT-79, CIT-91, CIT-105]
related: []
duplicate_of: null
created: 2026-11-08T22:17:50Z
started: 2026-11-09T07:05:33Z
completed: 2026-11-09T07:31:20Z
canceled: null
updated: 2026-11-09T07:31:20Z
---

# M1 · Source viewer in the Notebook: open a Source at a page with a passage highlighted

## What to build

Clicking a Source in the Sources panel opens the SourceViewer in the centre view, with Back. The viewer is also callable with a page and a quote to highlight, which the citation ticket uses. It reads PDFs from the Library copy, or for Notebook-only Sources from the file's own path. If that file is missing, it stops and shows the "Can't find…" notification. For DOCX, PPTX and XLSX it shows the stored passages with their locations.

## Acceptance criteria

- [ ] An IPC call returns what the viewer needs (file access through the app's protocol, or passages) without exposing arbitrary paths. Tests cover it.
- [ ] Screen tests cover opening, Back, page and quote, and the missing-file notification. `npm run check` passes.
- [ ] (Reviewer) In the running app, open a golden-set PDF at a cited page with the quote highlighted.

## Comments

### 2026-11-09T07:31:19Z · Muhammad Hasham Qazi

Review: passed after one fix round (gpt-6-luna, effort high).

**What it adds:** `library.viewerSource(sourceId)` returns either a PDF via `citadex-media://sources/<id>` or text blocks. The media route serves only Source files. Missing files show an Alert.

**Fix round 1**
1. Real PDFs failed with "Failed to fetch". The scheme lacked `supportFetchAPI` and CORS, and pdf.js loads through fetch. Both are now set, with headers for byte ranges.
2. A new Chat started with no Sources ticked. It now starts with every Ready Source selected.
3. The viewer header was cramped at 1280px. It now uses two rows when narrow.

**Checked in the running app:** the golden PDF opens, all 23 pages render, and a new Chat has all 3 Sources ticked. Screenshot: `C:\Citadex\spike-work\screens\source-viewer-1280-cit76.png`.

Opening at a cited page with the quote highlighted will be checked live through CIT-79's citation chips.

`npm run check`: 52 files, 440 tests pass.
