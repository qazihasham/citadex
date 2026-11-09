---
id: CIT-65
title: "M1 · Home: create, open, rename and browse Notebooks"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-55]
blocks: [CIT-67, CIT-68, CIT-69, CIT-71, CIT-91, CIT-100]
related: [CIT-113]
duplicate_of: null
created: 2026-11-08T22:16:42Z
started: 2026-11-09T02:40:01Z
completed: 2026-11-09T02:58:33Z
canceled: null
updated: 2026-11-09T10:52:39Z
---

# M1 · Home: create, open, rename and browse Notebooks

## What to build

The app opens on Home. The owner creates a Notebook ("New notebook", the one primary action), sees all Notebooks in a grid or a list (the choice is remembered), opens one into an empty Notebook screen with Back to Home, and renames it. This adds Notebooks to the database, the IPC bridge and the Home screen. Settings moves to the Home app bar.

## Acceptance criteria

- [ ] Notebooks table: id, title, Project (empty for now), created, last opened, last activity. Workspace module tests run against a real temporary database.
- [ ] Home shows the Notebooks section with NotebookCards (icon in `project-none`, title, Source count of 0, last opened) and a grid/list toggle that's remembered. With no Notebooks it shows an EmptyState.
- [ ] Open, rename and Back all work. Screen tests use a fake bridge, and `npm run check` passes.
- [ ] (Reviewer) Screenshots at 375, 900 and 1280px.

## Comments

### 2026-11-09T02:58:33Z · Muhammad Hasham Qazi

Review: passed after one fix round (gpt-6-luna, effort high).

What's in it:
- Workspace module with Notebooks as versioned migration 4
- validated IPC channels
- Home with a grid/list choice saved in settings
- an EmptyState
- create, rename and open
- an empty Notebook screen with Back

**Fix round 1**
1. At 375px the Grid/List control and New notebook covered the heading. Below 600px they now sit on their own row.
2. Removed the leftover dev "Setting check" line.

Checked in the running app at 1280, 900 and 375px: grid, list and opening a Notebook. Screenshots are in `C:\Citadex\spike-work\screens\home-*-cit65.png`.

`npm run check`: 41 files, 284 tests pass.
