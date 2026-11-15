# Grounding contract

Binding. It says what must be true of everything Citadex generates, not how to build it. Changing anything under "Contract" or "Eval targets" needs the owner's explicit OK.

## Contract

1. **Units.** Generated content is made of units: a chat sentence, script line, narration beat, slide bullet, quiz question and answer, flashcard, or card on an AI-made Interactive Board.
2. **Factual units cite.** A unit that states anything about the world (a fact, number, finding, method, cause, comparison or attribution) carries at least one citation: the Source, the passage, and the exact supporting quote.
3. **Connective units carry no facts.** Banter, questions, transitions and greetings carry no citation and must contain no factual content. A check enforces this.
4. **A factual unit ships only if all of these pass:**
    - **Deterministic check:** every number, unit, date, year and proper name in the unit appears in its cited quotes, after normalising ("15%" = "15 percent").
    - **Semantic check:** a verifier with a fresh context, given only the unit and its quotes, judges it supported. Partly supported counts as a failure.
    - **Transform check:** any later rewrite (spontaneity pass, text normalisation for speech, slide shortening) leaves content words and claims unchanged, checked by diff or by verifying again.
5. **Repair or cut.** A failing unit may be rewritten from its quoted evidence only, at most twice. If it still fails, it is removed and the surrounding text is joined.
6. **Sources only.** The model's general knowledge is not a source.
7. **Analogies** must be marked as analogies and may not add facts, causes or results the Sources don't state.
8. **Claims of absence** ("the paper doesn't report X") need a retrieval check across the cited Source that confirms the absence.
9. **Verification report.** Every generated Artifact keeps a machine-readable report and a readable view: units, citations, checks run, repairs, cuts, and units that passed only after repair.
10. **Illustrations carry no facts.** An Illustration is a decorative concept sketch. It never shows data, charts, numbers or text; every fact on screen comes from cited text or a Source's own figure. Words on a video or slide are drawn by the app, never by the image model. (Owner, 2026-11-13.)
11. **Citations resolve.** Every citation opens the right page with the passage highlighted. If the Source has since changed or been purged, the citation still shows its stored quote (see `GLOSSARY.md`, Trash).

What the user writes themselves (Notes, cards they add to a Board) is not checked.

## Exception: grounding is a Setting, off by default (owner, 2026-11-15)

Until the grounding pass is reworked in a later phase, points 4 and 5 run only when the Setting "Check claims against Sources" is on. It is app-wide and off by default, and applies to new chat answers and new Jobs only. With it off, units ship as written and keep their citations (points 2 and 11 still hold); no checks, repairs or cuts run. Every Artifact still saves its verification report (point 9), recording that grounding was off, and its view says "Not checked", so unchecked Artifacts can be found and regenerated later. The eval runs whatever the Setting.

## Eval (must exist before M1 is accepted)

- **Golden set:** at least 3 papers, each with a hand-checked list of true claims and their passages. Openly licensed papers are committed in `fixtures/`; the owner's own papers stay in `fixtures/private/` (gitignored).
- **Seeded-error suite:** at least 50 corrupted units across: number or unit changed; entity, author or paper swapped; negation flipped; invented cause or mechanism; over-generalisation; citation pointing at the wrong passage; a fact smuggled into a connective line.
- One command runs it. Claude records the results in `docs/benchmarks/grounding.md` with date and model versions.

## Eval targets (change only with the owner's OK)

| Category | Target |
| --- | --- |
| Deterministic (numbers, units, dates, names, wrong passage) | 100% caught |
| Semantic (negation, invented cause, over-generalisation, smuggled facts) | ≥ 90% caught |
| Correct units wrongly flagged | ≤ 15% |

## Free to change

How claims are extracted, stored or retrieved; prompt wording; which model verifies; batching; caching.
