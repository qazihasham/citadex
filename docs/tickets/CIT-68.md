---
id: CIT-68
title: "M1 · Recent Notebooks row from Notebook activity"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-65]
blocks: []
related: []
duplicate_of: null
created: 2026-11-08T22:17:12Z
started: 2026-11-09T03:33:21Z
completed: 2026-11-09T03:43:12Z
canceled: null
updated: 2026-11-09T03:43:12Z
---

# M1 · Recent Notebooks row from Notebook activity

## What to build

A Recent Notebooks row on Home, below Projects and above all Notebooks. It shows up to 6 Notebooks with the latest activity, newest first (glossary: Recent Notebooks).

## Acceptance criteria

- [ ] Activity updates a Notebook's last-activity time when it's created, renamed or edited. Later tickets record a Source added or an Artifact made through the same Workspace call. Just opening a Notebook doesn't count.
- [ ] Workspace tests cover ordering, the limit of 6, and that opening doesn't count. Screen tests cover the row, and `npm run check` passes.

## Comments

### 2026-11-09T03:43:12Z · Muhammad Hasham Qazi

Review: passed on the first try (gpt-6-luna, effort high).

- `recordActivity` is one Workspace call, used by create, rename and move-to-Project.
- `recentNotebooks()` returns the newest 6 and excludes trashed Notebooks.
- Opening a Notebook doesn't count as activity.
- Checked in the running app: renaming a Notebook moved it to the front of Recent.

Screenshots: `C:\Citadex\spike-work\screens\recent-*-cit68.png`.

`npm run check`: 42 files, 296 tests pass.
