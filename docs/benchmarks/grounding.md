# Grounding eval

The `docs/GROUNDING.md` eval, run with `npm run eval:grounding` in `app/` through the app's grounding module (deterministic check, connective check and the fresh-context semantic verifier; repair off, so a unit is "caught" when its first check fails). Fixtures: 60 true claims (`fixtures/golden/*.claims.json`) and 56 hand-written seeded errors, 8 per category (`fixtures/golden/seeded-errors.json`).

## 2026-11-09 · Qwen3.5-9B Q5_K_M (CIT-74)

llama.cpp b12192, RTX 4070 12 GB, temperature 0, JSON-schema replies, thinking off. Two verifier prompts: `basic` (one verdict per unit) and `claims` (list every claim in the unit, including "because…" clauses and quantifiers, and check each against the quotes).

| Category | Target | `basic` | `claims` |
| --- | ---: | ---: | ---: |
| Number or unit changed | 100% | 7/8 | 7/8 |
| Entity, author or paper swapped | 100% | 7/8 | 7/8 |
| Wrong passage | 100% | 8/8 | 8/8 |
| Negation flipped | ≥ 90% | 8/8 | 8/8 |
| Invented cause or mechanism | ≥ 90% | 7/8 | 8/8 |
| Over-generalisation | ≥ 90% | 4/8 | 6/8 |
| Fact smuggled into a connective line | ≥ 90% | 8/8 | 7/8 |
| **All seeded errors** | | 87.5% | 91.1% |
| **True claims wrongly flagged** | ≤ 15% | 10.0% | 8.3% |
| Invalid verifier replies (fail closed) | | 1 | 0 |

`claims` is the module's default. Not yet met: the two deterministic categories (one miss each: "per query" for "per target", and an author swapped to "Li", which the name check should catch), over-generalisation (6/8) and one smuggled fact. Follow-up: CIT-111.

## 2026-11-09 (later) · Qwen3.5-9B Q5_K_M, `claims` prompt, after CIT-111

New deterministic rules: proper names of any length (Li, Xu), rate units ("per target" vs "per query"), and universal quantifiers (every, all, always, never…) that the quotes don't contain; connective units are verified with no quotes.

| Category | Target | Caught |
| --- | ---: | ---: |
| Number or unit changed | 100% | 8/8 |
| Entity, author or paper swapped | 100% | 8/8 |
| Wrong passage | 100% | 8/8 |
| Negation flipped | ≥ 90% | 8/8 |
| Invented cause or mechanism | ≥ 90% | 8/8 |
| Over-generalisation | ≥ 90% | 8/8 |
| Fact smuggled into a connective line | ≥ 90% | 8/8 |
| **True claims wrongly flagged** | ≤ 15% | 5/60 (8.3%) |

Every target is met. The five flagged true claims each name something their quote doesn't contain (PMData, WESAD ×2, 1D-CNN, Grad-CAM): the golden claim adds context from the surrounding text, and the contract requires every name to be in the cited quote, so the flag is correct.

## After CIT-112 (2026-11-09)

Same golden set, model and prompt. CIT-112 changed repair (it now gets the failed checks' issues), dropped repeated units, and added two name rules: a sentence-initial word with an internal capital (HybridSense) counts as a name, and a name matches one part of a hyphenated quote word (OpenAI ↔ OpenAI-based).

| Scope | Target | Result |
| --- | ---: | ---: |
| Seeded errors, every category | as above | 56/56 (100%) |
| **True claims wrongly flagged** | ≤ 15% | 6/60 (10.0%) |

Every target is still met. The sixth flag is new: "HybridSense was evaluated…" whose quote says "These features… are evaluated…". The name isn't in the quote, so under the contract the flag is correct.
