---
id: CIT-57
title: "DS · Build Checkbox, Dropzone, Progress, SourceRow, Badge, Toast and SearchField"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-71, CIT-87, CIT-90]
related: []
duplicate_of: null
created: 2026-11-08T22:16:13Z
started: 2026-11-08T23:55:51Z
completed: 2026-11-09T00:27:36Z
canceled: null
updated: 2026-11-09T00:27:36Z
---

# DS · Build Checkbox, Dropzone, Progress, SourceRow, Badge, Toast and SearchField

## What to build

The import and Sources-panel building blocks from their existing specs, on the shadcn base. SourceRow.md is already extended (2026-11-09) with:

* the import states (Queued, Reading, Indexing, Ready, Failed with Retry);
* a disabled tickbox with a reason;
* the Notebook-only mark: the `notebook-only` Icon (lucide `FileSymlink`) after the name, with a Tooltip and label "Notebook-only · read from {path}, not in your Library" (owner's request: an icon, not a Badge);
* a "Changed on disk" Badge.

## Acceptance criteria

- [ ] Each component matches its spec and reference, and appears in the gallery with its states, including a Notebook-only row with a long name (the name truncates, the icon stays).
- [ ] Behaviour and role tests pass, including the Notebook-only mark's accessible label and Tooltip. `npm run check` passes. Specs get "Built on:" lines.

## Comments

### 2026-11-09T00:27:36Z · Muhammad Hasham Qazi

Review: passed. Done in two runs (gpt-6-luna, effort high).

- Part A, Checkbox, Badge, Progress and SourceRow: ca010e0. One fix round:
  1. an unchecked Checkbox rendered no box (the Radix Indicator unmounts);
  2. the Notebook-only icon was pushed to the end of the row instead of sitting after the name;
  3. the reading spinner is now 16px.
- Part B, Dropzone, Toast and SearchField: 6e109f5. One ephemeral fix: Progress ignored `max`, so 5 / 5 showed about 5% filled.
- `npm run check`: 27 files, 148 tests pass. I checked the gallery in the running app.
