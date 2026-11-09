---
id: CIT-67
title: "M1 · Projects: create with a colour, rename, recolour, open, move Notebooks, delete with a choice"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-56, CIT-65]
blocks: []
related: []
duplicate_of: null
created: 2026-11-08T22:16:44Z
started: 2026-11-09T03:16:24Z
completed: 2026-11-09T03:33:20Z
canceled: null
updated: 2026-11-09T03:33:20Z
---

# M1 · Projects: create with a colour, rename, recolour, open, move Notebooks, delete with a choice

## What to build

Home gains a Projects row of ProjectCards, each with its Notebook count, which opens a Project page. Each part:

* **New project:** a name, plus the ColorPicker circle, which starts at the next unused Project colour.
* **⋯ menu:** rename and change colour.
* **Notebook ⋯ menu:** "Move to project…", which also offers "No project".
* **Deleting a Project:** a confirmation asks whether to delete its Notebooks too (to Trash) or just ungroup them.
* **Colours:** Notebook icons use their Project's colour; Notebooks with no Project use `project-none`.

## Acceptance criteria

- [ ] Projects table: name and colour token. Workspace tests cover next-unused colour, moving, and both delete choices.
- [ ] Screens work as described. Screen tests cover the colour picker and the delete choice, and `npm run check` passes.
- [ ] (Reviewer) Screenshots at 375, 900 and 1280px.

## Blocked by

The Home Notebooks ticket (set as a native edge once it exists) and ColorPicker.

## Comments

### 2026-11-09T03:33:19Z · Muhammad Hasham Qazi

Review: passed after one fix round (gpt-6-luna, effort high).

**What it adds**
- Projects table (migration 5). It rebuilds `notebooks` with an FK and `deleted_at`.
- Next unused colour (Ruby, then Copper).
- Moving Notebooks between Projects, and both delete choices, all tested.

**Checked in the running app**
- ProjectCards show the Notebook count.
- The Project page lists its Notebooks.
- Notebook icons take their Project's hue; Notebooks without a Project use `project-none`.
- The ColorPicker is preselected in the New project dialog.

**Fix round 1**
1. The "Projects" heading was plain text.
2. List rows had no icon, so the Project colour was invisible.
3. The Project page's back button didn't match the Notebook screen.
4. The dialog's name field was narrow.

Screenshots: `C:\Citadex\spike-work\screens\project*-cit67.png`.

`npm run check`: 41 files, 292 tests pass.
