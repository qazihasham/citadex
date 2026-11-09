---
id: CIT-84
title: "M1 · Podcast view: player, transcript with citations, verification report"
status: Todo
labels: [Feature, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-62, CIT-69, CIT-83]
blocks: [CIT-85]
related: []
duplicate_of: null
created: 2026-11-08T22:19:11Z
started: null
completed: null
canceled: null
updated: 2026-11-08T22:19:11Z
---

# M1 · Podcast view: player, transcript with citations, verification report

## What to build

Opening a finished podcast from Outputs shows it in the centre view, with Back:

* **PodcastPlayer:** plays the episode.
* **Transcript:** TranscriptLines with Host names and CitationChips. The line being played is highlighted, and clicking a line seeks to it. A chip opens the Source viewer.
* **VerificationReport:** shows what was checked, repaired and cut.

The podcast's ⋯ menu offers Rename and Delete; Delete sends it to Trash, restored with its Notebook if needed.

## Acceptance criteria

- [ ] Screen tests with a fake bridge cover playback state, seek on line click, chip to viewer, report contents and Trash. `npm run check` passes.
- [ ] (Reviewer) Play the real 5-minute episode from CIT-83 in the app, with screenshots at 375, 900 and 1280px.

## Comments

None.
