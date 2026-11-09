---
id: CIT-20
title: "M0 · Render Qwen3-TTS preset voices and pick the two hosts"
status: Done
labels: [Feature, human-gate, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-9]
blocks: [CIT-21, CIT-22]
related: []
duplicate_of: null
created: 2026-11-07T23:49:27Z
started: 2026-11-08T02:04:19Z
completed: 2026-11-08T10:31:40Z
canceled: null
updated: 2026-11-08T10:31:40Z
---

# M0 · Render Qwen3-TTS preset voices and pick the two hosts

## Goal

Render every Qwen3-TTS CustomVoice preset reading the same passage, then the owner picks one clip per host from these and from CIT-9's designed voices.

## Facts

* Model: `<modelsDir>/audio/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF/qwen3-tts-12hz-1.7b-customvoice-q8_0.gguf`, family `qwen3_tts`, task `tts`.
* Presets (`voice_id` enum in `models/_tools/audio.cpp/model_specs/qwen3_tts.json`): aiden, dylan, eric, ono_anna, ryan, serena, sohee, uncle_fu, vivian. The CLI flag is `--voice-id <id>` (audio.cpp README).
* Use the same passage as CIT-9 (`spikes/voices/hosts.json`), with `language` English.

## Acceptance criteria

- [ ] `npm run voices:presets` renders all nine presets into `<workDir>/voices/candidates/preset-<id>.wav`, with wall time and peak VRAM recorded (spike `voices-presets`).
- [ ] `spikes/results/voices-candidates-<date>.md` lists every candidate clip from CIT-9 and this ticket (name, model, file path) as a listening sheet with a blank "pick" column for Host A and Host B.
- [ ] Show the output.

## Human gate

The owner listens and picks one clip per host, or asks for new descriptions. Claude records the choice in `docs/benchmarks/M0.md` and copies the picks to `<workDir>/voices/hosts/A.wav` and `B.wav`.

## Comments

### 2026-11-08T02:09:25Z · Muhammad Hasham Qazi

Code review passed (Codex `gpt-6-luna` high, first attempt). Claude ran the GPU steps because `tsx` hits ENOMEM in the sandbox.

- All nine presets rendered: 14–20 s each, about 5 s wall time, +3.5–4.1 GB VRAM.
- Listening sheet with all 15 candidates (6 designed, 9 presets): `spikes/results/voices-candidates-2026-11-08.md`. Files are in `C:\Citadex\spike-work\voices\candidates\`.
- Tests: 92/92.

**Waiting on the owner (human gate):** pick one clip for Host A and one for Host B. This stays In Review until then.

### 2026-11-08T10:31:39Z · Muhammad Hasham Qazi

**Owner's pick recorded.** Host A = `design-A-1`, Host B = `design-B-2` (both VoiceDesign). They're copied to `C:\Citadex\spike-work\voices\hosts\A.wav` and `B.wav` and recorded in `docs/benchmarks/M0.md`. Code commit `d41bcca` (earlier); docs commit in the next push.
