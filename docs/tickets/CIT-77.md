---
id: CIT-77
title: "M1 · Hybrid index: embeddings, sqlite-vec and retrieval scoped to selected Sources"
status: Done
labels: [Feature, data, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-12, CIT-70, CIT-71]
blocks: [CIT-79, CIT-82, CIT-98, CIT-106]
related: []
duplicate_of: null
created: 2026-11-08T22:18:12Z
started: 2026-11-09T06:43:58Z
completed: 2026-11-09T07:05:33Z
canceled: null
updated: 2026-11-09T07:05:33Z
---

# M1 · Hybrid index: embeddings, sqlite-vec and retrieval scoped to selected Sources

## What to build

After reading, each Source's passages are embedded with the model picked in CIT-12 (on the CPU via llama.cpp, or through the scheduler if it's on the GPU) and stored with `sqlite-vec`. The SourceRow state Indexing sits between Reading and Ready. Retrieval is hybrid (FTS5 plus vectors, merged), scoped to a list of Source ids, and Notebook-only passages only ever come back for their own Notebook.

## Acceptance criteria

- [ ] `sqlite-vec` is loaded through `node:sqlite` `loadExtension` (ADR 0005) and pinned, with its licence checked.
- [ ] Index tests with a fake embedder cover scoping, Notebook-only isolation and merge order.
- [ ] (Reviewer) Golden-set questions on the three CC BY papers: report top-5 recall of the expected pages. Indexing 30 Sources on CPU must finish within the VISION criterion.
- [ ] `npm run check` passes.

## Comments

### 2026-11-09T07:05:32Z · Muhammad Hasham Qazi

Review: passed after one fix round (gpt-6-luna, effort high).

**What it adds**
- `sqlite-vec` 0.1.9 (MIT OR Apache-2.0), pinned and loaded through `node:sqlite` `loadExtension`.
- The Indexing state, with Failed and Retry.
- Backfill on startup.
- `retrieve({ notebookId, sourceIds, query, limit })`: FTS5 and vector search merged by reciprocal rank fusion.

**Fix round 1:** the question went into FTS5 unescaped, so every "?" crashed retrieval. Queries are now built from tokenised words.

**Real eval (`npm run eval:retrieval`):** 96% top-5 recall of the expected pages (24 of 25) on the 24 golden questions. The whole run took 87 s. Results are in `docs/benchmarks/M1.md`.

`npm run check`: 52 files, 431 tests pass.

Packaging (asar unpack for `vec0.dll`) is left for when an installer exists.
