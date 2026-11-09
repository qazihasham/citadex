---
id: CIT-69
title: "M1 · Trash: delete Notebooks to Trash, restore, delete forever, empty, 30-day purge"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-65]
blocks: [CIT-75, CIT-84, CIT-93, CIT-95]
related: []
duplicate_of: null
created: 2026-11-08T22:17:13Z
started: 2026-11-09T03:43:13Z
completed: 2026-11-09T03:59:24Z
canceled: null
updated: 2026-11-09T03:59:24Z
---

# M1 · Trash: delete Notebooks to Trash, restore, delete forever, empty, 30-day purge

## What to build

Deleting a Notebook sends it to Trash. A Trash screen, opened from Home's app bar, lists deleted items with their deletion date, each with Restore or Delete forever, plus "Empty Trash". Items older than 30 days are purged when the app starts. The Trash model is generic, so Chats and Artifacts plug in later. Restoring a child restores its trashed parent Notebook too. Purging never touches the owner's own files on disk (Notebook-only Sources).

## Acceptance criteria

- [ ] A deleted-at time on trashable rows. Workspace tests cover delete, restore, the parent restore rule (with a stub child type), delete forever, empty and purge after 30 days.
- [ ] Trashed Notebooks disappear from Home and Recent. The Trash screen works as described, screen tests pass, and so does `npm run check`.

## Comments

### 2026-11-09T03:59:23Z · Muhammad Hasham Qazi

Review: passed after one fix round (gpt-6-luna, effort high).

**What it does:** a generic Trash model with tests for restore-with-parent (using a stub child), delete forever, empty, and the 30-day purge at startup with an injected clock. Trashed Notebooks are hidden from Home, Recent and Project pages.

**Fix round 1**
1. The back arrow sat at the far right of the app bar. It now uses the header pattern of the other screens.
2. The screen was a wall of filled danger buttons. Empty Trash is now secondary, and each row has Restore plus a ⋯ menu with Delete forever. Filled danger appears only in the confirmation dialogs.
3. At 375px the titles were truncated.

Checked in the running app at 1280 and 375px. Screenshots: `C:\Citadex\spike-work\screens\trash-*-cit69.png`.

`npm run check`: 43 files, 303 tests pass.
