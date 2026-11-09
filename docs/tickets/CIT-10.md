---
id: CIT-10
title: "M0 · Bake-off test scripts and per-model text converter"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: []
blocks: [CIT-21, CIT-22]
related: [CIT-16]
duplicate_of: null
created: 2026-11-07T20:44:58Z
started: 2026-11-08T01:19:38Z
completed: 2026-11-08T01:24:05Z
canceled: null
updated: 2026-11-08T01:24:05Z
---

# M0 · Bake-off test scripts and per-model text converter

## Goal

Write the two test dialogues for the podcast voice bake-off, plus a converter that turns one neutral script format into each dialogue model's input. No GPU needed.

## Facts

* Hosts: A leads and explains, B asks and reacts (see CIT-9 / `spikes/voices/hosts.json`).
* **MOSS-TTSD** (audio.cpp `docs/models/moss_ttsd.md`, v0.9.4): positional speaker tags inline, `[S1] … [S2] …`. Rendered in one take, not chunked: "a dialogue cannot \[be chunked\], because which speaker a fragment belongs to…". Cloning uses `--request-option voice_samples=a.wav,b.wav` plus `--request-option "reference_text=[S1] … [S2] …"` (what the reference clips say), with `--task clon`.
* **VibeVoice** (spec `models/_tools/audio.cpp/model_specs/vibevoice.json`): `voice_samples` is "comma-separated reference WAV paths ordered by speaker ID". Text format, confirmed in audio.cpp v0.9.4 `src/models/vibevoice/tokenizer_text.cpp`: one line per turn matching `^Speaker\s+(\d+)\s*:\s*(.*)$` (case-insensitive). Numbering may start at 0 or 1 (it is normalised so the lowest becomes 0), and the order matches `voice_samples`. A prompt with no such lines is an error.

## Acceptance criteria

- [ ] `spikes/voices/scripts/two-host-2min.json` (about 300 words) and `two-host-10min.json` (at least 1,500 words) in one neutral format: a list of `{ speaker: "A" | "B", text }`. Natural conversation with fillers, one interruption, one number ("37 percent") and one fictional name.
- [ ] `spikes/src/dialogue.ts` converts that format to MOSS-TTSD text and to VibeVoice text, with unit tests for both, including word count and estimated duration at about 180 words per minute.
- [ ] `npx vitest run --reporter=dot` passes. Show the output.

## Out of scope

Rendering audio (CIT-21, CIT-22).

## Comments

### 2026-11-08T01:24:04Z · Muhammad Hasham Qazi

Review passed (first attempt, Codex `gpt-6-luna` high).

- Scripts: 2-minute 328 words / 10 turns; 10-minute 2,362 words / 49 turns (about 13 minutes at 180 wpm). Both include "37 percent", a broken-off turn ("—") and a fictional name (Mara). The topic is a fictional nap-and-memory study, written as natural banter.
- `src/dialogue.ts`: `toMossText` (`[S1]`/`[S2]` inline), `toVibeVoiceText` (one `Speaker N:` line per turn, matching audio.cpp's parser regex), `wordCount`, `estimatedMinutes`.
- Tests: 80/80. Typecheck clean.
