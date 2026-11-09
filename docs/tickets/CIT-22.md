---
id: CIT-22
title: "M0 · Render the bake-off scripts with VibeVoice 1.5B"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-10, CIT-20]
blocks: [CIT-23]
related: [CIT-21, CIT-25, CIT-27, CIT-29, CIT-34, CIT-43]
duplicate_of: null
created: 2026-11-07T23:50:16Z
started: 2026-11-08T03:19:12Z
completed: 2026-11-08T03:27:37Z
canceled: null
updated: 2026-11-08T11:59:55Z
---

# M0 · Render the bake-off scripts with VibeVoice 1.5B

## Goal

Voice both bake-off scripts with VibeVoice 1.5B, cloning the same two host clips as MOSS-TTSD, measured the same way (CIT-21), so the owner can compare the two models blind.

## Facts (checked by Claude on 2026-11-08)

* Model folder: `<modelsDir>/audio/VibeVoice-1.5B-GGUF` (file `vibevoice-1.5b-q8_0.gguf`, 3.2 GB), family `vibevoice`, task `tts`.
* Command: `audiocpp_cli --task tts --family vibevoice --model <folder> --backend cuda --request-option voice_samples=<A.wav>,<B.wav> --request-option seed=7 --text "<Speaker 1:/Speaker 2: script>" --out <wav>`. `voice_samples` is ordered by speaker (A = Speaker 1, B = Speaker 2). Keep the defaults (`guidance_scale` 1.3, diffusion steps from the checkpoint).
* Script text comes from `toVibeVoiceText()` in `src/dialogue.ts` (one `Speaker N:` line per turn). Pass it with `--text`, keeping real line breaks. Do **not** use `--batch-text-file`: for `.txt` files audio.cpp joins all lines into one paragraph (`normalize_text_as_paragraph` in `app/cli/batch.cpp`, v0.9.4). Apply the same 32,767-character command-line length check as CIT-21.
* Put the audio.cpp `dllDirs` from the lock file on PATH (as CIT-21 does); without them the exe exits with code 127.
* Mirror CIT-21: same `--hosts-dir` and `--only` options, same result fields, output to `<workDir>/voices/bakeoff/vibevoice-2min.wav` and `vibevoice-10min.wav`.

## Acceptance criteria

- [ ] `npm run bakeoff:vibevoice -- [--hosts-dir <dir>] [--only 2min|10min]` renders both files.
- [ ] The result (spike `bakeoff-vibevoice`) records the same fields as `bakeoff-moss`.
- [ ] Unit tests for the argument builder (voice-sample order, multi-line text handling).
- [ ] Show the test output. Claude runs the GPU renders.

## Out of scope

The listening sheet (CIT-23).

## Comments

### 2026-11-08T03:27:36Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. Typecheck clean; 96/96 tests pass (run by Claude outside the sandbox; Codex's two `server.test.ts` timeouts are the known sandbox tree-kill limit).

GPU renders run by Claude with the provisional host clips:
- 2-minute: 102.4 s of audio in 48.5 s (RTF 0.47). Peak 7,548 MiB above baseline, 8,055 MiB total.
- 10-minute: 741.9 s of audio in 196.8 s (RTF 0.27). Peak 4,633 MiB above baseline, 5,140 MiB total.
Both are under the 10.5 GB rule.

Numbers are in `docs/benchmarks/M0.md`, with a comparison against MOSS-TTSD. Commits `f8fcf54` (code + results) and `b754be9` (docs).
Still to do: re-render with the owner's final host picks for the blind listening sheet (CIT-23).
