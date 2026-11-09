---
id: CIT-21
title: "M0 · Render the bake-off scripts with MOSS-TTSD"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-10, CIT-20]
blocks: [CIT-23]
related: [CIT-22]
duplicate_of: null
created: 2026-11-07T23:50:15Z
started: 2026-11-08T02:09:52Z
completed: 2026-11-08T03:17:25Z
canceled: null
updated: 2026-11-08T03:17:25Z
---

# M0 · Render the bake-off scripts with MOSS-TTSD

## Goal

Voice both test scripts with MOSS-TTSD using the chosen host clips, and measure VRAM, the main risk for this model.

## Facts

* Model folder: `<modelsDir>/audio/MOSS-TTSD-GGUF/` (file `moss_ttsd_q4_k_codec_f16.gguf`, 10.2 GB). audio.cpp's example passes the folder to `--model`.
* Command shape (audio.cpp `docs/models/moss_ttsd.md`): `audiocpp_cli --task clon --family moss_ttsd --model <dir> --backend cuda --request-option voice_samples=<A.wav>,<B.wav> --request-option "reference_text=[S1] … [S2] …" --text "<[S1]/[S2] script>" --out <wav>`. The `language` option takes a full name ("English").
* Host clips: `<workDir>/voices/hosts/A.wav` and `B.wav` (from CIT-20); their transcript is the passage in `spikes/voices/hosts.json`.
* Known risks: about 10.1 GiB VRAM on short clips in the reference port, close to the 10.5 GB rule, and speaker drift over many turns.

## Acceptance criteria

- [ ] `npm run bakeoff:moss` renders the 2-minute and 10-minute scripts (from CIT-10's converter) to `<workDir>/voices/bakeoff/moss-2min.wav` and `moss-10min.wav`.
- [ ] The result (spike `bakeoff-moss`) records per render: exact command, wall time, audio length, real-time factor, peak VRAM minus baseline, and a flag if the peak is over 10.5 GB or the render fails. If the 10-minute render fails, record the error. Don't work around it.
- [ ] Show the output.

## Comments

### 2026-11-08T03:17:24Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. Typecheck clean; 94/94 tests pass (run by Claude outside the sandbox).

GPU renders run by Claude with the provisional host clips (`hosts-provisional`):
- 2-minute script: 115.4 s of audio in 136.9 s (RTF 1.19). Peak VRAM 10,799 MiB above baseline, 11,840 MiB total: **over the 10.5 GB rule**.
- 10-minute script: **timed out after 60 min**. Peak 11,780 MiB total, also over the rule. Recorded as a failure, as the ticket says; not worked around.

Numbers are in `docs/benchmarks/M0.md`. Commits `f022866` (code + results) and `73bf7fe` (docs).
Still to do: re-render the 2-minute script with the owner's final host picks for the blind listening sheet (CIT-23).
