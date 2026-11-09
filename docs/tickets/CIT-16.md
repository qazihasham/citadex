---
id: CIT-16
title: "M0 · Smoke-test audio.cpp with Chatterbox Turbo"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-6]
blocks: [CIT-9]
related: [CIT-10]
duplicate_of: null
created: 2026-11-07T22:43:39Z
started: 2026-11-08T00:38:30Z
completed: 2026-11-08T01:00:26Z
canceled: null
updated: 2026-11-08T01:00:26Z
---

# M0 · Smoke-test audio.cpp with Chatterbox Turbo

## Goal

Prove audio.cpp v0.9.4's CLI from CIT-6 voices one English sentence on the GPU.

## Facts (looked up 2026-11-08, from the audio.cpp v0.9.4 README)

* CLI: `audiocpp_cli.exe` under `<runtimesDir>/audio.cpp/v0.9.4/` (check the unzip layout).
* Command shape: `audiocpp_cli --task tts --family chatterbox_turbo --model <path> --backend cuda --text "<sentence>" --out <wav>`. Always pass `--family`; without it startup is slow. Chatterbox Turbo has a built-in voice, so no `--voice-ref` is needed.
* Model: `<modelsDir>/audio/Chatterbox-Turbo-GGUF/chatterbox-turbo-q8_0.gguf`. Check whether `--model` takes the file or its folder with `audiocpp_cli --family chatterbox_turbo --model <path> --help`, and report which.
* Spec for reference: `models/_tools/audio.cpp/model_specs/chatterbox_turbo.json` (read only).

## Acceptance criteria

- [ ] `npm run smoke:audio` voices "Citadex is running audio locally on this machine." to `<workDir>/smoke/chatterbox.wav`.
- [ ] The result (spike `smoke-audio`) records: exact command line, wall time, audio duration, real-time factor, peak VRAM minus baseline, and VRAM after exit (within 300 MiB of the baseline).
- [ ] Show the output.

## Out of scope

Voice design and the dialogue bake-off (CIT-9, CIT-10).

## Comments

### 2026-11-08T01:00:26Z · Muhammad Hasham Qazi

Review passed after one fix.

- **Implementer:** Codex `gpt-6-luna` high, then one fresh fix run. The fix: the unpack-folder path fell back to the newest folder in `%TEMP%\audiocpp-gguf`, which belonged to another model. It now parses the CLI's `model_root=` line.
- **Real GPU run (Claude):** 2.96 s of audio, wall time 3.8 s on a repeat run (RTF 1.3) and 10.8 s on the cold first run. Peak VRAM +1.7 GB, back to baseline after exit. Unpack folder 1.4 MB.
- **Facts confirmed:** `--model` takes the model folder; Chatterbox Turbo has a built-in voice only.
- Tests: 69/69. Typecheck clean. Numbers are in `docs/benchmarks/M0.md`.

Commit: see git log `CIT-16`.
