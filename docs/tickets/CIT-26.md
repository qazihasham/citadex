---
id: CIT-26
title: "M0 · Voice library candidates and names"
status: Done
labels: [Feature, human-gate, pipeline, spike]
milestone: M0
parent: CIT-25
blocked_by: []
blocks: [CIT-29]
related: [CIT-9, CIT-27]
duplicate_of: null
created: 2026-11-08T11:56:42Z
started: 2026-11-08T11:57:46Z
completed: 2026-11-08T14:37:08Z
canceled: null
updated: 2026-11-08T14:37:08Z
---

# M0 · Voice library candidates and names

## Goal

Make candidate Voices for the six new Voice library slots with Qwen3-TTS VoiceDesign, and a listening sheet where the owner picks one per slot and approves the proposed names. Spec: CIT-25.

## Facts (checked by Claude on 2026-11-08)

* Reuse CIT-9's VoiceDesign code (`spikes/src/voices-design.ts`, `scripts/voices-design.ts`): same model (`<modelsDir>/audio/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF`), `--task vdes --instruct <description>`, same passage from `spikes/voices/hosts.json`, `--language en`, seeds 1, 2, 3.
* The two Voices already picked are fixed and not re-rendered: design-A-1 → **Maya** ("Female, late twenties, warm and upbeat, curious") and design-B-2 → **Theo** ("Male, late twenties to early thirties, friendly and relaxed, a little playful"). Clips in `<workDir>/voices/hosts/A.wav` and `B.wav`.
* The six new slots (proposed name: VoiceDesign description), each ending "conversational … English" as written:
  * **Jess**: "Female, late twenties, bright and energetic, quick-witted, conversational neutral American English."
  * **Nora**: "Female, early thirties, calm and warm, slightly lower pitch, thoughtful, conversational neutral American English."
  * **Sam**: "Male, late twenties, upbeat and expressive, enthusiastic, conversational neutral American English."
  * **Ethan**: "Male, early thirties, warm and steady, slightly deeper voice, thoughtful, conversational neutral American English."
  * **Isla**: "Female, late twenties to early thirties, warm and articulate, friendly, conversational Southern British English."
  * **Oliver**: "Male, late twenties to early thirties, friendly and witty, relaxed, conversational Southern British English."
* Keep the slots in a data file next to `hosts.json`, not hard-coded.

## Acceptance criteria

- [ ] `npm run voices:library` renders 3 seeds per new slot to `<workDir>/voices/library-candidates/<name>-<seed>.wav` (18 clips), recording wall time, audio length and peak VRAM per clip (spike `voices-library`).
- [ ] `spikes/results/voices-library-<date>.md` lists the two fixed Voices first (marked "already picked"), then every candidate: proposed name, description, seed, duration, full path, and blank columns "Pick (one per name)" and "Rename to (optional)".
- [ ] Unit tests for the slot data loading and the sheet builder.
- [ ] Show the test output. Claude runs the GPU renders.

## Out of scope

Preview clips and the catalogue (next ticket).

## Human gate

The owner picks one clip per slot and approves or changes the names. Claude records the picks in `docs/benchmarks/M0.md`.

## Comments

### 2026-11-08T12:04:04Z · Muhammad Hasham Qazi

**Review: code passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. Typecheck clean; 102/102 tests pass (run by Claude outside the sandbox).

Claude ran the renders: 18 clips (12.6–18.0 s), at most 20.8 s wall time and 3,996 MiB peak VRAM above baseline per clip. Listening sheet: `spikes/results/voices-library-2026-11-08.md`. Commit in the next line.

**Waiting for the owner (human gate):** pick one clip per name and approve or rename.

### 2026-11-08T14:37:08Z · Muhammad Hasham Qazi

**Owner's picks recorded (2026-11-08):** Ethan-1 (good), Sam-2 (good), Oliver-1 (decent; Oliver-2 okay-ish, Oliver-3 meh), Nora-3 (decent-ish), Isla-1 (okay-ish). Jess: none, all three too high-pitched. Recorded in `docs/benchmarks/M0.md`. The library starts with 7 Voices (with Maya and Theo). A second round (a lower-pitched Jess, alternative Nora and Isla) is being rendered for the owner to check; picks from it get added later as data.
