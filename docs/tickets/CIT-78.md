---
id: CIT-78
title: "M1 · Jobs: durable queue, stages on disk, resume, cancel, progress in Outputs, done notification"
status: Done
labels: [Feature, pipeline, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-61, CIT-70, CIT-75]
blocks: [CIT-81, CIT-82, CIT-98]
related: []
duplicate_of: null
created: 2026-11-08T22:18:14Z
started: 2026-11-09T10:57:04Z
completed: 2026-11-09T18:47:29Z
canceled: null
updated: 2026-11-09T18:47:29Z
---

# M1 · Jobs: durable queue, stages on disk, resume, cancel, progress in Outputs, done notification

## What to build

A durable job system (ADR 0002):

* **Queue and stages:** jobs queue one at a time. Each job is a list of stages, and each stage writes its output to disk before the next starts. Heavy stages run through the engine scheduler.
* **Restarts and crashes:** after an app restart or an engine crash, a job continues from its last finished stage.
* **Cancel:** stops a job and cleans up.
* **Outputs list:** each job shows as an OutputRow in the Studio's Outputs list, with its current step ("Writing script · 2 of 6"), a Progress bar and Cancel.
* **Done:** a Windows notification is sent.

A test-only demo job proves it end to end.

## Acceptance criteria

- [ ] Jobs and job-stages tables. Tests cover queue order, persistence, resume after a simulated restart, cancel, and stage failure with Retry.
- [ ] Screen tests cover the OutputRow progress states. `npm run check` passes.
- [ ] (Reviewer) Kill the app mid-job; on relaunch the demo job resumes from its last finished stage.

## Comments

### 2026-11-09T18:47:29Z · Muhammad Hasham Qazi

**Review: passed after two small fixes.** Model: gpt-6.1-sol, effort high, for the main run. Fixes: two `--ephemeral` gpt-6-luna medium runs.

Problem sent back:
1. The Outputs list showed the oldest job first, so a new job appeared below finished ones. The OutputRow spec puts new rows at the top. Fixed in two places:
   - main: the list is ordered by `rowid DESC`, with no schema change;
   - renderer: pushed updates for unknown jobs now go first.
   The queue still runs oldest first, and there are tests for both orders.

Real checks in the dev app:
- **Kill and relaunch:** I killed Electron while stage 3 was running at 20% (stages 1–2 done). On relaunch the job resumed and finished. Files `01` and `02` kept their timestamps; only `03` was written after the relaunch.
- **Cancel:** the job left the list and `D:\Citadex\Jobs\<id>` was deleted.
- **Running row:** spinner, "Writing the script · step 2 of 3", Progress bar and Cancel.
- Screenshots: `C:\Citadex\spike-work\screens\jobs-*-cit78.png`.

`npm run check`: 534 tests pass.

Commit: e3de948
