---
id: CIT-88
title: "DS · DetailsSheet fields and DuplicateCompare"
status: Todo
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: []
blocks: [CIT-97, CIT-107]
related: []
duplicate_of: null
created: 2026-11-08T23:32:47Z
started: null
completed: null
canceled: null
updated: 2026-11-09T23:51:06Z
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

- [ ] Each matches its spec and appears in the gallery. Author reordering works by keyboard.
- [ ] Behaviour tests pass, and so does `npm run check`.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

None.
