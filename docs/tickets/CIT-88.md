---
id: CIT-88
title: "DS · DetailsSheet fields and DuplicateCompare"
status: Done
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: []
blocks: [CIT-97, CIT-107]
related: []
duplicate_of: null
created: 2026-11-08T23:32:47Z
started: 2026-11-10T00:31:47Z
completed: 2026-11-10T00:42:58Z
canceled: null
updated: 2026-11-10T00:42:58Z
---

# DS · DetailsSheet fields and DuplicateCompare

## What to build

* **DetailsFields:** the Bibliographic details form inside a Sheet.
  * Fields: type (Select), an ordered author list (add, remove, reorder), year, venue, volume, issue, pages, DOI, URL and Citation key.
  * Each field shows where its value came from, as small meta text: "From the PDF", "From BibTeX", "Found by AI on page 1" or "Edited by you".
* **DuplicateCompare:** two Sources side by side, showing title, Bibliographic details, Notebooks and date added. The differences are marked by shape as well as colour, and it ends with "Keep both" and "Replace" actions.


## Facts

* **Specs (written 2026-11-10):**
  * `design-system/components/DetailsFields.md`
  * `design-system/components/DuplicateCompare.md`
* **Built from the app's** TextField, Select, Menu, Button, IconButton, Badge, Dialog and Sheet (all in `components/index.ts`).
* **Data:** none. These are presentational components with callbacks. CIT-97 and CIT-107 wire them up.
* **Layout, not pixel spec:** follow the components and tokens.

## Acceptance criteria

- [x] Each matches its spec and appears in the gallery. Author reordering works by keyboard.
- [x] Behaviour tests pass, and so does `npm run check`.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T00:42:58Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`. The first run stopped early over a test file name it had guessed wrong, so it was resumed once with pointers. There were no fix rounds.

- **Built:**
  * DetailsFields: every field with its origin line; an ordered author list with a ⋯ menu and Alt+↑/↓ reordering, announced politely; Volume, Issue and Pages in one row on wide Sheets.
  * DuplicateCompare: a table with "Differs" Badges, bold values on differing rows and muted values on matching rows; it stacks under 600px through a container variant. The footer has Cancel, Keep both (tonal), Replace (danger) and the hint.
  * Gallery buttons that open both.
- **Checked:**
  * Read the code. `npm run check` run by Claude: 76 files, 707 tests passed.
  * Screenshots of DuplicateCompare at 1280 and 375px, and DetailsFields at 1280px; no sideways scroll at 375.
