---
id: CIT-45
title: "M0 · VibeVoice stability sweep: settings against voice cracking and blending"
status: Done
labels: [Bug, human-gate, spike]
milestone: M0
parent: CIT-25
blocked_by: []
blocks: []
related: [CIT-34, CIT-44, CIT-52]
duplicate_of: null
created: 2026-11-08T19:39:24Z
started: 2026-11-08T19:44:20Z
completed: 2026-11-08T21:55:33Z
canceled: null
updated: 2026-11-08T21:57:03Z
---

# M0 · VibeVoice stability sweep: settings against voice cracking and blending

## Goal

Render the same 2- and 4-Host scripts under a few VibeVoice settings, so the owner can hear whether any of them removes the voice cracking and blending heard in the CIT-34 renders.

## Facts (checked by Claude on 2026-11-09)

* **Owner's listening check of** CIT-34 **(2026-11-09):** a lot of voice cracking and blending in all of the 2-, 3- and 4-Host renders. The bake-off render (`bakeoff/vibevoice-2min-final-hosts.wav`) sounded fine.
* **Renders are deterministic** (seed 7, greedy decoding). Re-running both gives byte-identical files. The bake-off and `hosts-test/2host-2min.wav` share the model, script, reference files and seed. The only difference is the Voice order (bake-off: A.wav, B.wav; test: theo = B.wav first, then maya = A.wav). So small input changes flip a render between clean and broken. The bake-off was a good draw, not proof of stability.
* **Some references don't hold.** Preview pitch against reference pitch: Theo 116→149 Hz, Isla 214→255, Nora 235→267, Oliver 107→140. Maya, Ethan and Sam match. The 3- and 4-Host Line-up includes Theo and Isla.
* **audio.cpp v0.9.4 VibeVoice request options** (`model_specs/vibevoice.json`), each passed as `--request-option name=value`:
  * `num_inference_steps`: the checkpoint default is 20 (`ddpm_num_inference_steps` in the GGUF).
  * `guidance_scale`: default 1.3.
  * `do_sample`: default false.
  * `temperature`, `top_k` (50) and `top_p` (1).
  * `seed`.
* Reuse from CIT-34: `spikes/src/hosts-test.ts` (`planHostCases`, the trimmed-reference helpers `planTrimmedReferences` / `copyTrimmedReferences`), `spikes/src/bakeoff-vibevoice.ts` (`buildVibeVoiceArgs`), `toVibeVoiceText` in `spikes/src/dialogue.ts`, `VramSampler`, and the run setup in `spikes/scripts/hosts-test.ts`. Scripts: `two-host-2min.json` and `four-host-2min.json`. Line-up: theo, maya, ethan, isla.

## Variants (each on 2host-2min and 4host-2min, 10 renders)

| id | change from current |
| -- | -- |
| `base` | none (steps 20, guidance 1.3, greedy) |
| `steps40` | `num_inference_steps=40` |
| `cfg2` | `guidance_scale=2.0` |
| `sample` | `do_sample=true`, `temperature=0.9`, `top_p=0.95` |
| `trim10` | references trimmed to their first 10 s |

## Acceptance criteria

- [ ] A spike command `npm run voices:stability` (optionally `--only <case>-<variant>`) renders each case and variant to `C:\Citadex\spike-work\voices\stability\<case>-<variant>.wav`.
- [ ] `--only` doesn't overwrite results from other renders. Results merge by render id.
- [ ] Results go to `spikes/results/voices-stability-<date>.json`: the command (script text left out), wall time, audio length, RTF and peak VRAM for each render.
- [ ] A listening sheet `spikes/results/voices-stability-<date>.md` has one row per render and an empty "Cracking / blending (none, some, a lot)" column. It suggests listening to the first minute of each.
- [ ] Unit tests cover building the variant arguments and merging the results. Spike tests pass.
- [ ] (Reviewer) All 10 renders run on the GPU, with peak VRAM at most 10.5 GB.

## Out of scope

Full-precision or 7B VibeVoice weights, which is a follow-up if no setting helps. Changing the app.

## Agent notes

Keep it small: one new pure module (variant list to request options) and one script. Extend `buildVibeVoiceArgs` with an optional extra request-options list instead of copying it. GPU renders are run by the reviewer; report them as not run. Use quiet test output.

## Comments

### 2026-11-08T19:55:37Z · Muhammad Hasham Qazi

**Code review passed; the human gate is open.** Model gpt-6-luna, effort high, one run. Commit `178deba`.

* Spike tests 123 passed, `tsc` clean. `buildVibeVoiceArgs` takes optional `requestOptions`; existing callers are unchanged.
* Reviewer: all 10 renders ran (RTF 0.29–0.38). The 4-Host `base` (11,624 MiB) and `cfg2` (11,607 MiB) runs went over the 10.5 GB rule; everything else stayed under it. The baseline was about 1.4 GB with the app open. `trim10` peaked lowest in both cases (7,572 and 6,570 MiB). Numbers are in `docs/benchmarks/M0.md`.
* Waiting on the owner's listening verdict: `spikes/results/voices-stability-2026-11-09.md`.

### 2026-11-08T21:55:32Z · Muhammad Hasham Qazi

**Owner's listening verdict (2026-11-09):** `base` is atrocious. `steps40`, `cfg2`, `sample` and `trim10` are okay-ish, with problems mostly at speaker changes or when a Voice itself sounds wonky. Done.

**Related finding:** the blind `sample-1` the owner liked used different reference clips (design-A-2 and design-B-1, 13.8 s and 14.9 s). Re-rendered with the Voices swapped, the owner still heard it as good. So the clips matter as much as the settings.

**Next:** a combined-settings and reference-clip round, plus the quantized VibeVoice 7B test (both new tickets).
