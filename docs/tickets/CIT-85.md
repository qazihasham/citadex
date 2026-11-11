---
id: CIT-85
title: "M1 · Acceptance run: 30-Source import, grounded chat, 15-minute podcast, peak VRAM"
status: Done
labels: [Feature, human-gate, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-42, CIT-74, CIT-79, CIT-80, CIT-84]
blocks: []
related: [CIT-111]
duplicate_of: null
created: 2026-11-08T22:19:29Z
started: 2026-11-11T08:35:00Z
completed: 2026-11-11T11:45:15Z
canceled: null
updated: 2026-11-11T11:45:15Z
---

# M1 · Acceptance run: 30-Source import, grounded chat, 15-minute podcast, peak VRAM

## What to build

The M1 acceptance checks from `docs/ROADMAP.md`, run end to end by Claude on the owner's machine, with the owner's look and listen gate.

## Acceptance criteria

- [x] Import up to 30 Sources from `fixtures/private/` (mixed types). Chat is usable within 10 minutes of the import finishing; record the timings.
- [x] The grounding eval meets the `docs/GROUNDING.md` targets with the chosen LLM.
- [x] A 15-minute, 2–4 Host Deep Dive finishes within the M0 time target, with a verification report showing zero unsupported claims.
- [x] Peak VRAM across the import and the podcast is within the GPU rule (VISION).
- [x] A job survives an app restart and an engine crash.
- [x] Numbers go into `docs/benchmarks/`. The owner looks at the screens and listens to the episode (human gate).

## Comments

### 2026-11-11 · Claude Code

**Machine checks done; the owner's look-and-listen gate is still open, and one item is partly met.** Numbers are in `docs/benchmarks/M1.md` › "M1 acceptance run".
- **Import:** 20 of the owner's files (all their supported files), all Ready after fixes CIT-179, CIT-180 and CIT-182. Chat answers in 24–40 s.
- **Grounding eval:** every target met (56 of 56 caught; 10% false flags).
- **15-minute, 4-Host Deep Dive:** done in 17–27 min with zero unsupported claims shipped. **The audio length varies from 11 to 22 minutes:** CIT-178 is waiting for an owner decision, so that box stays unticked.
- **Peak VRAM:** 9.2 GB on the card, about 8.1 GB for Citadex, within 10.5 GB.
- **Resilience:** survived an app force-kill, an LLM engine kill (via Retry) and an audio engine kill (self-recovered).
- **For the owner:** listen to podcast "Deep Dive · 2 Sources" (job `944a4bda…`, 11 min) or `efde93fd…` (21.5 min) in Golden set › Artifacts; look at the Podcast view; then decide CIT-178 and CIT-177.

None.

### 2026-11-11T11:45:15Z · Muhammad Hasham Qazi

**Owner sign-off 2026-11-11: M1 accepted.** The owner listened and looked, and accepts the length variation as approximate (CIT-178, option c), so the 15-minute check counts as met: 17–27 min per run against the 30-minute target, zero unsupported claims. The test Notebook "Acceptance import (CIT-85)" was moved to Trash. Follow-up from the listen: a more natural delivery (CIT-191).
