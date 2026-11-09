---
id: CIT-71
title: "M1 · Import into the Library: copy in, dedupe, skipped files, reading into passages, per-file states"
status: Done
labels: [Feature, data, pipeline, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-24, CIT-57, CIT-65, CIT-66]
blocks: [CIT-72, CIT-73, CIT-75, CIT-77, CIT-92, CIT-108]
related: [CIT-113]
duplicate_of: null
created: 2026-11-08T22:17:15Z
started: 2026-11-09T06:01:25Z
completed: 2026-11-09T06:43:15Z
canceled: null
updated: 2026-11-09T10:52:39Z
---

# M1 · Import into the Library: copy in, dedupe, skipped files, reading into passages, per-file states

## What to build

In a Notebook, "Add sources" opens a Sheet with a Dropzone, "Browse files" and "Browse folder". Here's what happens to the files:

* **Accepted types:** PDF, DOCX, PPTX and XLSX. Anything else is listed as skipped, with the reason.
* **Copy-in:** each file is copied into the storage root on D:, one folder per Source with its original filename, and never modified.
* **Identical files:** compared by SHA-256, they reuse the existing Source, with the message "Already in your Library · added to this Notebook".
* **Reading:** the Docling sidecar (CPU) reads each file into passages that keep their page, slide or sheet and exact text. Passages go into FTS5 search, and a Source becomes Ready.
* **States on each SourceRow:** Queued → Reading → Ready, or Failed with the reason and Retry. Indexing is added by the embeddings ticket.
* **Recent Notebooks:** adding a Source counts as activity.

## Acceptance criteria

- [ ] Sources, Notebook–Source links and passages tables. Library tests cover type filter, copy-in, dedupe, states and Retry, with a fake parser.
- [ ] A sidecar adapter runs the CIT-24 parser and maps its JSON to passages, with unit tests on recorded output.
- [ ] Screen tests cover the Sheet, skipped files and states. `npm run check` passes.
- [ ] (Reviewer) Import 5 of the owner's files from `fixtures/private/` in the running app; each reaches Ready, and times are recorded.

## Comments

### 2026-11-09T06:16:12Z · Muhammad Hasham Qazi

Part A (backend), reviewed: passed on the first try (gpt-6-luna, effort high).

**What it adds:** Library module, migration 9 (Sources, Notebook links, Passages and FTS5), copy-in, SHA-256 dedupe, the Docling sidecar adapter, states and Retry, title fallbacks, and IPC with state events. 405 tests pass.

**Real run (`npm run import:dev`):**
- 2 PDFs, a DOCX, a PPTX and an XLSX from `fixtures/private/` all reached Ready in 95 s for the batch.
- A CSV was skipped with its reason.
- Re-importing a file into another Notebook was deduplicated in 1.3 s.
- Timings are in `docs/benchmarks/M1.md`.

Part B (Add sources Sheet and SourceRows) is next.

### 2026-11-09T06:43:14Z · Muhammad Hasham Qazi

Part B (Add sources Sheet and SourceRows) reviewed: passed after one fix round (gpt-6-luna, effort high). Committed as the last CIT-71 commit.

**Fix round 1**
1. New Sources didn't appear while importing. The state events only updated rows already on screen, and import resolved only after the whole batch was read (about 95 s). Import now returns its outcomes once the copy-in is done (0.35 s), and rows appear as Queued or Reading at once and update live.
2. The empty Chat kept saying "Add sources" after Sources existed.

**Live check in the running app**
- 5 Sources imported earlier, plus 3 more.
- 2 of those were imported while the screen was open: both showed Reading and reached Ready.

Screenshots: `C:\Citadex\spike-work\screens\*-cit71.png`. `npm run check`: 51 files, 412 tests pass.
