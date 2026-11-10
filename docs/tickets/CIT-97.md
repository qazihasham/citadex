---
id: CIT-97
title: "M1.5 · Bibliographic details: the Details sheet, authors and year on rows"
status: Done
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-88, CIT-91, CIT-131]
blocks: [CIT-102, CIT-103, CIT-107, CIT-136]
related: []
duplicate_of: null
created: 2026-11-08T23:33:55Z
started: 2026-11-10T03:06:42Z
completed: 2026-11-10T03:15:34Z
canceled: null
updated: 2026-11-10T03:15:34Z
---

# M1.5 · Bibliographic details: the Details sheet, authors and year on rows

## Goal

The owner sees and edits each Source's Bibliographic details, with where each value came from. Library rows show first authors and year.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data:** CIT-131 provides `library.details(sourceId)`, `library.setDetails(sourceId, partial)`, and `listLibrary` items with `authorsShort` and `year`. Search by author, year, venue and DOI already happens in `listLibrary`.
* **Details sheet:** a **Dialog** titled "Bibliographic details" holding **DetailsFields** (CIT-88, `design-system/components/DetailsFields.md`).
  * Pass `value`, `origins`, `aiPage` and `onChange`, and keep the edits locally.
  * The footer has a ghost "Cancel" and a primary "Save details". Save sends only the changed fields to `setDetails`.
  * After saving, the origin lines show "Edited by you" for those fields.
* **Opening it:** "Bibliographic details…" in:
  * a LibraryRow's ⋯ menu in the Library view (`Home.tsx`, CIT-91);
  * a Notebook's SourceRow ⋯ menu (`Notebook.tsx` line 409).
* **Rows:** LibraryRow gets `authors={item.authorsShort}` and `year={item.year}`.

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * opening from both menus
  * editing and saving (only changed fields are sent)
  * the origin labels before and after saving
  * Cancel discarding changes
  * Library search by author and DOI reaching `listLibrary`
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots of the sheet at 375 and 1280px.

## Out of scope

The fill logic (CIT-131), the AI step (CIT-102) and BibTeX (CIT-103, CIT-108).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T03:15:34Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`, one run, no fix rounds.

- **Built:**
  * "Bibliographic details…" in the LibraryRow and SourceRow ⋯ menus opens a Dialog with DetailsFields, through a shared `useBibliographicDetails` hook.
  * Save sends only the changed fields. Cancel discards the edits.
  * Library rows show authors and year.
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 82 files, 775 tests passed.
  * Dev-app screenshots of the sheet at 1280 and 375px; no sideways scroll at 375.
- **Found during review, filed as CIT-136:**
  * Sources imported before CIT-131 were never filled.
  * An unset type (`''`) is shown as "Other".
