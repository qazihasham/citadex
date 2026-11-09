---
id: CIT-99
title: "M1.5 · Save to note: new Note or append, with live citations"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-79, CIT-93]
blocks: [CIT-106]
related: []
duplicate_of: null
created: 2026-11-08T23:33:57Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:58Z
---

# M1.5 · Save to note: new Note or append, with live citations

## What to build

"Save to note" on a Chat answer creates a new Note titled with the question. It holds the answer's units as Markdown, with citation markers that render as live CitationChips (hover shows the quote, click opens the Source viewer).

A choice in the same action appends to an existing Note instead.

After saving, it's the owner's writing: edits are not re-verified, and chips stay where they were. A Toast confirms "Saved to <Note title>" with Open.

## Acceptance criteria

- [ ] Notes module tests:
  * Answer to Markdown with citation markers.
  * Append keeps the earlier content.
  * Markers resolve to the stored citations (quote, Source, page) after reload.
- [ ] Screen tests: Save to note (new), Save to note (append), chip hover and click inside the Note. `npm run check` passes.

## Comments

None.
