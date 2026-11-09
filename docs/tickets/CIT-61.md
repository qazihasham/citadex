---
id: CIT-61
title: "DS · Build StudioTile, OutputRow and OptionCards"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-78, CIT-81]
related: []
duplicate_of: null
created: 2026-11-08T22:16:17Z
started: 2026-11-09T01:24:45Z
completed: 2026-11-09T01:42:47Z
canceled: null
updated: 2026-11-09T01:42:47Z
---

# DS · Build StudioTile, OutputRow and OptionCards

## What to build

The Studio building blocks from their existing specs. Claude first extends OutputRow.md with a job state: current step text, Progress, Cancel and Failed with Retry.

## Acceptance criteria

- [ ] Each matches its spec and reference, and appears in the gallery with its states. Tool hues are used only on Studio tools.
- [ ] Behaviour tests pass, and so does `npm run check`.

## Comments

### 2026-11-09T01:42:46Z · Muhammad Hasham Qazi

Review: passed, committed 06bc6e9 (gpt-6-luna, effort high).

- **First run:** stopped because `rg` was missing in the sandbox. Re-run with a search-tool note in the briefing.
- **Fix round 1:**
  - OptionCards' selected check was nearly invisible; it now has an accent-filled indicator with a white check.
  - The unselected compact option had no border.
- **Ephemeral fix:** OutputRow's Failed Badge stretched to the full row width.
- Tool hues come through AppIcon's fixed lookup. `npm run check`: 35 files, 177 tests pass. I checked the gallery in the running app.
