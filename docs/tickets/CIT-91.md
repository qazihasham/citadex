---
id: CIT-91
title: "M1.5 · Library view: tab on Home, list, sort, search, Open"
status: Done
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-65, CIT-73, CIT-76, CIT-87, CIT-126, CIT-127]
blocks: [CIT-94, CIT-95, CIT-96, CIT-97]
related: []
duplicate_of: null
created: 2026-11-08T23:33:08Z
started: 2026-11-10T01:19:44Z
completed: 2026-11-10T01:35:09Z
canceled: null
updated: 2026-11-10T01:35:09Z
---

# M1.5 · Library view: tab on Home, list, sort, search, Open

## Goal

Home's app bar gets **Notebooks | Library** tabs. The Library view lists every Library Source, so the owner can find, sort, search, open and rename papers without opening a Notebook.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Where:**
  * `app/src/renderer/src/Home.tsx`. Its AppBar is at line 171 (`end` holds Trash and Settings).
  * The views live in `App.tsx`. Keep the Library view inside Home (a tab), not a new App view.
  * Remember the chosen tab under the localStorage key `home.tab`, with reads and writes in try/catch.
* **Components** (all from `components/index.ts`):
  * **Tabs** (CIT-126, `Tabs.md`) with `Notebooks` and `Library`, in the AppBar's `tabs` slot (`AppBar.md`).
  * **LibraryRow** (CIT-87, `LibraryRow.md`): title, file-type icon, "Used in N Notebooks" / "In no Notebook" and "Added Mar 18, 2026". There are no authors, year or tags yet. The ⋯ menu offers Open and Rename only for now.
  * **SearchField** ("Search your Library", title search).
  * **Select** for sort: "Date added" (default) or "Title".
  * **Chip** (CIT-87) "In no Notebook", a single toggle.
  * **EmptyState** for an empty Library: icon `book`, title "Your Library is empty", one sentence "Sources you add to a Notebook appear here.", and no action.
  * For no search results: "No Sources match." with a "Clear search" action.
  * **Dialog** with **TextField** for Rename, as the Notebook screen's Source rename does (`Notebook.tsx`, `sourceToRename`).
  * **SourceViewer** for Open: full screen with Back, fed by `library.viewerSource(id)`, as `Notebook.tsx` line 384 does.
* **Data:** `library.listLibrary({ sort, query, inNoNotebook })` (CIT-127) and `library.rename`.
  * Re-list when a Source's state changes (`library.onStateChange`).
  * Debounce the search by 150 ms.
* **Rows:** the list is a `div[role=grid]` labelled "Library Sources" holding the LibraryRows. Leave the tickboxes out until multi-select (CIT-101): pass no `checked`, and LibraryRow hides the tickbox when `onCheckedChange` is missing. Add that prop rule to LibraryRow if CIT-87 didn't.

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * the tabs switch views and the choice is remembered
  * sort, search (debounced) and the chip each call `listLibrary` with the right options
  * Open shows the Source viewer and Back returns to the Library
  * Rename calls `library.rename`
  * the empty Library and no-results states
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots at 375, 900 and 1280px with the golden-set Library.

## Out of scope

Authors, year and tags on rows (CIT-96, CIT-97). Multi-select (CIT-101). Delete from Library (CIT-95). Copy to Notebook (CIT-94).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T01:35:09Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`, one run, no fix rounds.

- **Built:** Home's AppBar has "Notebooks | Library" Tabs, remembered under `home.tab`. The Library view has:
  * search (150 ms debounce)
  * a Select for Date added or Title
  * an "In no Notebook" Chip
  * a `grid` of LibraryRows with Open and Rename in each ⋯ menu
  * the full-screen SourceViewer with "Back to Library"
  * the empty and no-results states

  It re-lists when a Source's state changes. SourceViewer gained an optional Back label.
- **Nits, not sent back:**
  * The Select's visible label reads "Sort Library".
  * The Chip sits slightly low next to the Select.
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 80 files, 747 tests passed.
  * Dev-app screenshots of the Library tab with the golden-set Library (11 Sources) at 1280, 900 and 375px. There's no sideways scroll at 375.
  * A first screenshot was blank because the running dev app had a preload from before CIT-127 (`listLibrary is not a function`). After a restart it works.
