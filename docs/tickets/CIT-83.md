---
id: CIT-83
title: "M1 · Deep Dive voicing stage: Higgs per Host, audio and transcript assembled"
status: Todo
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-52, CIT-53, CIT-82, CIT-125, CIT-162, CIT-163]
blocks: [CIT-84]
related: [CIT-43, CIT-118]
duplicate_of: null
created: 2026-11-08T22:19:00Z
started: null
completed: null
canceled: null
updated: 2026-11-10T22:07:12Z
---

# M1 · Deep Dive voicing stage: Higgs per Host, audio and transcript assembled

## What to build

The Deep Dive job's audio stages:

1. **Voicing:** voice the grounded script with Higgs Audio v3 4B Q8_0 (`docs/MODELS.md`), through the scheduler with the LLM unloaded first. Higgs clones one speaker per request, so each Host's turns are voiced in one batch request with that Host's Voice reference clip and its transcript. A turn that runs away is retried with the next seed.
2. **Assembly:** join the turns in script order, and build a transcript whose lines carry Host names, citations and start times.
3. **Artifact:** save a podcast Artifact with its Line-up snapshot and verification report, and count it as Notebook activity.

This covers the voicing half of CIT-43.

## Facts (audio.cpp v0.9.4, checked in the M0 renders; `docs/benchmarks/M0.md` › Higgs)

- Model folder: `models/audio/Higgs-Audio-v3-TTS-4B-GGUF` (Q8_0). PATH must include `<audio.cpp>/cudart-runtime`.
- One request per Host:
  `audiocpp_cli --task tts --family higgs_audio_tts --model <folder> --backend cuda --voice-ref <reference.wav> --reference-text <its transcript> --request-option seed=<n> --batch-text-dir <dir of NNN.txt, one per turn> --batch-merge-audio concat --batch-manifest-out <manifest.json> --out <host.wav>`
- The manifest's `requests[]` gives each turn's `id` (file stem) and `samples`, in order. That lets the concatenated WAV be split back into turns.
- Turns are joined in script order with a 0.3 s gap.
- **Runaway:** a turn can fail to reach end-of-clip and hit `max_tokens`, which makes the request fail. Seeds in order 11 → 23 → 7 completed every M0 script. If all seeds fail, the stage fails with a clear error.
- **Voice reference:** each Voice needs a reference clip (about 15 s, cut at a sentence end) **and its exact transcript**. The Voice catalogue gets a reference-transcript field for this.
- **Run-on:** a turn can also keep talking after its text ends (seen in 3 of 9 Voice previews: about 10 extra seconds). Treat a turn longer than `words / 2 + 2` seconds as a failed seed (the same guard as CIT-162).
- Measured: peak 7.0 GB VRAM; RTF 0.37 (2 Hosts) and 0.45 (4 Hosts) on a free card.

## Acceptance criteria

- [ ] An audio.cpp Higgs adapter builds the arguments above and parses the manifest; unit tests cover it.
- [ ] Stage tests with a fake engine check: one request per Host with that Voice's clip and transcript; turns rejoined in script order; seed retry on a failed request; a clear error after the last seed; resume after a crash skips Hosts already voiced.
- [ ] (Reviewer) A real 5-minute and a real 15-minute episode, with timings and peak VRAM recorded in `docs/benchmarks/` against the VISION time target and the GPU rule.

## Out of scope

Choosing or replacing the Voices themselves; the Podcast view (CIT-84).

## Comments

### 2026-11-10T22:07:12Z · Claude Code

Rewritten for Higgs Audio v3 4B BF16, which the owner picked over VibeVoice on 2026-11-11 (CIT-118, `docs/MODELS.md`). Was "VibeVoice in Host order".
