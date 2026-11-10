---
id: CIT-96
title: "M1.5 · Source tags: apply, filter, manage in Settings"
status: Done
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-87, CIT-91, CIT-128]
blocks: [CIT-100, CIT-101]
related: []
duplicate_of: null
created: 2026-11-08T23:33:54Z
started: 2026-11-10T01:43:28Z
completed: 2026-11-10T01:56:50Z
canceled: null
updated: 2026-11-10T01:56:50Z
---

# M1.5 · Source tags: apply, filter, manage in Settings

## Goal

The owner tags Sources with their own words, filters the Library by one tag, and tidies the tag list in Settings.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data:** the CIT-128 `window.citadex.tags.*` API, plus `listLibrary` with `tags`, `tagId` and tag search.
* **Applying tags:** use **TagPicker** (CIT-87, `design-system/components/TagPicker.md`) from:
  * a LibraryRow's ⋯ menu ("Tags…") in the Library view (CIT-91, `Home.tsx`);
  * a Notebook's SourceRow ⋯ menu ("Tags…") in `Notebook.tsx` (line 409). That covers Notebook-only Sources too.

  The picker's trigger is the menu item, so open the picker anchored to the row's ⋯ button. `onCreate` calls `tags.create('source', name)`, then `setSourceTags`.
* **Showing tags:** LibraryRow's `tags` prop shows them as neutral Tags.
* **Filtering:** a row of **Chips** in the Library view: "All", then one Chip per Source tag, then the existing "In no Notebook" Chip.
  * One tag at a time: choosing a tag Chip deselects the others and passes `tagId` to `listLibrary`.
  * The chips have no colour or dots (`Chip.md`).
* **Settings:** a new **Tags** section in `app/src/renderer/src/Settings.tsx`, after Roles (its sections start at lines 144, 148 and 178). It has the heading "Tags" and a "Source tags" sub-list.
  * Rows are a List of ListRows, each with the name, the meta "Used by 3 Sources" and a ⋯ Menu with Rename and Delete.
  * Rename opens a Dialog with a TextField and shows the clash error inline.
  * Delete opens a Dialog: "Delete the tag “HCI”? It's on 3 Sources. The Sources stay; only the tag goes." with a danger "Delete tag" button and a Cancel button.
  * If there are no Source tags, the sub-list shows "No Source tags yet."
  * Leave room for a "Notebook tags" sub-list (CIT-100) under it.

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * TagPicker from the LibraryRow menu and from the SourceRow menu, including creating a tag
  * the tag filter Chip calling `listLibrary` with `tagId`, one at a time
  * the Settings Tags list, Rename (including the clash error) and Delete with its usage count
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots of the Library view with tags and of Settings › Tags at 375 and 1280px.

## Out of scope

Notebook tags (CIT-100). Bulk tagging (CIT-101).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T01:56:50Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`, one run, no fix rounds.

- **Built:**
  * "Tags…" opens a TagPicker from the LibraryRow ⋯ menu and the Notebook's SourceRow ⋯ menu, anchored to the row's ⋯ button through a shared `useSourceTagPicker` hook.
  * Library rows show their tags.
  * The Library view has single-tag filter Chips: All, one per Source tag, then "In no Notebook".
  * Settings gets a Tags section with a "Source tags" list: Rename (with the clash error) and Delete (with the usage count).
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 81 files, 757 tests passed.
  * Dev app: Claude added two test tags, "Wearables" and "Stress", to two golden-set Sources. The Library rows and chips show them, and Settings › Tags lists them with usage counts. Screenshots at 1280 and 375px; no sideways scroll at 375.
  * A first screenshot showed no tags because the Library view loaded before the tags were created. After a reload it was correct.
  * The test tags are still in the dev database, for the owner's cleanup list.
