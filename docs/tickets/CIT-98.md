---
id: CIT-98
title: "M1.5 · Enrichment job: background run, re-index, Enriching state, settings"
status: Done
labels: [Feature, data, pipeline, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-70, CIT-77, CIT-78, CIT-90, CIT-92, CIT-150]
blocks: [CIT-104, CIT-105]
related: []
duplicate_of: null
created: 2026-11-08T23:33:56Z
started: 2026-11-10T10:16:58Z
completed: 2026-11-10T10:32:13Z
canceled: null
updated: 2026-11-10T10:32:13Z
---

# M1.5 · Enrichment on screen: Enriching rows, the setting, and Enrich now

## Goal

The owner sees which Sources are being enriched and how far along they are, can turn automatic enrichment off, and can start it by hand.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data (CIT-150):**
  * `enrichment: { state, step, done, total } | null` on `listLibrary` items and Notebook Source rows, pushed through the Source state event;
  * `library.enrichNow(sourceId)`;
  * the setting `enrichment.auto` (`'1'` or `'0'`) through the settings IPC.
* **SourceRow** (Notebook Sources list, `Notebook.tsx`): its existing `enriching` prop (`design-system/components/SourceRow.md`, `{ step, done, total }`).
  * The meta reads "Enriching · figures 3 of 12", or "Enriching · tables", or "Enriching · equations" when there is no count.
  * There's a 16px Spinner in the end slot.
  * Pass it only while `state` is `running`.
  * `queued` shows "Waiting to enrich" as meta, with no Spinner.
  * The row stays tickable and usable.
* **LibraryRow** (Library view, `Home.tsx`): `badge="Enriching"` (`neutral`) while `queued` or `running` (`LibraryRow.md`).
* **Failed:** no Badge. The Source's ⋯ Menu shows "Enrich again".
* **Enrich now:**
  * In both rows' ⋯ Menus, "Enrich now" shows for a PDF Source with no enrichment, or one that failed ("Enrich again").
  * It calls `enrichNow`, and a Toast reads "Enriching {title} in the background".
  * Hide it for non-PDFs and Note-Sources.
* **Setting:** Settings › Library (`Settings.tsx`, next to "Ask about Sources left in no Notebook", line 294): a Switch "Enrich new Sources automatically", with the hint "Finds equations, tables and figures in new PDFs. Runs only when Citadex is idle." It saves at once, like the other switches there.

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * the SourceRow meta and Spinner while running
  * "Waiting to enrich" while queued
  * the LibraryRow Badge
  * "Enrich now" and "Enrich again" calling `enrichNow`, with the Toast
  * no menu item for non-PDFs
  * the Switch saving `enrichment.auto`
  * a pushed progress event updating the row
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) In the dev app, during a real enrichment of a golden PDF: the row progress, and the Source still answering in Chat.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T10:32:13Z · Muhammad Hasham Qazi

**Passed after one small fix.** gpt-6-luna, effort high.

* **Built:** SourceRow progress and "Waiting to enrich", the LibraryRow Enriching badge, "Enrich now" and "Enrich again" for PDFs, and the Settings switch. No literal style values.
* **Fix:** while running with no step yet, the row showed no meta. An ephemeral Luna run made it read "Enriching".
* **Checks:** `npm run check`: 962 passed.
* **Dev app (Golden set, real enrichment of the Frontiers PDF):**
  * The row went "Waiting to enrich", then "Enriching · equations" with the Spinner, and stayed tickable.
  * Chat answering during enrichment was already verified under CIT-150.
