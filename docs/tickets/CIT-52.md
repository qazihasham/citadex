---
id: CIT-52
title: "M0 · Stability sweep round 2: combined settings and any VibeVoice model"
status: Done
labels: [Improvement, spike]
milestone: M0
parent: CIT-25
blocked_by: []
blocks: [CIT-83]
related: [CIT-45, CIT-54]
duplicate_of: null
created: 2026-11-08T21:57:02Z
started: 2026-11-08T22:20:04Z
completed: 2026-11-08T22:25:19Z
canceled: null
updated: 2026-11-08T22:25:20Z
---

# M0 · Stability sweep round 2: combined settings and any VibeVoice model

## Goal

Extend the stability sweep (CIT-45) so it can combine the settings that helped and render with any VibeVoice model folder. That lets the 1.5B and a quantized 7B be compared on the same scripts.

## Facts

* **Owner's verdict on** CIT-45 **(2026-11-09):** `base` is atrocious; `steps40`, `cfg2`, `sample` and `trim10` are okay-ish. What's left goes wrong at speaker changes or when a Voice itself is wonky.
* **Reference clips matter:** the blind `sample-1` (design-A-2 + design-B-1, 13.8 s and 14.9 s) sounded good even with the Voices swapped. Those clips are in `C:\Citadex\spike-work\voices\hosts-provisional\` (A.wav, B.wav).
* The 7B is prepared in the sibling ticket "Quantize VibeVoice 7B". Its GGUF folders are passed in by path.

## Acceptance criteria

- [ ] New variants:
  * `combo`: steps 40, guidance 2.0, references trimmed to 10 s.
  * `combo-sample`: `combo` plus `do_sample=true`, temperature 0.9, top_p 0.95.
- [ ] `--model <folder>` selects the VibeVoice GGUF folder (default: 1.5B), and `--tag <name>` goes into each render id and output file name (`<case>-<variant>-<tag>.wav`), so runs with different models don't overwrite each other.
- [ ] `--voices provisional` uses the two `hosts-provisional` clips for the 2-Host case. The default stays the Voice library's Line-up.
- [ ] Results and the listening sheet merge by render id, as before.
- [ ] Unit tests cover the new variants, options and ids, and spike tests pass.

## Out of scope

Quantizing the 7B. Changing the app.

## Comments

### 2026-11-08T22:25:18Z · Muhammad Hasham Qazi

Review passed. Variants `combo` and `combo-sample`, `--variant` (repeatable), `--model`, `--tag` and `--voices provisional` all match the ticket. The model folder and tag are recorded on each result. tsc is clean; voices-stability tests 6/6 pass. One fix round (ephemeral) moved stray imports to the top of the file.

Model: gpt-6-luna, effort high. Commit: e4a2d6e.

The GPU renders (1.5B combo with library and provisional voices) run next. Their listening verdict belongs to the M0 "More Hosts" gate.
