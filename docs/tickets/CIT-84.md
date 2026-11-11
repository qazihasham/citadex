---
id: CIT-84
title: "M1 · Podcast view: player, transcript with citations, verification report"
status: Done
labels: [Feature, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-85]
related: []
duplicate_of: null
created: 2026-11-08T22:19:11Z
started: 2026-11-11T02:54:46Z
completed: 2026-11-11T03:23:44Z
canceled: null
updated: 2026-11-11T03:23:44Z
---

# M1 · Podcast view: player, transcript with citations, verification report

## Goal

Open a finished podcast in the Notebook's centre view: play it, follow the transcript with its citations, and see what grounding checked.

## Facts

- **Data (CIT-83):** `window.citadex.artifacts`:
  - `list(notebookId)` → `Artifact[]`, with `id`, `title`, `created` and `durationSeconds`;
  - `getPodcast(id)` → `Podcast` (`lineUp`, `audioUrl` as `citadex-media://artifacts/<id>/audio.wav` with range support, `lines: [{ slot, voiceName, start, end, units }]`, `report`);
  - `rename(id, title)`, `trash(id)`, and `onChanged(listener)`.
  - Types are in `shared/citadex.ts`. Trash restore and delete-forever already handle kind "Podcast".
- **Components, already built (CIT-62):**
  - `PodcastPlayer`, `TranscriptLine` and `VerificationReport` in `components/`, with specs in `design-system/components/PodcastPlayer.md`, `TranscriptLine.md` and `VerificationReport.md`;
  - `CitationChip`, `OutputRow`, `Menu` and `Dialog` (`size="sm"` for Rename).
- **Outputs today:** `Notebook.tsx` (about line 655) lists Notes and then jobs as `OutputRow`s; a done Deep Dive job shows "Ready".
- **Source viewer:** `openSource(sourceId, page, quote)` in `Notebook.tsx`, which Chat's CitationChips already use.
- **Notes:** `openNote` shows how an item opens in the centre view.
- `Notebook.tsx` is very large. Build the view as `PodcastView.tsx`, a screen file beside `Notebook.tsx`.

## What to build

Opening a finished podcast from Outputs shows it in the centre view, with Back:

* **PodcastPlayer:** plays the episode.
* **Transcript:** TranscriptLines with Host names and CitationChips. The line being played is highlighted, and clicking a line seeks to it. A chip opens the Source viewer.
* **VerificationReport:** shows what was checked, repaired and cut.

The podcast's ⋯ menu offers Rename and Delete; Delete sends it to Trash, restored with its Notebook if needed.

**Outputs:** list the Notebook's podcast Artifacts as `OutputRow`s (cobalt play icon; meta "Nov 11, 2026 · 6 min"), newest first, with Notes. A done Deep Dive job is no longer shown as a job row (its last stage saved the Artifact); running, waiting and failed jobs stay as they are. Refresh on `artifacts.onChanged`.

## Acceptance criteria

- [x] Screen tests with a fake bridge cover playback state, seek on line click, chip to viewer, report contents and Trash. `npm run check` passes.
- [x] (Reviewer) Play the real 5-minute episode from CIT-83 in the app, with screenshots at 375, 900 and 1280px.

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-11T03:23:44Z · Muhammad Hasham Qazi

**Review 2026-11-11: passed after one fix.** gpt-6.1-sol, effort high, one run plus one ephemeral fix.
- `PodcastView.tsx` (PodcastPlayer, TranscriptLines with CitationChips, VerificationReport) opens in the centre view from Artifacts, with Back and ⋯ (Rename, Delete with Undo). Podcasts are listed as OutputRows ("Nov 11, 2026 · 7 min"), and done Deep Dive jobs no longer show as job rows.
- **Fixed in review:** `TranscriptLine` ran Units together with no space ("Citadex.The latest"). There's now a space between Units, with a test.
- `npm run check`: 1,079 of 1,079 pass.
- Dev app (podcast `6faccde9…`, 7:26):
  - it plays;
  - clicking "Play from 0:49, Karina" seeks to 50.2 s;
  - the first line is highlighted while playing;
  - a citation chip opens the Source viewer.
  - Screenshots at 1280, 900 and 375px are saved in `C:\Citadex\spike-work\pod-*.png`.
  - At 900px the three panels are tight, but that's the existing Notebook layout, not this view.
