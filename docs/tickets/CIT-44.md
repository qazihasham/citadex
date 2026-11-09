---
id: CIT-44
title: "M0 · Voice library round 2: add Jess, replace Isla and Nora"
status: Done
labels: [Improvement, data, spike]
milestone: M0
parent: CIT-25
blocked_by: []
blocks: []
related: [CIT-29, CIT-39, CIT-45]
duplicate_of: null
created: 2026-11-08T19:39:06Z
started: 2026-11-08T19:39:50Z
completed: 2026-11-08T19:43:54Z
canceled: null
updated: 2026-11-08T19:43:54Z
---

# M0 · Voice library round 2: add Jess, replace Isla and Nora

## Goal

Put the owner's round-2 Voice picks into the Voice library, so the library has 8 Voices and the app ships them.

## Facts

* The owner picked these on 2026-11-09 from `spikes/results/voices-library-round2-2026-11-08.md`. The sheet's rule is at most one pick per name, and a pick replaces the current one.
  * **Jess** (new): `library-candidates-r2/Jess-r2-2.wav`. Description: "Warm and lively, relaxed · American".
  * **Isla** (replaces Isla-1): `library-candidates-r2/Isla-4.wav`. Description stays "Warm and articulate · British".
  * **Nora** (replaces Nora-3): `library-candidates-r2/Nora-r2-3.wav`. New description: "Calm and grounded, low and clear · American".
* Clips live in `C:\Citadex\spike-work\voices\`. Picks file: `spikes/voices/library-picks.json`. Build: `npm run voices:library:build` in `spikes/` (CIT-29). The build renders each Voice's preview on the GPU.
* The app reads `app/resources/voices/catalogue.json` (CIT-39). Tests currently expect 7 Voices: `app/src/main/index.test.ts`, `app/src/main/ipc.test.ts`.
* Voice ids keep their order. Jess goes last: theo, maya, ethan, isla, sam, nora, oliver, jess. The Default Line-up (theo, maya, ethan, isla) doesn't change.

## Acceptance criteria

- [ ] `library-picks.json` has the 8 Voices above, with the new sources and descriptions.
- [ ] Spike and app tests expect 8 Voices in that order. `npm run check` passes in `app/` and the spike tests pass in `spikes/`, once the rebuilt catalogue is copied in.
- [ ] (Reviewer) The build is re-run, the built library is copied to `app/resources/voices/`, and Settings › Voice library shows 8 Voices with working previews.

## Out of scope

Fixing voice cracking (see the stability sweep ticket). New Voice designs.

## Agent notes

The GPU build and the copy of WAV files into `app/resources/voices/` are run by the reviewer; report them as not run. App tests that count Voices will fail until that copy happens. That's expected, so say which ones.

## Comments

### 2026-11-08T19:43:54Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run. Commit `16e3315`.

* Picks: Jess (Jess-r2-2) added last; Isla is now Isla-4 and Nora is Nora-r2-3, with the new description.
* Reviewer: re-ran `voices:library:build`. The build skips Voices that already have a preview, so I deleted Isla's and Nora's old previews and re-rendered them (peak about 6 GB). Then I copied the library to `app/resources/voices/`.
* Tests: app `npm run check` 118 passed; spikes 119 passed.
* Preview pitch against reference: Isla 222→247 Hz, Nora 129→143 Hz, Jess 236→286 Hz. Jess drifts up, the same VibeVoice drift seen for Theo and Oliver (see CIT-45).
