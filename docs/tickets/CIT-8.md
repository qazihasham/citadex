---
id: CIT-8
title: "M0 · LLM speed and VRAM benchmark, run on Gemma 4 12B"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-6, CIT-15]
blocks: [CIT-13, CIT-19]
related: [CIT-5]
duplicate_of: null
created: 2026-11-07T20:44:33Z
started: 2026-11-08T01:42:08Z
completed: 2026-11-08T01:56:23Z
canceled: null
updated: 2026-11-08T01:56:23Z
---

# M0 · LLM speed and VRAM benchmark, run on Gemma 4 12B

## Goal

Build a reusable LLM speed/VRAM benchmark and run it on Gemma 4 12B at 8K and 16K context. Qwen3.5-9B reuses it in CIT-19.

## Facts

* Model: `<modelsDir>/llm/gemma-4-12b/gemma-4-12b-it-qat-q4_0.gguf` + `mmproj-gemma-4-12b-it-qat-q4_0.gguf`.
* Reuse CIT-15's server start/stop and `/health` wait. `llama-server` reports `timings` (prompt and predicted tokens per second) in its completion responses; use those rather than timing by hand.
* Rules (`docs/VISION.md`): peak VRAM ≤ 10.5 GB. Flag generation under 20 tok/s.

## Acceptance criteria

- [ ] `npm run bench:llm -- --model <gguf> --mmproj <gguf>` runs context 8192 and 16384. For each it measures: time to ready, prompt tok/s on a prompt filling about 75% of the context, generation tok/s over 256 tokens, and peak VRAM minus baseline. Each figure is the median of 3 runs, and all runs are kept.
- [ ] The prompt comes from a deterministic generator with a fixed seed (code, not a big committed file).
- [ ] The result (spike `llm-bench-<model>`) records the exact flags and flags any run over 10.5 GB or under 20 tok/s.
- [ ] Run it on Gemma 4 12B and show the table.

## Out of scope

Qwen3.5-9B (CIT-19); answer quality (CIT-13).

## Comments

### 2026-11-08T01:56:23Z · Muhammad Hasham Qazi

Review passed after two fixes.

- **Implementer:** Codex `gpt-6-luna` high, plus two fresh fix runs:
  1. `/health` returns 503 while the model loads; the benchmark treated that as a failure.
  2. At 16K the model stopped after 86 tokens, so `ignore_eos` was added and short runs are flagged. Flash attention is now recorded as "auto (default; resolved value not logged)", which Claude verified in the server log.
- **Real GPU run (Claude), median of 3:**
  - 8K: 2,835 tok/s prompt, 53.5 tok/s generation, peak 8.9 GB total.
  - 16K: 2,796 tok/s prompt, 52.8 tok/s generation, peak 9.1 GB total.
  - 256 tokens generated in every run; 0 runs flagged.
- **Finding:** llama-server defaults to 4 slots without `-np 1`; the app should set `-np 1`.
- Tests: 87/87. Numbers are in `docs/benchmarks/M0.md`.
