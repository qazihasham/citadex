---
id: CIT-41
title: "M1 · Host counts greyed out from the measured VRAM table"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-34, CIT-39]
blocks: [CIT-42]
related: []
duplicate_of: null
created: 2026-11-08T11:59:40Z
started: 2026-11-08T15:19:29Z
completed: 2026-11-08T15:29:20Z
canceled: null
updated: 2026-11-08T15:29:20Z
---

# M1 · Host counts greyed out from the measured VRAM table

## Goal

Host counts this machine can't run show greyed out with the reason, never hidden, using the measured Host-count table. Spec: CIT-25.

## Facts (decided by Claude on 2026-11-08)

* Ship `spikes/results/host-count-vram.json` (CIT-34) as `app/resources/host-count-vram.json`.
* Read total VRAM once per session with `nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits` (12282 MiB here).
* Rule: usable = total × 0.875 (the 10.5-of-12 GB rule, ADR-0002). A count is allowed when its highest measured total peak ≤ usable. 2 Hosts is always allowed; if the GPU can't be read, only 2.
* Reasons: "Needs about 10.0 GB of GPU memory; this GPU has 7.0 GB usable." / "Couldn't read this computer's GPU memory, so only 2 Hosts are offered."
* A visible "Hosts" label above the control; the reason also as a hint line under it; the shown Hosts follow the effective count (saved count clamped to the largest allowed).

## Acceptance criteria

- [ ] Module tests with an injected GPU reader (12 GB, 8 GB, failure), clamping, refusal of disallowed counts; reader parsing tests.
- [ ] Screen tests: visible label, reasons in Tooltip and hint, HostRows follow the effective count.
- [ ] `npm run check` passes. Claude checks the live app.

## Comments

### 2026-11-08T15:00:00Z · Muhammad Hasham Qazi

Input from CIT-34 (Claude, 2026-11-08): the table `spikes/results/host-count-vram.json` gives both `peakVramTotalMiB` (on the owner's machine, with about 0.9 GB used by other apps) and `peakVramAboveBaselineMiB`. On other machines, compare **peak above baseline + that machine's own current usage** against total VRAM minus headroom, not this machine's totals. Peaks vary up to about 3 GB between runs, so the table holds the highest seen. On the owner's 12 GB card, 2, 3 and 4 Hosts all fit (3–4 with about 0.3 GB to spare).

### 2026-11-08T15:29:20Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. `npm run check` passes (typecheck, lint, 118/118 tests). GPU reader: `execFile` (no shell), 5 s timeout, first line only, strict integer check, any failure → null → only 2 Hosts with the "Couldn't read" reason. Tests cover 12 GB (all allowed), 8 GB (3 and 4 disabled with the exact reason), failure, clamping of a saved 4, and refusal of disallowed counts.

Live on this machine (12,282 MiB): `hostCountOptions()` allows 2, 3, 4; the visible "Hosts" label is there; choosing 4 shows four HostRows. The table shipped as `app/resources/host-count-vram.json` matches CIT-34's.
