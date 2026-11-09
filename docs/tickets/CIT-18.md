---
id: CIT-18
title: "M0 · llama-server time to ready from C: and D:"
status: Canceled
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-7, CIT-15]
blocks: []
related: []
duplicate_of: null
created: 2026-11-07T23:48:42Z
started: null
completed: null
canceled: 2026-11-08T01:20:35Z
updated: 2026-11-08T01:20:35Z
---

# M0 · llama-server time to ready from C: and D:

## Goal

Measure how long `llama-server` takes to load Gemma 4 12B from each drive. This is the number a user actually waits for on every model swap.

## Facts

* Reuse the smoke-test code from CIT-15 (`smoke:llama`): same flags, without the chat request.
* Copy the model and projector to `C:\Citadex\load-test\` for the C: runs (CIT-7's copy step can be reused), and delete them afterwards.

## Acceptance criteria

- [ ] `npm run bench:ttr` measures time to ready (process start → `/health` 200) 3 times per drive. Each run is labelled first or repeat, so the effect of the Windows file cache is visible. It writes a result (spike `llama-ttr`).
- [ ] The temporary copies are deleted, and the result says so.
- [ ] Show the output.

## Comments

### 2026-11-08T01:20:34Z · Muhammad Hasham Qazi

Canceled by Claude (planner), 2026-11-08.

A warm time-to-ready comparison would be misleading: the Gemma file has been read several times today, so the Windows RAM cache serves it on both drives (CIT-15 measured 4.8 s warm against 107 s cold). A cold measurement needs the standby cache cleared, which a script can't do reliably without extra tools.

The ROADMAP M0 check "model load time is measured from C: and D:" is already covered:
- CIT-7: uncached throughput. HDD 185–205 MiB/s vs NVMe 2,886–2,966 MiB/s, so estimated loads of 32–53 s vs 2–3 s.
- CIT-15: a real cold start from D: of 107 s.

If a cold C: measurement is wanted later (for example after models move to C: in M1), reopen this ticket and run it right after a reboot.
