---
id: CIT-81
title: "M1 · Studio panel and Deep Dive Sheet: length, Studio Source selection, start a job"
status: Todo
labels: [Feature, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-61, CIT-78]
blocks: [CIT-42, CIT-82]
related: [CIT-115]
duplicate_of: null
created: 2026-11-08T22:18:36Z
started: null
completed: null
canceled: null
updated: 2026-11-09T19:52:00Z
---

# M1 · Studio panel and Deep Dive Sheet: length, Studio Source selection, start a job

## What to build

The Studio Panel shows one StudioTile, Deep Dive Audio, and the Outputs list. The tile opens a Sheet with:

* the length as a SegmentedControl: 5, 10, 15, 20 or 30 minutes, default 10;
* the Studio's Source selection, one per Notebook and shared by all Studio tools, which new Sources start ticked in;
* a footer of GenerationEstimate, ghost "Generate later" and primary "Generate now".

"Generate now" queues a Deep Dive job with its settings. The Line-up picker is CIT-42, and the job's stages are later tickets.

## Acceptance criteria

- [ ] Studio Source selection is stored per Notebook. Tests cover it.
- [ ] Screen tests cover the Sheet and that a queued job appears in Outputs. `npm run check` passes.
- [ ] (Reviewer) Screenshots at 375, 900 and 1280px.

## Comments

None.
