---
id: CIT-85
title: "M1 · Acceptance run: 30-Source import, grounded chat, 15-minute podcast, peak VRAM"
status: Todo
labels: [Feature, human-gate, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-42, CIT-74, CIT-79, CIT-80, CIT-84]
blocks: []
related: [CIT-111]
duplicate_of: null
created: 2026-11-08T22:19:29Z
started: null
completed: null
canceled: null
updated: 2026-11-09T04:50:58Z
---

# M1 · Acceptance run: 30-Source import, grounded chat, 15-minute podcast, peak VRAM

## What to build

The M1 acceptance checks from `docs/ROADMAP.md`, run end to end by Claude on the owner's machine, with the owner's look and listen gate.

## Acceptance criteria

- [ ] Import up to 30 Sources from `fixtures/private/` (mixed types). Chat is usable within 10 minutes of the import finishing; record the timings.
- [ ] The grounding eval meets the `docs/GROUNDING.md` targets with the chosen LLM.
- [ ] A 15-minute, 2–4 Host Deep Dive finishes within the M0 time target, with a verification report showing zero unsupported claims.
- [ ] Peak VRAM across the import and the podcast is within the GPU rule (VISION).
- [ ] A job survives an app restart and an engine crash.
- [ ] Numbers go into `docs/benchmarks/`. The owner looks at the screens and listens to the episode (human gate).

## Comments

None.
