---
id: CIT-70
title: "M1 · Engine scheduler and llama-server adapter: one heavy model on the GPU at a time"
status: Done
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-66]
blocks: [CIT-74, CIT-77, CIT-78, CIT-80, CIT-98]
related: []
duplicate_of: null
created: 2026-11-08T22:17:14Z
started: 2026-11-09T03:59:24Z
completed: 2026-11-09T04:18:50Z
canceled: null
updated: 2026-11-09T04:18:50Z
---

# M1 · Engine scheduler and llama-server adapter: one heavy model on the GPU at a time

## What to build

The main-process engine scheduler from ADR 0002. It owns the GPU, loads one heavy model at a time, and unloads it before loading another. It queues work, so a request waits for the current stage to end and the waiting caller gets a "waiting" status it can show. Also an adapter that starts `llama-server` (paths from Setup settings) for chat and embeddings, health-checks it, and stops it.

## Acceptance criteria

- [ ] The scheduler's interface: run(work needing a model) → result, with progress and waiting events. Tests with a fake engine prove one model at a time, ordering, waiting events and crash recovery (the engine restarts on the next request).
- [ ] The llama-server adapter builds its arguments and parses health and completion responses. Unit tests use recorded responses.
- [ ] (Reviewer) A real smoke test: load the LLM, get one completion and unload it, with peak VRAM recorded.
- [ ] `npm run check` passes.

## Comments

### 2026-11-09T04:18:50Z · Muhammad Hasham Qazi

Review: passed on the first try (gpt-6.1-sol, effort high; escalated because the scheduler is concurrency design).

**What was built**
- `engine-scheduler`: `run({ engine, execute, onEvent })`, with GPU work in FIFO order, waiting and progress events, CPU work running concurrently, and crash recovery.
- The `llama-server` adapter: start, stop, chat (JSON schema) and embed (with prefixes). It uses settings-backed paths.
- 30 new tests.

**Real smoke test (my run)**
- Qwen3.5-9B loaded in 6.7 s and generated at 42 tok/s.
- EmbeddingGemma 2 on CPU loaded in 4.0 s.
- Peak VRAM was 7,506 MiB total (690 idle).
- Everything stopped cleanly and VRAM went back to baseline.

Numbers are recorded in `docs/benchmarks/M1.md`.

`npm run check`: 47 files, 333 tests pass.
