---
id: CIT-87
title: "DS · LibraryRow, TagPicker, Tag and Chip"
status: Backlog
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-57]
blocks: [CIT-91, CIT-96]
related: []
duplicate_of: null
created: 2026-11-08T23:32:46Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:32:46Z
---

# DS · LibraryRow, TagPicker, Tag and Chip

## What to build

* **LibraryRow:** one Library Source in the Library view. It has a tickbox for multi-select, the Source title, first authors and year, Source tags, "Used in N Notebooks", the date added and a ⋯ menu. It can also carry a "Your note" mark or a Badge ("Possible duplicate", "Enriching").
* **TagPicker:** a popover. Type to filter, tick existing tags, Enter creates a new one.
* **Tag** and **Chip:** from their existing specs. Tag is the neutral label; Chip is the single-select filter chip.

Claude writes LibraryRow.md and TagPicker.md first (emil-design-eng). It may decide LibraryRow is a ListRow variant.

## Acceptance criteria

- [ ] Each matches its spec and appears in the gallery with its states (ticked, long title, many tags, Badge, "Your note").
- [ ] TagPicker keyboard: type to filter, arrows, Space ticks, Enter creates, Esc closes and returns focus.
- [ ] Behaviour tests pass, and so does `npm run check`.

## Comments

None.
