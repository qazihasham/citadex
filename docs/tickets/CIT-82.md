---
id: CIT-82
title: "M1 · Deep Dive claim ledger stage"
status: Done
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-13, CIT-64, CIT-77, CIT-78, CIT-81, CIT-122, CIT-123]
blocks: [CIT-83, CIT-124]
related: [CIT-43]
duplicate_of: null
created: 2026-11-08T22:18:49Z
started: 2026-11-09T23:21:21Z
completed: 2026-11-10T02:20:00Z
canceled: null
updated: 2026-11-10T02:20:00Z
---

# M1 · Deep Dive claim ledger stage

## Goal

The Deep Dive job's first real stage reads the Studio's selected Sources and builds a claim ledger: short claims, each with an exact quote from a passage. The script (CIT-124) may use only these claims.

## Facts

* **Job system (CIT-78):** `app/src/main/jobs.ts`.
  * A stage gets `ctx.input` (the job input), `ctx.outputPaths` (the saved JSON files of earlier stages, in order), `ctx.signal`, `ctx.reportProgress(fraction, step?)` and `ctx.runEngine(work)` (the GPU lane).
  * It returns `{ json }`, which is saved to disk, so finished stages are skipped on retry (resume).
* **Deep Dive job type:** `app/src/main/deep-dive-job.ts` (CIT-122), registered in `app/src/main/index.ts`.
  * Today its single `script` stage throws.
  * Turn it into a factory, `createDeepDiveJobType(deps)`. Its deps are the database, `retrieve`, the `chatEngine` (`LlamaServer`) and the scheduler, passed the way `createChat` gets them in `index.ts` lines 80–95.
* **Job input** (`shared/deep-dive.ts`, plus CIT-123): `{ minutes, sourceIds, lineUp: { hosts: [{ slot, voiceId, voiceName, roleId, roleName, roleInstructions }] } }`.
* **LLM call pattern to copy:** `app/src/main/chat.ts` lines 87–118:
  * `engine.chat` with `temperature`, `max_tokens` and `response_format: json_schema` (strict);
  * `finishReason === 'length'` is an error;
  * quotes are matched with `findQuote` (`shared/quote-matching.ts`).
* **LLM context:** the chat server runs with `-c 8192` (`llama-server.ts` line 60). Every call must fit: prompt plus `max_tokens` is at most 8192 tokens.
* **Tests** use a fake LLM, as `chat.test.ts` does. No GPU.
* **Passages:** table `passages` (`id`, `source_id`, `location_type`, `location_number`, `text`). Read them per Source in `rowid` order, which is document order.
* **Batching:** batches of at most 14,000 characters (about 3,500 tokens). Never split a passage. Go in Source order, then document order.
* **One call per batch:**
  * `temperature` 0, `max_tokens` 2048;
  * schema `{ claims: [{ passageId, claim, quote }] }`, with passage ids `p1…pn` within the batch;
  * prompt: list the most important specific findings, methods and numbers as short self-contained claims. Each claim has an exact contiguous quote from its passage that contains every name and number it uses. At most 12 claims per batch.
* **Keep a claim** only if `findQuote` finds its quote in its passage. Store the matched slice of the passage as the quote, as chat does.
* **Budget:** keep at most `minutes × 8` claims overall, spread evenly across Sources (round-robin by Source, each Source in batch order). *Hypothesis, tune in CIT-85.*
* **Stage output:** `{ json: { claims: [{ id: 'c1'…, sourceId, sourceTitle, location, passageText, quote, claim }] } }`.
* **Progress:** report "Reading your Sources" with the fraction of batches done.
* **No claims:** if none are kept, the stage fails with "Couldn't find claims to talk about in the selected Sources."
* **Stage:** stage 1, `{ name: 'ledger', step: 'Reading your Sources' }`. Stages 2 and 3 come in CIT-124 and CIT-125. Until then, keep a placeholder `script` stage after it that throws the CIT-122 message.

## Acceptance criteria

- [x] Tests (fake LLM, temporary database) cover:
  * batches respect 14,000 characters without splitting passages
  * claims whose quotes don't match are dropped
  * the budget and the round-robin across Sources
  * the output shape
  * no kept claims fails with the message
  * a retry after the ledger is done doesn't call the LLM for the ledger again (resume)
  * the abort signal stops the stage between batches
- [x] `npm run check` passes (from `app/`).

## Out of scope

Writing the script (CIT-124), grounding (CIT-125) and voicing (CIT-83).

## Comments

### 2026-11-10T00:50:00Z · Muhammad Hasham Qazi

Split into three tickets so that each fits one implementer run: the claim ledger stage (this ticket), the script stage (CIT-124) and the grounding stage (CIT-125). The real 5-minute run moved to CIT-125.

### 2026-11-10T02:20:00Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`, one run, no fix rounds.

- **Built:**
  * `createDeepDiveJobType(deps)` with the `ledger` stage: 14,000-character batches, one JSON-schema call per batch, quotes checked with `findQuote`, a `minutes × 8` round-robin budget, per-batch progress and abort checks.
  * Before each call, it counts prompt tokens with llama-server's `/v1/chat/completions/input_tokens`, so a call over 8192 tokens fails clearly.
- **Checked:**
  * Read the diff.
  * The endpoint string is present in `llama-server-impl.dll` (b12192). Its response shape hasn't been tried against a live server yet; the real run in CIT-125 will exercise it.
  * Passages are at most about 250 words (`docling.ts`), so the 14,000-character passage guard can't trip in practice.
  * `npm run check` run by Claude: 69 files, 626 tests passed.
