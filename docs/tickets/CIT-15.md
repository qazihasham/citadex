---
id: CIT-15
title: "M0 · Smoke-test llama.cpp with Gemma 4 12B"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-6]
blocks: [CIT-8, CIT-18]
related: []
duplicate_of: null
created: 2026-11-07T22:43:37Z
started: 2026-11-08T00:30:25Z
completed: 2026-11-08T00:38:29Z
canceled: null
updated: 2026-11-08T00:38:29Z
---

# M0 · Smoke-test llama.cpp with Gemma 4 12B

## Goal

Prove `llama-server` from CIT-6 runs Gemma 4 12B on the GPU, answers one chat request, and releases VRAM when stopped.

## Facts (looked up 2026-11-08)

* Binary: `<runtimesDir>/llama.cpp/b12192/llama-server.exe` (check the unzip layout).
* Model: `<modelsDir>/llm/gemma-4-12b/gemma-4-12b-it-qat-q4_0.gguf`; projector: `<modelsDir>/llm/gemma-4-12b/mmproj-gemma-4-12b-it-qat-q4_0.gguf`.
* Expected flags (confirm with `llama-server --help | findstr` rather than reading the whole help): `-m <model> --mmproj <proj> -ngl 99 -c 4096 --port <free port>`. Ready when `GET /health` returns 200. Chat: `POST /v1/chat/completions`. Use the response's `timings` for tokens/s if present.
* Use `EngineProcess` from `spikes/src/server.ts` to start the server and stop the whole process tree.

## Acceptance criteria

- [ ] `npm run smoke:llama` starts the server, waits for `/health`, sends one chat message ("Reply with the single word: ready"), and stops the server.
- [ ] The result (`writeResult`, spike `smoke-llama`) records: exact command line, time to ready, response text, generation tokens/s, peak VRAM minus baseline, and VRAM after stop (within 300 MiB of the baseline).
- [ ] Show the output.

## Out of scope

Speed comparisons at 8K and 16K context (CIT-8).

## Comments

### 2026-11-08T00:38:28Z · Muhammad Hasham Qazi

Review passed after one fix.

- **Implementer:** Codex `gpt-6-luna` high, then one fresh fix run (reasoning off, `reasoningChars`, fail on empty text).
- **Real GPU run (Claude, outside the sandbox):** response "ready", 44.6 tok/s, peak VRAM +8.6 GB (9.7 GB total) at 4K context, VRAM back to baseline after stop.
- **Time to ready:** 107 s on the first, cold load from the HDD; 4.8 s on a repeat load from the RAM cache.
- **Found during review:** with reasoning on, a 16-token request returned empty text because Gemma spent the tokens thinking. Fixed with `--reasoning off`; noted in `docs/benchmarks/M0.md`.
- Tests: 66/66. Typecheck clean.

Commit: `afe552a`
