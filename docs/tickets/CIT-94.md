---
id: CIT-94
title: "M1.5 · Copy to Notebook and Move to Notebook (with add-to-Library-first)"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-72, CIT-75, CIT-91]
blocks: [CIT-101]
related: []
duplicate_of: null
created: 2026-11-08T23:33:52Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:52Z
---

# M1.5 · Copy to Notebook and Move to Notebook (with add-to-Library-first)

## What to build

* **Copy to Notebook…** lets you pick one or more Notebooks. It's in a Notebook's SourceRow menu and in a LibraryRow's menu.
* **Move to Notebook…** is in a Notebook's SourceRow menu. It copies to one Notebook, then removes the Source from this one.
* A copied or moved Source starts ticked in every selection of the destination Notebook.
* **Notebook-only Sources:** Copy and Move stay visible and clickable. Clicking either opens a Dialog: "Add to your Library first? A Source outside the Library can only be in one Notebook." Choosing "Add and copy" or "Add and move" adds the Source to the Library, using M1's Add to Library, then finishes the action. Cancel changes nothing.

## Acceptance criteria

- [ ] Library module tests against a real temporary database:
  * Copy to several Notebooks (no duplication, ticks set in the destination).
  * Move.
  * The add-first path for a Notebook-only Source, which ends as an ordinary Source in both Notebooks.
  * Cancel leaves everything unchanged.
- [ ] Screen tests: the Notebook picker, both menus, the add-first Dialog. `npm run check` passes.

## Comments

None.
