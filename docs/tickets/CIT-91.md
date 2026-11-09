---
id: CIT-91
title: "M1.5 · Library view: tab on Home, list, sort, search, Open"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-65, CIT-73, CIT-76, CIT-87, CIT-126]
blocks: [CIT-94, CIT-95, CIT-96, CIT-97]
related: []
duplicate_of: null
created: 2026-11-08T23:33:08Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:08Z
---

# M1.5 · Library view: tab on Home, list, sort, search, Open

## What to build

Home's app bar gets **Notebooks | Library** tabs. The Library view lists every Library Source as LibraryRows, never Notebook-only ones. Each row shows:

* the Source title;
* "Used in N Notebooks";
* the date added.

Authors, year and tags appear here once their tickets land.

You can:

* sort by title or date added;
* search by title;
* show an "In no Notebook" filter chip;
* open a Source from its ⋯ menu, which shows the Source viewer full-screen with Back;
* rename a Source from its ⋯ menu.

There's also an EmptyState for an empty Library.

## Acceptance criteria

- [ ] Library module: a listing with sort, title search and the "In no Notebook" filter, tested against a real temporary database (Notebook-only Sources never listed).
- [ ] Screen tests: tabs, sort, search, chip, Open and Back, Rename, empty state. `npm run check` passes.
- [ ] (Reviewer) Screenshots at 375, 900 and 1280px with a 30-Source Library.

## Comments

None.
