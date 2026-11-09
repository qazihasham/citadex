---
id: CIT-80
title: "M1 · AI title step: find the title on the first two pages, kept only if it appears there word for word"
status: Done
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-13, CIT-70, CIT-73]
blocks: [CIT-85, CIT-102]
related: []
duplicate_of: null
created: 2026-11-08T22:18:34Z
started: 2026-11-09T09:54:49Z
completed: 2026-11-09T10:24:09Z
canceled: null
updated: 2026-11-09T10:24:09Z
---

# M1 · AI title step: find the title on the first two pages, kept only if it appears there word for word

## What to build

After an import batch finishes reading, one short LLM step (through the scheduler) reads the first two pages of each new Source and proposes its title. The title is kept only if it appears in that text word for word, tolerating whitespace and line-break hyphens. It slots in as the second layer of the glossary's Source title order, under the user's own title.

## Acceptance criteria

- [ ] Tests with a fake LLM cover verbatim acceptance, rejection, fallback, never overriding a user title, and one batch run per import.
- [ ] (Reviewer) On the 13 owner PDFs, report how many titles match the printed title, against the parser-only titles.
- [ ] `npm run check` passes.

## Comments

### 2026-11-09T10:24:09Z · Muhammad Hasham Qazi

**Review: passed after two fix rounds.** Model: gpt-6-luna, effort high (one run plus two resumes).

Problems sent back:
1. The title step ran before indexing, so Sources sat in "Reading" (and couldn't be ticked) while the chat model loaded. It now runs after the batch reaches Ready, still as one scheduler run per batch. A test checks the Source is already Ready when the titler runs.
2. In the real-LLM review, 2 of 13 titles began with the journal's article-type label ("Review …", "Perspective …"). Fixed in two ways:
   - a prompt rule;
   - a deterministic strip of the leading label, which then re-checks that the title appears word for word.

Real run (owner's 13 PDFs, Qwen3.5-9B on the GPU):
- AI titles: **13/13** match the printed title.
- Parser only: 10/13. Its misses were "OPEN ACCESS", "Emotion" and "Perspective".
- Recorded in `docs/benchmarks/M1.md`.

`npm run check`: 492 tests pass.

Commit: 48009a5
