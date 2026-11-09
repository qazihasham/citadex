---
id: CIT-53
title: "M0 · Quantize VibeVoice 7B for audio.cpp (Q6_K, Q5_K) and measure peak VRAM"
status: Done
labels: [Feature, human-gate, spike]
milestone: M0
parent: CIT-25
blocked_by: []
blocks: [CIT-83]
related: [CIT-54, CIT-118]
duplicate_of: null
created: 2026-11-08T21:57:04Z
started: 2026-11-08T23:14:38Z
completed: 2026-11-09T19:52:00Z
canceled: null
updated: 2026-11-09T19:52:00Z
---

# M0 · Quantize VibeVoice 7B for audio.cpp (Q6_K, Q5_K) and measure peak VRAM

## Goal

Make Q6_K and Q5_K builds of VibeVoice 7B with audio.cpp's own converter, keeping the sensitive parts at higher precision. Measure whether they fit the GPU rule and whether the owner hears them as clearly better than 1.5B.

## Facts (looked up 2026-11-09)

* **Source weights:** `vibevoice/VibeVoice-7B` (MIT), 10 safetensors shards totalling 18.7 GB. Claude downloads them to `D:\Desktop\Local NotebookLM\models\audio\VibeVoice-7B-src\`; delete the folder after the conversion is accepted.
* **The official audio.cpp 7B build** (`audio-cpp/VibeVoice-7B-GGUF`) is Q8_0 only: a 10.6 GB file with about 13.3 GB peak (its model card, RTX 5090). That's too big for this 12 GB card.
* **Converter:** `C:\Citadex\runtimes\audio.cpp\v0.9.4\audiocpp_gguf.exe` with `--input <weights> --output <gguf> --type <q6_k|q5_k|q8_0…> --family vibevoice`. Use `--keep-type <tensor-prefix>*=<type>` to hold chosen tensors at a higher type.
* **What to keep higher:**
  * Quantize only the language-model backbone.
  * Keep at `q8_0` the acoustic and semantic tokenizers (the speech decoder), the diffusion prediction head and the connectors.
  * Community reports say low quantization breaks the decoder first, so nothing below Q4.
  * Find the exact tensor prefixes in `model.safetensors.index.json`.
* **GPU rule (VISION):** peak at most 10.5 GB, and up to 10.7 GB is accepted for a clearly better podcast voice model.

## Acceptance criteria

- [ ] A repeatable spike command, or documented steps in `spikes/README.md`, builds `models/audio/VibeVoice-7B-Q6_K-GGUF/` and `models/audio/VibeVoice-7B-Q5_K-GGUF/`, each with its GGUF and the package metadata audio.cpp needs to load it.
- [ ] (Reviewer) Each build loads in audio.cpp and renders `two-host-2min` and `four-host-2min` through the round-2 sweep with the `combo` settings. Record peak VRAM and RTF.
- [ ] (Reviewer) Results go into `docs/benchmarks/M0.md`. The owner listens against the 1.5B renders (human gate).

## Out of scope

Changing the app. Q4 and lower.

## Comments

### 2026-11-09T00:11:32Z · Muhammad Hasham Qazi

Review: build passed, committed b17ff28 (gpt-6-luna, effort high, one run).

- Q6_K 9.00 GB, Q5_K 8.13 GB; backbone projections at q6_k/q5_k, rest q8_0, with biases, norms and conv kernels kept at BF16/F16 because the converter can't k-quantize them. Same model spec and sidecars as the 1.5B.
- Renders (reviewer, combo and combo-sample, 2 and 4 Hosts): peak about 11.5 GB for both builds, over the 10.5 GB rule. RTF about 0.93, against 0.39 for 1.5B. Numbers are in docs/benchmarks/M0.md.
- Waiting on the owner's listening verdict (human gate). The source weights stay until then.

### 2026-11-09T19:52:00Z · Muhammad Hasham Qazi

**Owner's listening verdict (2026-11-10):** 7B sounds better than 1.5B. The remaining gripes are with the Voices' design, which the owner will improve later. Both builds still break the GPU rule (about 11.5 GB peak). CIT-118 tries to bring 7B under 10.7 GB; until it does, the voicing stage (CIT-83) uses 1.5B. Source weights and both builds are kept for CIT-118.
