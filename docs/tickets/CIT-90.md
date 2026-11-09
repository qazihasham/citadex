---
id: CIT-90
title: "DS · FigureGrid and the SourceRow Enriching state"
status: Todo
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
updated: 2026-11-10T00:05:00Z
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


## Facts

* **Specs (written 2026-11-10):**
  * `design-system/components/FigureGrid.md` (new)
  * `design-system/components/SourceRow.md` › `enriching`
* **New tokens:** `tile-min` (9.5rem) and `thumb-aspect` (4 / 3) were added to `design-system/reference/tokens.css.md`. Add them to the app's `global.css` theme if they aren't there yet.
* **Existing:** `components/SourceRow.tsx`, Skeleton, Spinner and Tooltip.
* **Data:** none. These are presentational. CIT-98 and CIT-105 wire them up.

## Acceptance criteria

- [ ] Both match their specs and appear in the gallery with their states.
- [ ] Behaviour tests pass (figure click gives its page; the Enriching row stays tickable), and so does `npm run check`.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

None.
