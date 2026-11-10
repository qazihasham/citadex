---
id: CIT-34
title: "M0 · Measure 2, 3 and 4 Hosts on VibeVoice"
status: Done
labels: [Feature, human-gate, pipeline, spike]
milestone: M0
parent: CIT-25
blocked_by: [CIT-27, CIT-29]
blocks: [CIT-41]
related: [CIT-22, CIT-36, CIT-45]
duplicate_of: null
created: 2026-11-08T11:58:50Z
started: 2026-11-08T14:43:15Z
completed: 2026-11-10T22:07:12Z
canceled: null
updated: 2026-11-10T22:07:12Z
---

# M0 · Measure 2, 3 and 4 Hosts on VibeVoice

## Goal

Voice the 3- and 4-Host scripts with Voices from the Voice library, measure peak VRAM for 2, 3 and 4 Hosts, and let the owner check the Voices stay distinct. The result is the Host-count table the app uses to grey out counts a machine can't run. Spec: CIT-25. ROADMAP M0 "More Hosts".

## Facts

* Scripts and N-Host converter: CIT-27. Voices: the library from CIT-29 (Hosts in order: Theo, Maya, then the next two library Voices). VibeVoice renderer: CIT-22.
* Renders: 2 Hosts (existing 2-minute script), 3 Hosts (2-minute), 4 Hosts (2-minute and 10-minute).
* If 4 Hosts goes over 10.5 GB, also try reference clips trimmed to about 10 s and record both.

## Acceptance criteria

- [ ] One command renders the four cases and records, per case: Host count, script, clip lengths, wall time, audio length, real-time factor, and peak VRAM above baseline and total.
- [ ] It writes the Host-count table (Host count → measured peak VRAM total) as a small JSON in `spikes/results/`, which the app will ship.
- [ ] A listening sheet lists the 3- and 4-Host renders with blank columns: Voices stay distinct (yes/no; if no, which Hosts and from when), sounds natural.
- [ ] Unit tests for the table builder. Claude runs the GPU renders and copies the numbers to `docs/benchmarks/M0.md`.

## Human gate

The owner fills in the listening sheet.

## Comments

### 2026-11-08T14:59:59Z · Muhammad Hasham Qazi

**Review: code passed; numbers in; owner listening pending.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. Typecheck clean; 119/119 tests (outside the sandbox).

Claude's GPU runs (Theo, Maya, Ethan, Isla; seed 7). Peak VRAM varied by up to about 3 GB between identical runs, so each 2-minute case ran three times:
- 2 Hosts: highest total 9,099 MiB (8,171 above baseline)
- 3 Hosts: 10,209 MiB (9,290)
- 4 Hosts: 10,197 MiB (9,279); 10-minute 4-Host: 7,472 MiB, 14.8 min of audio in 4 min (RTF 0.27)

All under the 10.5 GB rule (3–4 Hosts with about 0.3 GB to spare); no trimming needed. `spikes/results/host-count-vram.json` holds the highest peaks (total and above baseline), with a note. Numbers in `docs/benchmarks/M0.md`. Commit "CIT-34 M0 · Measure 2, 3 and 4 Hosts on VibeVoice".

Process note: the script's `--only` mode overwrote the full run's result files; Claude restored them from a copy and wrote the table from all runs.

**Human gate:** owner fills in `spikes/results/hosts-test-2026-11-08.md` (Voices stay distinct?).

### 2026-11-08T19:39:41Z · Muhammad Hasham Qazi

**Owner's listening check (2026-11-09): failed.** All of the 2-, 3- and 4-Host renders have a lot of voice cracking and blending, while the earlier bake-off sounded fine.

What I found:
* Renders are deterministic. The 2-Host test differs from the bake-off only in Voice order, so VibeVoice 1.5B's output is fragile, not broken by this ticket's code.
* The VRAM numbers here still stand.

Follow-up: CIT-45, a settings sweep. Note: main was force-pushed on 2026-11-09 to strip co-author trailers, so the commit hashes in earlier comments changed. The trees are unchanged and the old history is kept under tag `backup/pre-root-rewrite`.

### 2026-11-10T22:07:12Z · Claude Code

**Done (owner's human gate passed on Higgs).** The voice model moved from VibeVoice to Higgs Audio v3 4B BF16 (CIT-118). On 2026-11-11 the owner confirmed the four Voices stay distinct in the Higgs 4-Host sample (Ryan, Siren, Lauren, Jarnathan), so the app allows up to 4 Hosts. ROADMAP › M0 › More Hosts is ticked.
