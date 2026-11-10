---
id: CIT-87
title: "DS · LibraryRow, TagPicker, Tag and Chip"
status: Done
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-57]
blocks: [CIT-91, CIT-96]
related: []
duplicate_of: null
created: 2026-11-08T23:32:46Z
started: 2026-11-10T00:05:10Z
completed: 2026-11-10T00:20:20Z
canceled: null
updated: 2026-11-10T00:20:20Z
---

# DS · LibraryRow, TagPicker, Tag and Chip

## What to build

* **LibraryRow:** one Library Source in the Library view. It has a tickbox for multi-select, the Source title, first authors and year, Source tags, "Used in N Notebooks", the date added and a ⋯ menu. It can also carry a "Your note" mark or a Badge ("Possible duplicate", "Enriching").
* **TagPicker:** a popover. Type to filter, tick existing tags, Enter creates a new one.
* **Tag** and **Chip:** from their existing specs. Tag is the neutral label; Chip is the single-select filter chip.


## Facts

* **Specs (written 2026-11-10):**
  * `design-system/components/LibraryRow.md`
  * `design-system/components/TagPicker.md`
  * `Tag.md` and `Chip.md` (existing)
* **New Icon:** `note` → lucide `NotebookPen` (added to `Icon.md`).
* **Patterns to copy:**
  * VoicePicker (`components/VoicePicker.tsx`, Popover + custom listbox) for TagPicker.
  * ListRow and SourceRow for LibraryRow's layout.
* **Data:** none. These are presentational components with callbacks. The Library view (CIT-91) and tags (CIT-96) wire them up.
* **Layout, not pixel spec:** follow the components and tokens; small differences from the spec's look are fine.

## Acceptance criteria

- [x] Each matches its spec and appears in the gallery with its states (ticked, long title, many tags, Badge, "Your note").
- [x] TagPicker keyboard: type to filter, arrows, Space ticks, Enter creates, Esc closes and returns focus.
- [x] Behaviour tests pass, and so does `npm run check`.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T00:20:20Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`. The first run stopped to ask about test seams, so it was resumed once with them confirmed. There were no fix rounds.

- **Built:**
  * LibraryRow: optional tickbox, Your-note mark, Badge, at most two Tags then "+N", hidden under 480px in a container query.
  * TagPicker: Popover with a combobox and a multiselect listbox. Typing filters, Space and Enter tick, Enter creates, and a live region announces changes.
  * Tag and Chip.
  * The `note` Icon.
  * Gallery entries for all of these.
- **Nit, not sent back:** TagPicker reuses the `citation-preview-width` utility for its viewport cap.
- **Checked:**
  * Read the code. `npm run check` run by Claude: 73 files, 692 tests passed.
  * Gallery screenshots at 1280 and 375px; no sideways scroll at 375.
