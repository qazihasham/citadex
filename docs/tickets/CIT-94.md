---
id: CIT-94
title: "M1.5 · Copy to Notebook and Move to Notebook (with add-to-Library-first)"
status: Todo
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-72, CIT-75, CIT-91, CIT-95, CIT-137]
blocks: [CIT-101]
related: []
duplicate_of: null
created: 2026-11-08T23:33:52Z
started: null
completed: null
canceled: null
updated: 2026-11-10T03:36:09Z
---

# M1.5 · Copy to Notebook and Move to Notebook (with add-to-Library-first)

## Goal

The owner can reuse a paper in several Notebooks, or move it to the right one, from the Library view or a Notebook's Source menu.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data (CIT-137):**
  * `library.copyToNotebooks`, `moveToNotebook`, `addToLibraryAndCopy` and `addToLibraryAndMove`;
  * errors with `code: 'notebook-only'`;
  * `workspace.list()` for the Notebooks.
* **Menus:**
  * "Copy to Notebook…" in a LibraryRow's ⋯ menu (`Home.tsx`) and a SourceRow's ⋯ menu (`Notebook.tsx`).
  * "Move to Notebook…" in a SourceRow's ⋯ menu only.
* **Copy picker:** a Dialog titled "Copy to Notebook".
  * A SearchField ("Find a Notebook") over a List of Notebooks.
  * Each row is a **Checkbox** with the Notebook title; Notebooks that already have the Source are ticked and disabled, with the reason "Already in this Notebook".
  * Footer: ghost "Cancel" and primary "Copy" (disabled until one is ticked).
  * After copying, a Toast: "Copied to 2 Notebooks".
* **Move picker:** a Dialog titled "Move to Notebook".
  * The same search and List, but each row is a button (**ListRow** with `onOpen`). The current Notebook is left out.
  * Choosing one moves the Source, closes the Dialog and shows a Toast: "Moved to {title}".
* **Add-first:** if the action fails with `notebook-only`, open a Dialog titled "Add to your Library first?" with the body "A Source outside the Library can only be in one Notebook."
  * Buttons: ghost "Cancel" and primary "Add and copy" / "Add and move", which call the matching `addToLibraryAnd*` method.
  * Cancel changes nothing.
* After a move, refresh the Notebook's Source list.
* **Tests:** stub NoteEditor in Notebook screen tests (AGENTS.md › Rules).

## Acceptance criteria

- [ ] Screen tests (fake bridge) cover:
  * the Copy picker from both menus, with search, the disabled already-in rows and the Toast
  * the Move picker leaving out the current Notebook, moving, and the Toast
  * the add-first Dialog for both actions, and its Cancel
- [ ] `npm run check` passes (from `app/`).
- [ ] (Reviewer) Screenshots of both pickers at 375 and 1280px.

## Out of scope

Bulk copy from multi-select (CIT-101). Data logic (CIT-137).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

None.
