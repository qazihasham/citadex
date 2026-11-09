---
id: CIT-74
title: "M1 · Grounding eval command: golden set and seeded-error suite"
status: Done
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-64, CIT-70]
blocks: [CIT-13, CIT-85]
related: [CIT-111]
duplicate_of: null
created: 2026-11-08T22:17:48Z
started: 2026-11-09T04:18:51Z
completed: 2026-11-09T04:51:06Z
canceled: null
updated: 2026-11-09T04:51:06Z
---

# M1 · Grounding eval command: golden set and seeded-error suite

## What to build

One command that runs the `docs/GROUNDING.md` eval through the app's Grounding module (`groundUnits`, CIT-64) with the real LLM, using the engine scheduler and llama-server adapter (CIT-70).

* **True claims:** the 60 claims in `fixtures/golden/*.claims.json` should pass.
* **Seeded errors:** the 56 hand-written corrupted units in `fixtures/golden/seeded-errors.json` (from CIT-13, 8 per GROUNDING category) should be caught.

It reports catch rates per category and the false-flag rate against the targets. It takes the LLM as a parameter: Qwen3.5-9B by default (picked in CIT-13), Gemma 4 12B optional.

## Context (CIT-13, 2026-11-09)

One untuned verifier prompt, run alone without the deterministic check, caught 66% (Qwen) and 55% (Gemma) of the seeded errors. Both models missed most invented causes (13–38%) and over-generalisations (0–13%): they accept a true sentence that carries an extra unsupported clause. See `docs/benchmarks/M0.md`.

## Acceptance criteria

- [ ] `npm run eval:grounding` (in `app/`) runs every unit through `groundUnits` with the real LLM as `GroundingLlm`. Repair is off for the eval: a unit is "caught" when its first attempt fails any check. It reports per category and overall, against the GROUNDING targets.
- [ ] **Verifier prompt work:** the semantic verifier prompt makes the model list each claim in the unit (including clauses like "because…" and quantifiers like "all", "every", "always") and check each against the quotes. Any claim not stated in the quotes means "unsupported". Compare at least two prompt variants on the eval, and keep the better one as the module's default.
- [ ] Output: JSON plus a readable table. Unit tests cover the scoring, and the CLI runs with a fake LLM. `npm run check` passes.
- [ ] (Reviewer) Run with Qwen3.5-9B, and copy the results into `docs/benchmarks/grounding.md` with date and model versions.

## Out of scope

Retrieval, repair quality, the transform check.

## Comments

### 2026-11-09T04:51:06Z · Muhammad Hasham Qazi

Review: passed and committed as 23f0d20 (gpt-6-luna, effort high, plus one ephemeral fix).

**Ephemeral fix:** in the first real run, a cut-off verifier reply crashed the `basic` prompt run. The verifier now fails closed, so an invalid reply counts as unsupported. Invalid replies are counted, and `max_tokens` is set per call.

**Results with Qwen3.5-9B through the full grounding module:**

| Prompt | Seeded errors caught | True claims wrongly flagged |
| --- | --- | --- |
| `claims` (now the default) | 91.1% | 8.3% |
| `basic` | 87.5% | 10.0% |

For comparison, the untuned verifier alone in CIT-13 caught 66%. Full table: `docs/benchmarks/grounding.md`.

**Still below target:**
- Deterministic checks: 7/8 numbers and 7/8 entities (target 100%). One miss is a short name, "Li"; the other is a rate unit.
- Over-generalisation: 6/8.
- Smuggled facts: 7/8.

These are in CIT-111.
