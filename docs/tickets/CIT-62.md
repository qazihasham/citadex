---
id: CIT-62
title: "DS · PodcastPlayer, TranscriptLine and VerificationReport"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-84]
related: []
duplicate_of: null
created: 2026-11-08T22:16:18Z
started: 2026-11-09T01:42:48Z
completed: 2026-11-09T02:03:12Z
canceled: null
updated: 2026-11-09T02:03:12Z
---

# DS · PodcastPlayer, TranscriptLine and VerificationReport

## What to build

* **PodcastPlayer:** play and pause, a seek bar, time, and speed.
* **TranscriptLine:** a Host name, the line text and CitationChips. The line being played is highlighted, and clicking a line seeks to it.
* **VerificationReport:** counts (units, checked, repaired, cut) and the list of repaired and cut units with reasons.

Claude writes the three specs first.

## Acceptance criteria

- [ ] Each matches its spec and appears in the gallery.
- [ ] Behaviour tests pass, and so does `npm run check`.

## Comments

### 2026-11-09T02:03:11Z · Muhammad Hasham Qazi

Review: passed, committed b0a0b6a (gpt-6-luna, effort high, two fix rounds).

**Round 1:** the gallery used a CSP-blocked, empty `data:` WAV, so it now uses a real Voice preview through `citadex-media`. I also added an error state ("Can't play this audio.").

**Round 2:** a race where `loadedmetadata` fired before the listeners attached, which left the player loading forever.

**Remaining:** the player shows 0:00 / 0:00 because the `citadex-media` protocol returns no Content-Length or Range support, so Chromium reports `duration = Infinity`. That is a main-process bug, not the component, and is filed separately as CIT-110.

`npm run check`: 38 files, 184 tests pass.
