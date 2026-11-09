---
id: CIT-63
title: "DS · SetupCheck row"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-66]
related: []
duplicate_of: null
created: 2026-11-08T22:16:19Z
started: 2026-11-09T02:03:13Z
completed: 2026-11-09T02:11:25Z
canceled: null
updated: 2026-11-09T02:11:25Z
---

# DS · SetupCheck row

## What to build

A row for one Setup check: its name, a status (waiting, running, passed, failed) shown with an icon and a word, a detail line, and on failure the fix text with an optional action button. Claude writes the spec first (it may turn out to be a ListRow variant).

## Acceptance criteria

- [ ] Matches the spec, with every state shown in the gallery.
- [ ] Behaviour tests pass, and so does `npm run check`.

## Comments

### 2026-11-09T02:11:25Z · Muhammad Hasham Qazi

Review: passed on the first try (gpt-6-luna, effort high). Every state is shown in the gallery: waiting, checking with progress, passed, and failed with fix text and an action. Status uses an icon plus a word, never colour alone. `npm run check`: 39 files, 189 tests pass.
