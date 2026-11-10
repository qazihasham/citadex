---
id: CIT-95
title: "M1.5 · Delete from Library, Sources in Trash, and the no-Notebook pop-up"
status: Todo
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-69, CIT-91, CIT-132]
blocks: [CIT-101, CIT-107]
related: []
duplicate_of: null
created: 2026-11-08T23:33:53Z
started: null
completed: null
canceled: null
updated: 2026-11-10T02:09:33Z
---

# M1.5 · Delete from Library, Sources in Trash, and the no-Notebook pop-up

## Goal

The owner can delete a Source from the Library knowingly, restore it from Trash, and decide what happens to Sources left in no Notebook.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data (CIT-132):**
  * `library.sourceUsage(id)`, `library.deleteFromLibrary(id)`, `removeFromNotebook` returning `{ orphaned }`.
  * The setting `library.askAboutOrphans` (default true), read and written through `window.citadex.settings`.
  * `restoreTrashItem` may return `null`.
* **Menus:**
  * "Delete from Library" in a LibraryRow's ⋯ menu (`Home.tsx`).
  * "Delete from Library" in a Notebook's SourceRow ⋯ menu, after Remove from Notebook (`Notebook.tsx`, line 409). It's danger-styled, and not offered for Notebook-only Sources.
* **Delete dialog** (Dialog, no tool icon):
  * Title: "Delete “{title}” from your Library?"
  * Body: "It's used in N Notebooks and will be removed from them. You can restore it from Trash for 30 days." With N = 0: "It isn't in any Notebook. You can restore it from Trash for 30 days."
  * Under the body, the Notebook names in `text-meta` `ink-muted`: up to five, then "and N more".
  * Footer: ghost "Cancel", then a `danger` "Delete from Library".
* **Trash:** `app/src/renderer/src/Trash.tsx` lists Sources like the other kinds, with the meta "Source".
  * Restoring one whose result is `null` shows a Toast: "Restored to your Library. It isn't in any Notebook now."
* **No-Notebook pop-up:** after Remove from Notebook (and Move, in CIT-94) returns `orphaned: true` and the setting is on, show a Dialog:
  * Title: "This Source isn't in any Notebook now"
  * Body: "Keep it in your Library, or move it to Trash?"
  * A Checkbox "Don't ask again", which sets the setting to false.
  * Buttons: "Move to Trash" (ghost; it calls `deleteFromLibrary`) and "Keep in Library" (primary).
* **Settings:** under Settings › Tags (or a new "Library" section after it), a Switch "Ask about Sources left in no Notebook" bound to the setting.
  * The design system has Switch (`design-system/components/Switch.md`). If the app doesn't have it built yet, build it from the spec first (reference `.cx-switch` in `reference/citadex.css.md`). Say so in the summary.

## Acceptance criteria

- [ ] Screen tests (fake bridge) cover:
  * the Delete dialog's count, its list cut to five with "and N more", and the N = 0 wording
  * delete from both menus
  * Trash showing a Source row and restoring it, including the `null` toast
  * the orphan pop-up after Remove, "Don't ask again" turning the setting off, and no pop-up when the setting is off
  * the Settings switch
- [ ] `npm run check` passes (from `app/`).
- [ ] (Reviewer) Screenshots of the Delete dialog and the orphan pop-up at 375 and 1280px.

## Out of scope

Data logic (CIT-132). Move to Notebook (CIT-94).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

None.
