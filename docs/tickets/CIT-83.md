---
id: CIT-83
title: "M1 · Deep Dive voicing stage: VibeVoice in Host order, audio and transcript assembled"
status: Todo
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-52, CIT-53, CIT-82, CIT-125]
blocks: [CIT-84]
related: [CIT-43, CIT-118]
duplicate_of: null
created: 2026-11-08T22:19:00Z
started: null
completed: null
canceled: null
updated: 2026-11-09T19:52:00Z
---

# M1 · Deep Dive voicing stage: VibeVoice in Host order, audio and transcript assembled

## What to build

The Deep Dive job's audio stages:

1. **Voicing:** voice the grounded script with the VibeVoice model and settings chosen in M0 (CIT-52, CIT-53), through the scheduler with the LLM unloaded first. Host N becomes `Speaker N`, the Voices' clips go in Host order as `voice_samples`, and the text keeps real newlines (no batch-text file). Long scripts are voiced in chunks if M0 shows that's needed.
2. **Assembly:** assemble the audio, plus a transcript whose lines carry Host names, citations and start times.
3. **Artifact:** save a podcast Artifact with its Line-up snapshot and verification report, and count it as Notebook activity.

This covers the voicing half of CIT-43.

## Acceptance criteria

- [ ] An audio.cpp adapter builds arguments and parses results; unit tests cover it. Stage tests with a fake engine check Host order, the Speaker mapping, assembly and resume.
- [ ] (Reviewer) A real 5-minute and a real 15-minute episode, with timings and peak VRAM recorded in `docs/benchmarks/` against the VISION time target and the GPU rule.

## Comments

None.
