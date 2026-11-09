---
id: CIT-59
title: "DS · ChatMessage and CitationChip"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-79, CIT-89]
related: []
duplicate_of: null
created: 2026-11-08T22:16:15Z
started: 2026-11-09T00:51:05Z
completed: 2026-11-09T00:59:09Z
canceled: null
updated: 2026-11-09T00:59:09Z
---

# DS · ChatMessage and CitationChip

## What to build

* **ChatMessage:** shows the steps while an answer is prepared ("Finding passages → Writing → Checking N claims"), then the checked answer as units, each factual unit followed by its CitationChips. It ends with an expandable "N sentences removed: not supported by your Sources" note, and a waiting state ("Waiting for the podcast to finish its current step").
* **CitationChip:** a numbered chip. Hovering opens a HoverCard with the quote, the Source title and the page; clicking calls back to open the Source viewer.

Claude writes both specs first.

## Acceptance criteria

- [ ] Both match their specs, with every state shown in the gallery.
- [ ] Behaviour tests cover the steps, the removed-sentences note, chip hover and chip click. `npm run check` passes.

## Comments

### 2026-11-09T00:59:08Z · Muhammad Hasham Qazi

Review: passed first time (gpt-6-luna, effort high). Both components match their specs: the steps with the current one marked, the done answer with chips, the removed-sentences Collapsible, the waiting and failed states, and the HoverCard preview on hover and focus with stale handling. `npm run check`: 29 files, 161 tests pass.
