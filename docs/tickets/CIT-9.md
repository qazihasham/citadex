---
id: CIT-9
title: "M0 · Design candidate host voices with Qwen3-TTS VoiceDesign"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-6, CIT-16]
blocks: [CIT-20]
related: [CIT-26]
duplicate_of: null
created: 2026-11-07T20:44:34Z
started: 2026-11-08T01:58:53Z
completed: 2026-11-08T02:04:18Z
canceled: null
updated: 2026-11-08T11:56:43Z
---

# M0 · Design candidate host voices with Qwen3-TTS VoiceDesign

## Goal

Create candidate voices for the two podcast hosts from text descriptions, saved as short reference clips. The owner then picks one per host from these and from the presets in CIT-20.

## Facts

* Personas follow the NotebookLM Deep Dive pattern: two friendly co-hosts in quick back-and-forth, one leading and explaining, the other asking the listener's questions and reacting. Don't imitate NotebookLM's voices or any real person. English only.
* Model: `<modelsDir>/audio/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf`, family `qwen3_tts`, through `audiocpp_cli` (CIT-16 shows the working command shape).
* The audio.cpp spec (`models/_tools/audio.cpp/model_specs/qwen3_tts.json`) lists the task `design` and a request option `instruct` (the voice description). The CLI task name is `vdes` in the audio.cpp README. Confirm with `audiocpp_cli --task vdes --family qwen3_tts --model <path> --help | findstr /i "instruct text out"`.

## Acceptance criteria

- [ ] `spikes/voices/hosts.json` holds the two personas and their descriptions:
  * **Host A (leads):** female, late 20s, warm and upbeat, curious, conversational neutral American English, natural pace with energy.
  * **Host B (asks and reacts):** male, late 20s to early 30s, friendly and relaxed, a little playful, conversational neutral American English.
- [ ] `npm run voices:design` makes 3 clips per host, 10–15 seconds each, all reading the same short neutral passage (in `hosts.json`), into `<workDir>/voices/candidates/design-<host>-<n>.wav`, with fixed seeds recorded so a clip can be remade.
- [ ] The result (spike `voices-design`) records wall time and peak VRAM per clip, and lists every file.
- [ ] Show the output.

## Out of scope

CustomVoice presets (CIT-20); choosing the clips (the owner, in CIT-20).

## Comments

### 2026-11-08T02:04:17Z · Muhammad Hasham Qazi

Review passed (first attempt, Codex `gpt-6-luna` high). Claude ran the GPU step because `tsx` hit ENOMEM in the sandbox.

Six candidate clips in `C:\Citadex\spike-work\voices\candidates\`:

| Clip | Length | Wall time | Peak VRAM above baseline |
| --- | --- | --- | --- |
| design-A-1 | 16.8 s | 22.9 s (cold load) | 3.7 GB |
| design-A-2 | 13.8 s | 4.9 s | 3.5 GB |
| design-A-3 | 13.0 s | 4.7 s | 3.4 GB |
| design-B-1 | 14.9 s | 4.9 s | 3.6 GB |
| design-B-2 | 18.1 s | 5.5 s | 3.9 GB |
| design-B-3 | 16.3 s | 5.1 s | 3.7 GB |

**Deviation, accepted:** three clips are longer than 10–15 s. The 38-word passage Claude specified reads at 13–18 s; longer references are fine for cloning. Tests: 90/90. The owner picks in CIT-20. Commit `978a1a8`.
