---
id: CIT-64
title: "M1 · Grounding module: units, checks, repair, cut and verification report"
status: Done
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-74, CIT-79, CIT-82, CIT-104, CIT-106]
related: [CIT-13]
duplicate_of: null
created: 2026-11-08T22:16:21Z
started: 2026-11-09T02:16:12Z
completed: 2026-11-09T02:32:34Z
canceled: null
updated: 2026-11-09T02:32:34Z
---

# M1 · Grounding module: units, checks, repair, cut and verification report

## What to build

The `docs/GROUNDING.md` contract as one deep main-process module, used later by Chat, the podcast job and the eval. It takes draft units with citations and returns shipped units plus a verification report. It works against an LLM interface, so tests use a fake.

## Acceptance criteria

- [ ] **Units** are factual or connective. A connective unit with factual content fails.
- [ ] **Deterministic check:** every number, unit, date, year and proper name in a unit appears in its quotes, after normalising ("15%" = "15 percent"). Quote matching tolerates whitespace and line-break hyphens (U+FFFE).
- [ ] **Semantic check:** a fresh-context verifier gets only the unit and its quotes. Partly supported counts as a failure.
- [ ] **Repair or cut:** a unit is repaired from its quoted evidence at most twice, then cut, and the surrounding text is joined.
- [ ] **Verification report:** machine-readable, listing units, citations, checks, repairs, cuts and units that passed only after repair.
- [ ] Tests run each check, the repair limit and the report with a fake LLM. `npm run check` passes.

## Comments

### 2026-11-09T02:32:33Z · Muhammad Hasham Qazi

Review: passed, committed after one fix round (gpt-6.1-sol, effort high; escalated because this is the core trust contract).

**Interface:** `groundUnits(draft, llm, { knownNames? })` returns `{ units, text, report }`. The injected `GroundingLlm` has `verify` and `repair`, each given only the unit and its quotes. There are at most two repairs, then the unit is cut. The report is typed and JSON-serialisable. Quote matching now lives in `app/src/shared/quote-matching.ts` and is shared with the SourceViewer.

**Fix round 1:** I probed the module with a fake verifier that always says "supported". Every ordinary connective line was cut, because the proper-name heuristic flagged capitalised first words, "I" and Host names. Now:
- sentence starts and "I" never count;
- `knownNames` (Host names) are allowed in connective units;
- smuggled facts are still caught (16 participants, Ferrara, 2024).

`npm run check`: 40 files, 279 tests pass.

The real false-flag rate is measured by the eval (CIT-74) once the LLM is picked (CIT-13).
