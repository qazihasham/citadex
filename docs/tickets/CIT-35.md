---
id: CIT-35
title: "DS · ListRow, Menu, Sheet and Dialog"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-31]
blocks: [CIT-36, CIT-37]
related: [CIT-38, CIT-49]
duplicate_of: null
created: 2026-11-08T11:58:51Z
started: 2026-11-08T13:04:53Z
completed: 2026-11-08T13:19:53Z
canceled: null
updated: 2026-11-08T20:11:42Z
---

# DS · ListRow, Menu, Sheet and Dialog

## Goal

Build ListRow, Menu, Sheet and Dialog in the app from their specs: the Roles list, the ⋯ menus and the delete confirmations need them.

## Facts

* Sheet was added on 2026-11-08: the Dialog spec is a Sheet over a dimmed page. Sheet's tool icon is optional for Settings confirmations (`design-system/components/Sheet.md`, last rule), so AppIcon isn't built here.
* Specs: `ListRow.md`, `Menu.md`, `Sheet.md`, `Dialog.md`; reference markup, motion and styles in `design-system/reference/`. Reuse Button and IconButton (CIT-31).
* Menu grows from its trigger (180 ms ease-out); Dialog enters from 96.5% scale with a clearing blur (300 ms), leaves in 170 ms, and is a bottom sheet under 600 px.

## Acceptance criteria

- [ ] Each component matches its spec.
- [ ] Menu keyboard navigation, disabled items skipped, Escape and outside click close with focus back on the trigger. Dialog traps focus, closes on Escape/scrim/Cancel, returns focus to the opener, runs the confirm action.
- [ ] Tokens only; hover rules gated; reduced motion respected.
- [ ] Added to the dev gallery. `npm run check` passes. Claude screenshots it.

## Comments

### 2026-11-08T13:15:31Z · Muhammad Hasham Qazi

**Review round 1: sent back.** Implementer: Codex `gpt-6-luna`, effort `high`. `npm run check` passes (40/40 tests), Dialog is right in the browser (scrim and blur, centred, focus inside, `alertdialog`, danger confirm). Problems found in Claude's browser check:
1. The Menu is clipped by its container (a ListRow's ⋯ Menu is cut off by the List; Panels' scrolling bodies would clip it too). Fix: portal to `document.body`, fixed position from the trigger, flip upwards when needed, close on outside scroll.
2. Sheet footer actions sit on the left; the spec puts them on the right.

### 2026-11-08T13:19:52Z · Muhammad Hasham Qazi

**Review round 2: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one fix round (resume). Claude checked in headless Chrome: the ⋯ Menu now renders in a portal on `document.body`, flips upwards when there's no room below, and is fully visible over the List (danger item last after a separator); scrolling the page closes it. At 500 px the Dialog becomes a bottom sheet with Cancel and "Delete role" sharing a full-width row; at 1280 px it's centred with actions on the right. `npm run check` passes (typecheck, lint, 42/42 tests).
