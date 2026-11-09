---
id: CIT-19
title: "M0 · Run the LLM benchmark on Qwen3.5-9B"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-8]
blocks: [CIT-13]
related: []
duplicate_of: null
created: 2026-11-07T23:49:00Z
started: 2026-11-08T01:56:24Z
completed: 2026-11-08T01:58:52Z
canceled: null
updated: 2026-11-08T01:58:52Z
---

# M0 · Run the LLM benchmark on Qwen3.5-9B

## Goal

Run CIT-8's benchmark on the challenger LLM, so both candidates have the same numbers.

## Facts

* Model: `<modelsDir>/llm/qwen3.5-9b/Qwen3.5-9B-Q5_K_M.gguf` + `<modelsDir>/llm/qwen3.5-9b/mmproj-F16.gguf`.
* Command: `npm run bench:llm -- --model <gguf> --mmproj <gguf>` (from CIT-8).

## Acceptance criteria

- [ ] The benchmark runs on Qwen3.5-9B at 8K and 16K context and writes a result (spike `llm-bench-qwen3.5-9b`). Fix only what is needed for this model to load, for example a chat-template flag, and record it.
- [ ] Show the table next to Gemma's from CIT-8.

## Comments

### 2026-11-08T01:58:51Z · Muhammad Hasham Qazi

Done. Claude ran CIT-8's `bench:llm` on Qwen3.5-9B; no code changes were needed, so no implementer run.

| Context | Prompt | Generation | Peak VRAM total |
| --- | --- | --- | --- |
| 8K | 3,820 tok/s | 65.3 tok/s | 8.4 GB |
| 16K | 4,035 tok/s | 62.9 tok/s | 8.6 GB |

Compared with Gemma 4 12B (CIT-8): about 20% faster generation, about 40% faster prompts, about 0.5 GB less VRAM. Both pass the rules. The pick waits for the grounding check (CIT-13). Recorded in `docs/benchmarks/M0.md` and `docs/MODELS.md`.
