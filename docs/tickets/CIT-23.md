---
id: CIT-23
title: "M0 · Blind listening sheet and the podcast voice verdict"
status: Done
labels: [Feature, human-gate, spike]
milestone: M0
parent: null
blocked_by: [CIT-21, CIT-22]
blocks: [CIT-14]
related: []
duplicate_of: null
created: 2026-11-07T23:50:18Z
started: 2026-11-08T03:28:24Z
completed: 2026-11-08T10:31:41Z
canceled: null
updated: 2026-11-08T10:31:41Z
---

# M0 · Blind listening sheet and the podcast voice verdict

## Goal

Let the owner compare the two dialogue models (MOSS-TTSD and VibeVoice 1.5B) without knowing which is which, and record the verdict that picks the podcast voice model.

## Facts (checked by Claude on 2026-11-08)

* Renders in `<workDir>/voices/bakeoff/`: `moss-2min.wav`, `vibevoice-2min.wav`, `vibevoice-10min.wav`. `moss-10min.wav` doesn't exist: that render timed out (CIT-21). The script takes whichever renders exist.
* Samples are grouped by script (2-minute first), shuffled inside each group, and numbered `sample-1.wav`, `sample-2.wav`, …. The random order is injectable for tests.
* Copies go to `<workDir>/voices/bakeoff/blind/` (old samples cleared first). The key goes to `blind/key.json`, outside the repo, with a `missing` list.
* The sheet names no model and no source file.

## Acceptance criteria

- [ ] `npm run bakeoff:sheet` creates the blind copies and `key.json`, and writes `spikes/results/voices-bakeoff-<date>.md`.
- [ ] The sheet table has: Sample · Script · Duration (seconds) · Full file path · Natural or AI-sounding · Speakers stay consistent (yes/no; if no, from when) · Preferred, with the last three blank, plus a line when a render is missing (without naming the model).
- [ ] Unit tests: grouping and numbering, deterministic shuffle, a missing render, and no `moss`/`vibevoice` in the sheet text.
- [ ] Show the test output and one real run.

## Out of scope

Rendering audio (CIT-21, CIT-22).

## Human gate

The owner fills in the sheet. Claude then reveals the key, records the verdict in `docs/benchmarks/M0.md`, and updates `docs/MODELS.md` (podcast voices: Accepted or Replaced). If the owner wants the comparison with their final host picks, Claude re-renders the 2-minute scripts with `--hosts-dir <workDir>/voices/hosts` first and re-runs the sheet.

## Comments

### 2026-11-08T03:32:46Z · Muhammad Hasham Qazi

**Review: code passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. Typecheck clean; 100/100 tests pass (run by Claude outside the sandbox). Codex couldn't run the script in its sandbox (`uv_os_get_passwd ENOMEM`), so Claude ran it: 3 blind samples written, key in `C:\Citadex\spike-work\voices\bakeoff\blind\key.json`, sheet in `spikes/results/voices-bakeoff-2026-11-08.md`. Commit `29d4a19`.

Samples use the provisional host clips. Minor: the sheet's durations match those in `docs/benchmarks/M0.md`, so the owner should fill in the sheet before reading the bake-off sections there.

**Waiting for the owner (human gate):** listen and fill in the sheet. Then Claude reveals the key and records the verdict.

### 2026-11-08T10:31:40Z · Muhammad Hasham Qazi

**Verdict recorded.** The owner preferred sample 1 = **VibeVoice 1.5B** (sample 2 = MOSS-TTSD). `docs/MODELS.md`: podcast voices Accepted = VibeVoice 1.5B; MOSS-TTSD moved to Rejected (over the VRAM rule, 10-minute render timed out, lost the blind test). Re-rendered the 2-minute script with the owner's final hosts: RTF 0.29, peak 9,090 MiB total, under the rule. ROADMAP M0 podcast-voice check ticked.
