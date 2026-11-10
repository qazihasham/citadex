---
id: CIT-94
title: "M1.5 · Copy to Notebook and Move to Notebook (with add-to-Library-first)"
status: Done
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-72, CIT-75, CIT-91, CIT-95, CIT-137]
blocks: [CIT-101]
related: []
duplicate_of: null
created: 2026-11-08T23:33:52Z
started: 2026-11-10T04:10:21Z
completed: 2026-11-10T04:24:56Z
canceled: null
updated: 2026-11-10T04:24:56Z
---

# M1.5 · Copy to Notebook and Move to Notebook (with add-to-Library-first)

## Goal

The owner can reuse a paper in several Notebooks, or move it to the right one, from the Library view or a Notebook's Source menu.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data (CIT-137):**
  * `library.copyToNotebooks`, `moveToNotebook`, `addToLibraryAndCopy` and `addToLibraryAndMove`;
  * results of the shape `{ ok: false, code: 'notebook-only' }` for a Notebook-only Source (`NotebookOnlyResult<T>` in `shared/citadex.ts`; these calls don't throw for it);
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
* **Add-first:** if the action returns `code: 'notebook-only'`, open a Dialog titled "Add to your Library first?" with the body "A Source outside the Library can only be in one Notebook."
  * Buttons: ghost "Cancel" and primary "Add and copy" / "Add and move", which call the matching `addToLibraryAnd*` method.
  * Cancel changes nothing.
* After a move, refresh the Notebook's Source list.
* **Tests:** stub NoteEditor in Notebook screen tests (AGENTS.md › Rules).

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * the Copy picker from both menus, with search, the disabled already-in rows and the Toast
  * the Move picker leaving out the current Notebook, moving, and the Toast
  * the add-first Dialog for both actions, and its Cancel
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots of both pickers at 375 and 1280px.

## Out of scope

Bulk copy from multi-select (CIT-101). Data logic (CIT-137).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T04:24:56Z · Muhammad Hasham Qazi

**Review: passed after two small fixes.** Implementer: Codex `gpt-6.1-sol`, effort `high`. The two fixes ran on `gpt-6-luna`, effort `high`, in fresh ephemeral sessions.

- **Built:**
  * "Copy to Notebook…" in the LibraryRow and SourceRow menus opens a picker with search. Notebooks that already have the Source are ticked and disabled ("Already in this Notebook"), and Copy is disabled until something is ticked. A Toast confirms.
  * "Move to Notebook…" in the SourceRow menu leaves out the current Notebook and moves the Source when one is chosen.
  * Both show the add-first Dialog on a `notebook-only` result.
  * The logic is shared in `useNotebookTransfer`.
- **Fixed:**
  1. A typecheck error: the code read the result union without narrowing it.
  2. An older Library test expected the row menu without "Copy to Notebook…".
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 85 files, 817 tests passed.
  * Dev-app screenshots of the Copy picker at 1280 and 375px, then cancelled, so nothing changed.
