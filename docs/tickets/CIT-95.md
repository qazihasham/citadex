---
id: CIT-95
title: "M1.5 · Delete from Library, Sources in Trash, and the no-Notebook pop-up"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-69, CIT-91]
blocks: [CIT-101, CIT-107]
related: []
duplicate_of: null
created: 2026-11-08T23:33:53Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:53Z
---

# M1.5 · Delete from Library, Sources in Trash, and the no-Notebook pop-up

## What to build

**Delete from Library** is in a Notebook's SourceRow menu (beside Remove from Notebook) and in a LibraryRow's menu.

It opens one Dialog:

* **Title:** "Delete '<title>' from your Library?"
* **Body:** "It's used in N Notebooks and will be removed from them. You can restore it from Trash for 30 days."
* **The list:** the Notebook names in small, muted text, up to five, then "and N more".
* **Buttons:** a danger "Delete from Library" and Cancel.

**Trash:**

* Deleted Sources show in Trash.
* Restoring one re-links it to every Notebook that still exists, with its ticks as before.
* The 30-day purge deletes only the Library copy on D:.
* Old answers keep their stored quotes.

**Notebook-only Sources:** Remove from Notebook sends them to Trash too, and they're restorable. Their file is never touched. Delete from Library isn't offered for them.

**The no-Notebook pop-up:** after Remove from Notebook or Move leaves a Library Source in no Notebook, a Dialog says "This Source isn't in any Notebook now". It offers "Keep in Library" (primary) and "Move to Trash", with "Don't ask again", tied to a Settings switch "Ask about Sources left in no Notebook" (on). Deleting a Notebook never triggers it.

## Acceptance criteria

- [ ] Library and Workspace module tests:
  * Delete and restore re-linking (including a Notebook deleted meanwhile).
  * Purge removes only the Library copy.
  * A Notebook-only Source goes to Trash and back.
  * The orphan rule fires after Remove and Move, never after deleting a Notebook, and respects the setting.
- [ ] Screen tests:
  * The Delete dialog (count, list cut to five, "and N more").
  * Trash rows for Sources.
  * The orphan pop-up and the Settings switch.
- [ ] `npm run check` passes.

## Comments

None.
