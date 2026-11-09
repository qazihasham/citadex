---
id: CIT-12
title: "M0 · Embedding bake-off: EmbeddingGemma 2 vs Qwen3-Embedding-0.6B"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-11, CIT-24]
blocks: [CIT-14, CIT-77]
related: [CIT-54]
duplicate_of: null
created: 2026-11-07T20:45:12Z
started: 2026-11-09T02:32:51Z
completed: 2026-11-09T03:05:13Z
canceled: null
updated: 2026-11-09T03:05:13Z
---

# M0 · Embedding bake-off: EmbeddingGemma 2 vs Qwen3-Embedding-0.6B

## Goal

Choose the embedding model by retrieval quality on the golden-set questions, and measure indexing speed on CPU.

## Facts (looked up 2026-11-09)

* **Candidates**, with the tie-break in `docs/MODELS.md`: prefer EmbeddingGemma 2, because figures can share its index. Both run on CPU in llama.cpp `b12192` (`C:/Citadex/runtimes/llama.cpp/…/llama-server.exe`, installed by `npm run engines:install`).
  * `models/embed/embeddinggemma-2/embeddinggemma-2-Q8_0.gguf`: mean pooling. Query prefix `task: search result | query: `, document prefix `title: none | text: `. This is the EmbeddingGemma format; check the GGUF's metadata in case v2 differs.
  * `models/embed/qwen3-embedding-0.6b/Qwen3-Embedding-0.6B-Q8_0.gguf`: last-token pooling. Query prefix `Instruct: Given a question, retrieve passages that answer it\nQuery:`; documents get no prefix.
* **Server:** `llama-server --embedding --pooling <mean|last> -ngl 0 -c 2048 --port <p>`, then `POST /v1/embeddings`. Reuse `spikes/src/llama.ts` for waiting until the server is ready.
* **Golden set:** `fixtures/golden/*.claims.json` holds 3 papers, 60 claims and 24 questions. Each question lists its `answer_claims`; each claim has an exact `quote` and a `page`.
* **Parsing:** the Docling sidecar in `spikes/parse`, run as `uv run parse <in> <out>` with `HF_HUB_OFFLINE=1`. Its JSON `blocks` carry `type`, `text` and `location.number`. pdfium writes U+FFFE at line-break hyphens.
* **Speed corpus:** the owner's 13 private PDFs in `fixtures/private/` (gitignored).

## Acceptance criteria

- [ ] `npm run embed:bakeoff` in `spikes/`:
  * parses the 3 golden PDFs, reusing the parse output if it is already there;
  * cuts the blocks into passages of about 150–350 words, each keeping its page;
  * embeds every passage and question with each model;
  * reports, for all 24 questions over the pooled 3-paper index, recall@5 and MRR@10.
- [ ] **Hit rule:** a retrieved passage is a hit when it contains one of the question's answer-claim quotes. Matching is normalised (whitespace, U+FFFE, line-break hyphens), or the quote spans that passage and its neighbour. The matching and passage cutting have unit tests.
- [ ] **Speed:** the same command, with `--speed fixtures/private`, embeds the passages from the 13 private PDFs (parse output reused) and reports passages per second and seconds per paper on CPU for each model.
- [ ] Results go to `spikes/results/embed-bakeoff-<date>.json` and `.md`. (Reviewer) Claude runs it and copies the numbers into `docs/benchmarks/M0.md`, then updates `docs/MODELS.md`. The pick is the higher recall@5; within one question of each other, EmbeddingGemma 2 wins.

## Out of scope

Hybrid search with FTS5, sqlite-vec and figures (CIT-77). Reranking.

## Comments

### 2026-11-09T03:05:12Z · Muhammad Hasham Qazi

Review: passed and committed as e0dd767 (gpt-6-luna, effort high).

**Fixes after the first real run (two ephemeral Codex runs):**
1. llama-server's default batch (512) rejected passages of 556 tokens. Batch and context are now 4096.
2. Private filenames are now labelled paper-01 to paper-13, so they don't appear in committed results.

**Results (reviewer runs, CPU):**

| Model | Recall@5 | MRR@10 | Speed |
| --- | --- | --- | --- |
| EmbeddingGemma 2 | 0.71 (17/24) | 0.52 | 54 passages/s, 1.3 s per paper |
| Qwen3-Embedding-0.6B | 0.25 | 0.20 | 26 passages/s |

**Pick:** EmbeddingGemma 2, now marked Accepted in `docs/MODELS.md`. The numbers are in `docs/benchmarks/M0.md`.

Qwen's score is low enough that a setup mismatch is possible. Its files are kept until CIT-77 confirms retrieval in the app.
