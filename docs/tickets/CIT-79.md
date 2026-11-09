---
id: CIT-79
title: "M1 · Grounded answers in Chat: steps, checked answer, cut note, citation chips that open the Source viewer"
status: Done
labels: [Feature, pipeline, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-13, CIT-59, CIT-64, CIT-75, CIT-76, CIT-77]
blocks: [CIT-85, CIT-99]
related: [CIT-112]
duplicate_of: null
created: 2026-11-08T22:18:32Z
started: 2026-11-09T07:31:21Z
completed: 2026-11-09T08:02:40Z
canceled: null
updated: 2026-11-09T08:02:41Z
---

# M1 · Grounded answers in Chat: steps, checked answer, cut note, citation chips that open the Source viewer

## What to build

Asking a question in a Chat runs these steps:

1. Retrieve passages from the Chat's selected Sources.
2. Draft an answer as units with citations, using the LLM picked in CIT-13.
3. Run the Grounding module and store the answer with its units, citations and report.

The ChatMessage shows the steps ("Finding passages → Writing → Checking N claims"), then the checked answer. Each factual sentence carries CitationChips (hover: quote, Source title, page; click: the Source viewer at that page with the quote highlighted). Cut sentences give "N sentences removed: not supported by your Sources", which can be expanded. While a job holds the GPU, the message shows "Waiting for the podcast to finish its current step". Nothing streams.

## Acceptance criteria

- [ ] Chat module tests with a fake LLM and retrieval cover the step events, the stored units and citations, the cut note, and the waiting state through the scheduler.
- [ ] Screen tests cover the steps, chips, the hover card and click-to-viewer. `npm run check` passes.
- [ ] (Reviewer) Ask 5 golden-set questions in the running app. Answers cite the expected pages, and timing and peak VRAM are recorded.

## Comments

### 2026-11-09T07:47:23Z · Muhammad Hasham Qazi

Part A (the answer pipeline) passed on the first try (gpt-6.1-sol, effort high) and is committed as 17b7485.

**What it does:** `chat.ask` runs retrieval, writes JSON units with exact quotes (unmatched quotes are dropped), then runs `groundUnits` with repair. It stores the units, citations, report and cuts, and emits progress events, including waiting through the scheduler.

**Real run, 5 golden questions:** peak VRAM was 7.6 GB.
- 3 answers were correct and cited the expected pages (pages 6, 9 and 1).
- 1 was a weaker true sentence: the right one was cut because its quote lacks the name "HybridSense".
- 1 came out empty: the table-row quotes lack their column headers.

Timings are in `docs/benchmarks/M1.md`. Follow-ups are in CIT-112: repair is told which checks failed, the writer's quotes cover the names it uses, and an answer where every sentence is cut gets a clear message.

Part B (the UI) is next.

### 2026-11-09T08:02:40Z · Muhammad Hasham Qazi

Part B (UI) passed and is committed as 24f61bc (gpt-6-luna, effort high, plus one ephemeral fix: the Chat header kept saying "New chat" after the auto-rename).

Checked in the running app on the Golden set Notebook:
- I asked about TILES-2018. The steps showed, then the answer: "…212 hospital workers over a 10-week period" with chip 1.
- Hovering the chip shows the quote, the Source title and p. 9.
- Clicking it opens the PDF at Page 9 of 23 with the passage highlighted. This also verifies CIT-76's reviewer check.

Screenshots: `C:\Citadex\spike-work\screens\chat-chip-*-cit79.png`. Part A's five-question run (timings, 7.6 GB peak VRAM) is in `docs/benchmarks/M1.md`.

`npm run check`: 55 files, 453 tests pass.
