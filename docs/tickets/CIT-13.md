---
id: CIT-13
title: "M0 · Grounding check: Gemma 4 12B vs Qwen3.5-9B on the golden set"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-8, CIT-11, CIT-19, CIT-74]
blocks: [CIT-14, CIT-79, CIT-80, CIT-82, CIT-102, CIT-104]
related: [CIT-54, CIT-64, CIT-86]
duplicate_of: null
created: 2026-11-07T20:45:14Z
started: 2026-11-09T03:05:21Z
completed: 2026-11-09T03:40:30Z
canceled: null
updated: 2026-11-09T03:40:30Z
---

# M0 · Grounding check: Gemma 4 12B vs Qwen3.5-9B on the golden set

## Goal

Pick the LLM by how well each candidate does the two grounding jobs Citadex gives it. As the **verifier**, it judges whether a unit is supported by its quotes. As the **writer**, it drafts cited answers whose quotes really are in the passages. Together with the speed results (CIT-8, CIT-19), this decides `docs/MODELS.md`.

## Facts (looked up 2026-11-09)

* **Candidates** (GPU, llama.cpp `b12192`, `spikes/src/llama.ts` starts `llama-server` with `-ngl 99`):
  * `models/llm/gemma-4-12b/gemma-4-12b-it-qat-q4_0.gguf`
  * `models/llm/qwen3.5-9b/Qwen3.5-9B-Q5_K_M.gguf`
  * Use the OpenAI-compatible `/v1/chat/completions` with `temperature 0`, and JSON output via `response_format` / a JSON schema grammar. Turn thinking off for Qwen3.5: use `chat_template_kwargs: {enable_thinking: false}`; check the template.
* **Golden set:** `fixtures/golden/*.claims.json` holds 3 CC BY papers, 60 true claims, each with an exact quote and page, and 24 questions with their answer claims. pdfium writes U+FFFE at line-break hyphens.
* **Contract and targets:** `docs/GROUNDING.md`. The seeded-error categories are listed under Eval.
* **Speed and VRAM** are already measured: both models pass, and Qwen is faster and lighter (`docs/benchmarks/M0.md`).

## Acceptance criteria

- [ ] **Seeded-error fixture:** `fixtures/golden/seeded-errors.json` with at least 56 corrupted units, 8 for each GROUNDING category:
  * number or unit changed;
  * entity, author or paper swapped;
  * negation flipped;
  * invented cause or mechanism;
  * over-generalisation;
  * wrong passage;
  * a fact smuggled into a connective line.

  Each one is derived by hand from a golden claim, records its category and the claim it came from, and keeps that claim's quote as the evidence. The wrong-passage items use another claim's quote. CIT-74 reuses this file.
- [ ] **Verifier run:** `npm run grounding:check` in `spikes/` gives each model each unit with only its quotes (fresh context, one unit per request) and asks for `supported` / `partly` / `unsupported` plus a reason. "Partly" counts as a failure. It reports, per model:
  * the share of the 60 true claims wrongly flagged;
  * the share of seeded errors caught, per category;
  * seconds per check.
- [ ] **Writer run:** for each of the 24 questions, the model gets the passages from the question's pages plus 2 distractor pages from the same paper. It returns an answer as JSON units, each with a passage id and an exact quote. The run reports the share of cited quotes found in the cited passage, using normalised matching that tolerates whitespace, U+FFFE and line-break hyphens.
- [ ] The prompt builders, quote matching and scoring have unit tests that use a fake server.
- [ ] Results go to `spikes/results/grounding-check-<date>.json` and `.md`. (Reviewer) Claude runs both models, copies the numbers into `docs/benchmarks/M0.md` and updates `docs/MODELS.md`. **Pick rule:** better verifier results against the GROUNDING targets, then writer quote validity, then speed.

## Out of scope

The app's grounding module (CIT-64) and its eval command (CIT-74), retrieval, and prompt tuning beyond one reasonable prompt per job.

## Comments

### 2026-11-09T03:40:29Z · Muhammad Hasham Qazi

Review: passed and committed as fd0759f (gpt-6-luna, effort high; the seeded-error rewrite used gpt-6.1-sol).

**Fixes before the real runs**
1. The first seeded errors were template-generated ("Mars researchers…", "It is false that…") and trivially detectable. They were rewritten as realistic one-change mistakes, 8 per category.
2. A truncated writer response aborted the run (ephemeral fix): more `max_tokens`, and an invalid reply now counts as a failed item.

**Results** (my runs, RTX 4070)

| | Qwen3.5-9B | Gemma 4 12B |
| --- | --- | --- |
| Seeded errors caught | 66% | 55% |
| False flags on true claims | 1.7% | 1.7% |
| Writer quote validity | 91% | 96% |
| Seconds per check | 1.23 | 1.35 |

Pick: **Qwen3.5-9B**. Full table in `docs/benchmarks/M0.md`; `docs/MODELS.md` is updated.

**Finding:** with one untuned prompt, neither verifier comes close to the ≥ 90% semantic target. Invented causes were caught 13–38% of the time and over-generalisations 0–13%. Verifier prompt work goes into CIT-74.
