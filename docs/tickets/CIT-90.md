---
id: CIT-90
title: "DS · FigureGrid and the SourceRow Enriching state"
status: Backlog
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-57]
blocks: [CIT-98, CIT-105]
related: []
duplicate_of: null
created: 2026-11-08T23:32:49Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:32:49Z
---

# DS · FigureGrid and the SourceRow Enriching state

## What to build

* **FigureGrid:** the Figure catalogue of one Source.
  * A grid of figures with their captions (two lines, then truncated) and page numbers.
  * Clicking a figure calls back with its page.
  * A "Finding figures…" state with Skeleton tiles.
  * An empty state: "No figures found in this Source."
* **SourceRow Enriching state:**
  * The meta line reads "Enriching · figures 3 of 12".
  * A small spinner sits at the row's end; the file icon and tickbox stay unchanged and enabled.
  * Tooltip: "You can use this Source now. Adding equations, tables and figure descriptions."

Claude writes FigureGrid.md and extends SourceRow.md first.

## Acceptance criteria

- [ ] Both match their specs and appear in the gallery with their states.
- [ ] Behaviour tests pass (figure click gives its page; the Enriching row stays tickable), and so does `npm run check`.

## Comments

None.
