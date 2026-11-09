---
id: CIT-5
title: "M0 · Spike workspace and measurement helpers"
status: Done
labels: [Feature, spike]
milestone: M0
parent: null
blocked_by: []
blocks: [CIT-6, CIT-7, CIT-11]
related: [CIT-8]
duplicate_of: null
created: 2026-11-07T20:43:54Z
started: 2026-11-07T21:20:03Z
completed: 2026-11-07T21:31:06Z
canceled: null
updated: 2026-11-07T21:31:06Z
---

# M0 · Spike workspace and measurement helpers

## Goal

Set up `spikes/`, the throwaway workspace for M0, with the small helpers every later spike uses to run engines and record measurements.

## Context

* `docs/ROADMAP.md` (M0): spike code lives in `spikes/`, no app and no UI.
* Machine: Windows 10, RTX 4070 12 GB (driver 595.79), Node 24, Python 3.11, uv 0.9.4.
* Storage rule (`docs/adr/0003`): engines, models under test and big scratch files live on C:, never in the repo.
* Results must be reproducible: every result records the date, GPU name, driver and the versions under test.

## Acceptance criteria

- [ ] `spikes/` is a Node + TypeScript package (run scripts with `tsx`, test with `vitest`). `npm test` inside `spikes/` runs and passes.
- [ ] `spikes/config.example.json` has `modelsDir` (`D:\Desktop\Local NotebookLM\models`), `runtimesDir` (`C:\Citadex\runtimes`) and `workDir` (`C:\Citadex\spike-work`). `spikes/config.json` is gitignored. Loading the config fails with a clear message naming any missing key or path.
- [ ] A VRAM sampler polls `nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits` about every 200 ms between start and stop, and returns baseline (before start), peak and peak minus baseline in MiB. Parsing is unit-tested against recorded sample output. If `nvidia-smi` is missing it returns an error instead of crashing.
- [ ] A process runner starts a command with a timeout and returns exit code, stdout, stderr and wall time; a `waitForHttp(url, timeoutMs)` helper waits for a server to answer. Both unit-tested.
- [ ] `writeResult(spikeName, data)` writes `spikes/results/<spikeName>-<YYYY-MM-DD>.json` and a matching `.md` with a table, including date, GPU name and driver from `nvidia-smi`.
- [ ] `npm run smoke:vram` samples idle VRAM for 3 seconds and writes a result. Show its output.
- [ ] `spikes/README.md` (short) says how to set up the config and run the scripts.

## Out of scope

Downloading or running any engine or model.

## Notes for OpenCode

* Keep helpers small and dependency-light; they may be reused in the app in M1.
* Commit nothing large: `spikes/results/` holds only small JSON and Markdown.

## Comments

### 2026-11-07T21:31:06Z · Muhammad Hasham Qazi

Review passed (first attempt, GLM-5.3).

- `npm run typecheck`: clean. `npm test`: 26/26 passed. `npm run smoke:vram`: RTX 4070, driver 595.79, idle baseline 1385 MiB, 14 samples in 3 s.
- All acceptance criteria met. OpenCode's own choices, accepted: vitest 5 (vitest 4 had audit criticals), an added `typecheck` script, and same-day reruns overwriting that day's result.
- Carried into CIT-6: on Windows, `run()`'s timeout kills only the top process, not its child tree.

Commit: `c971dc8`
